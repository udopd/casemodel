import { describe, expect, it } from 'vitest';
import {
  LocalStorageProjectRepository,
  type StorageLike,
} from '@/adapters/persistence/local-storage-repository';
import { createNewProject, loadOrRecoverFromRepository } from '@/application/workbench';
import type { ClockPort, IdGeneratorPort } from '@/core/ports';
import { summarizeModelValidation } from '@/core/validators/check-model';
import { createWorkbenchStore } from '@/store/workbench-store';
import { isStaleWorkerReply } from '@/workers/layout.worker';
import { jobIdSchema, openIdSchema } from '@/core/schema';

function createMemoryStorageWithCorruption(): {
  storage: StorageLike;
  rawMap: Map<string, string>;
} {
  const rawMap = new Map<string, string>();
  const storage: StorageLike = {
    getItem: (k) => rawMap.get(k) ?? null,
    setItem: (k, v) => {
      rawMap.set(k, v);
    },
    removeItem: (k) => {
      rawMap.delete(k);
    },
  };
  return { storage, rawMap };
}

describe('backup-slot LocalStorage recovery and stale worker revision rejection', () => {
  it('recovers automatically from the inactive valid slot when the active slot JSON is corrupted', async () => {
    const { storage, rawMap } = createMemoryStorageWithCorruption();
    const repo = new LocalStorageProjectRepository(storage, 'writer_recovery_test');

    let seq = 0;
    const clock: ClockPort = { nowIso: () => '2026-11-30T15:00:00.000Z' };
    const ids: IdGeneratorPort = { nextId: (p) => `${p}_r_${++seq}` };

    const doc1 = createNewProject({ clock, ids }, {
      title: 'Резервная модель',
      contextActivityName: 'Основной процесс',
      author: 'Кирилл',
      frameDateLabel: '30.11.2026',
    });

    // Save rev 1 -> slot a; rename to rev 2 -> slot b; corrupt slot b
    const store = createWorkbenchStore(doc1, 'open_rec_1', ids);
    await store.getState().persistActiveDocument(repo);

    store.getState().renameProject('Обновлённая версия', clock, ids);
    await store.getState().persistActiveDocument(repo);

    // Corrupt active slot b manually
    rawMap.set(`casemodel.v1.project.${doc1.id}.slot.b`, '{corrupt json!!');

    const loaded = await loadOrRecoverFromRepository(repo, doc1.id);
    expect(loaded.ok).toBe(true);
    if (loaded.ok) {
      expect(loaded.recovered).toBe(true);
      expect(loaded.doc.meta.title).toBe('Резервная модель');
      expect(loaded.storedRevision).toBe(1);
    }

    // Corrupt remaining slot -> fail cleanly without silent fallback
    rawMap.set(`casemodel.v1.project.${doc1.id}.slot.a`, '{also corrupt');
    const failed = await loadOrRecoverFromRepository(repo, doc1.id);
    expect(failed.ok).toBe(false);
    if (!failed.ok) {
      expect(failed.error).toBe('corrupt');
    }
  });

  it('discards stale worker validation replies that belong to an older revision or openId', () => {
    let seq = 0;
    const clock: ClockPort = { nowIso: () => '2026-11-30T15:10:00.000Z' };
    const ids: IdGeneratorPort = { nextId: (p) => `${p}_s_${++seq}` };
    const doc = createNewProject({ clock, ids }, {
      title: 'Проверка гонки',
      contextActivityName: 'Процесс',
      author: 'Аналитик',
      frameDateLabel: '30.11.2026',
    });

    const store = createWorkbenchStore(doc, 'open_live_1', ids);
    store.getState().renameProject('Ревизия 2', clock, ids);
    expect(store.getState().document.revision).toBe(2);

    const staleSummary = summarizeModelValidation([], 1, 1, false);
    expect(
      isStaleWorkerReply(2, 'open_live_1', {
        job: {
          openId: openIdSchema.parse('open_live_1'),
          projectId: doc.id,
          modelId: doc.models[0]!.id,
          revision: 1,
          jobId: jobIdSchema.parse('job_stale'),
          task: 'check',
        },
        result: { ok: true, value: {} },
      }),
    ).toBe(true);

    // applyAsyncWorkerValidation drops revision 1 reply safely
    store.getState().applyAsyncWorkerValidation('open_live_1', 1, staleSummary);
    expect(store.getState().validation.checkedRevision).toBe(2);
  });

  it('clears zundo history on replaceProject and allows remove from a new session writerId when lease is free', async () => {
    const { storage } = createMemoryStorageWithCorruption();
    const repo1 = new LocalStorageProjectRepository(storage, 'writer_session_1');
    const repo2 = new LocalStorageProjectRepository(storage, 'writer_session_2');

    let seq = 0;
    const clock: ClockPort = { nowIso: () => '2026-12-01T10:00:00.000Z' };
    const ids: IdGeneratorPort = { nextId: (p) => `${p}_x_${++seq}` };

    const doc1 = createNewProject({ clock, ids }, {
      title: 'Первый проект',
      contextActivityName: 'A0',
      author: 'Аналитик',
      frameDateLabel: '01.12.2026',
    });
    const doc2 = createNewProject({ clock, ids }, {
      title: 'Второй проект',
      contextActivityName: 'A0-2',
      author: 'Аналитик',
      frameDateLabel: '01.12.2026',
    });

    const store = createWorkbenchStore(doc1, 'open_1', ids);
    store.getState().renameProject('Правка 1', clock, ids);
    expect(store.temporal.getState().pastStates.length).toBe(1);

    store.getState().replaceProject(doc2, 'open_2', ids, null, null);
    expect(store.temporal.getState().pastStates).toHaveLength(0);
    store.getState().undoRevision(clock, ids);
    expect(store.getState().document.id).toBe(doc2.id);
    expect(store.getState().document.meta.title).toBe('Второй проект');

    expect((await repo1.save(doc1, null)).ok).toBe(true);
    // New session writerId can delete a project without an active TabWriterLock lease
    const removed = await repo2.remove(doc1.id, doc1.revision);
    expect(removed.ok).toBe(true);
  });
});
