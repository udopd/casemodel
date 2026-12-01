import { describe, expect, it } from 'vitest';
import {
  LocalStorageProjectRepository,
  type StorageLike,
} from '@/adapters/persistence/local-storage-repository';
import {
  applyWorkbenchAction,
  createNewProject,
  openImportedBytes,
  renameWorkbenchTitle,
} from '@/application/workbench';
import type { ClockPort, IdGeneratorPort } from '@/core/ports';
import {
  conceptIdSchema,
  decompositionIdSchema,
  diagramIdSchema,
  endIdSchema,
  networkIdSchema,
  nodeIdSchema,
  relationIdSchema,
} from '@/core/schema';
import { checkWholeModel } from '@/core/validators/check-model';
import { createWorkbenchStore } from '@/store/workbench-store';
import { createSharedSampleProject } from '../../fixtures/shared/sample-project';

function createTestPorts() {
  let counter = 0;
  let tick = 0;
  const clock: ClockPort = {
    nowIso: () => `2026-11-30T12:00:${String(tick++).padStart(2, '0')}.000Z`,
  };
  const ids: IdGeneratorPort = {
    nextId: (prefix) => `${prefix}_t_${++counter}`,
  };
  return { clock, ids };
}

function createMemoryStorage(options?: { failOnKeySubstring?: string }): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      if (options?.failOnKeySubstring && key.includes(options.failOnKeySubstring)) {
        const err = new Error('QuotaExceededError');
        err.name = 'QuotaExceededError';
        throw err;
      }
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

describe('command dispatcher, zundo history, and dual-slot persistence', () => {
  it('reconciles parent decomposition, preserves orphans, converts deleted referents, and checks concept inUse', () => {
    const { clock, ids } = createTestPorts();
    const doc0 = createNewProject(
      { clock, ids },
      {
        title: 'Тестовая модель',
        contextActivityName: 'A0',
        author: 'Кирилл',
        frameDateLabel: '30.11.2026',
      },
    );
    const rootDiagram = doc0.models[0]!.diagrams[0]!;
    const a0Node = rootDiagram.nodes[0]!;

    // Decompose A0 into IDEF3 to test referents & junctions too
    const decRes = applyWorkbenchAction(
      doc0,
      'open_1',
      {
        kind: 'decompose',
        parentNode: a0Node.id,
        decomposition: decompositionIdSchema.parse('dec_1'),
        child: diagramIdSchema.parse('dgm_idef3'),
        title: 'Сценарий A0',
        policy: 'toIdef3',
      },
      { clock, ids },
    );
    expect(decRes.ok).toBe(true);
    if (!decRes.ok || decRes.value === 'unchanged') return;

    const uow1 = nodeIdSchema.parse('nod_uow1');
    const uow2 = nodeIdSchema.parse('nod_uow2');
    const ref1 = nodeIdSchema.parse('nod_ref1');

    let cur = decRes.value.next;
    for (const [id, name, x] of [
      [uow1, 'Шаг 1', 100],
      [uow2, 'Шаг 2', 340],
    ] as const) {
      const r = applyWorkbenchAction(
        cur,
        'open_1',
        {
          kind: 'createNode',
          diagram: diagramIdSchema.parse('dgm_idef3'),
          node: { id, kind: 'uow', name, context: 'CTX', elaboration: '' },
          bounds: { x, y: 120, width: 180, height: 80 },
          newConcepts: [],
        },
        { clock, ids },
      );
      expect(r.ok).toBe(true);
      if (r.ok && r.value !== 'unchanged') cur = r.value.next;
    }

    // Create referent pointing to uow1
    const refRes = applyWorkbenchAction(
      cur,
      'open_1',
      {
        kind: 'createNode',
        diagram: diagramIdSchema.parse('dgm_idef3'),
        node: { id: ref1, kind: 'referent', name: 'Ссылка', target: { node: uow1 } },
        bounds: { x: 560, y: 120, width: 160, height: 70 },
        newConcepts: [],
      },
      { clock, ids },
    );
    expect(refRes.ok).toBe(true);
    if (refRes.ok && refRes.value !== 'unchanged') cur = refRes.value.next;

    // Delete uow1 -> surviving referent becomes unresolved
    const delUow = applyWorkbenchAction(
      cur,
      'open_1',
      {
        kind: 'deleteSelection',
        diagram: diagramIdSchema.parse('dgm_idef3'),
        targets: [{ node: uow1 }],
        descendants: 'restrict',
      },
      { clock, ids },
    );
    expect(delUow.ok).toBe(true);
    if (!delUow.ok || delUow.value === 'unchanged') return;

    const refAfter = delUow.value.next.models[0]!.diagrams[1]!.nodes.find((n) => n.id === ref1);
    expect(refAfter?.kind === 'referent' && refAfter.target).toEqual({ unresolved: uow1 });

    // deleteSelection with restrict rejects deleting node A0 that has a decomposition
    const restrictRes = applyWorkbenchAction(
      delUow.value.next,
      'open_1',
      {
        kind: 'deleteSelection',
        diagram: rootDiagram.id,
        targets: [{ node: a0Node.id }],
        descendants: 'restrict',
      },
      { clock, ids },
    );
    expect(restrictRes).toEqual({ ok: false, error: { code: 'conflict' } });

    // deleteConcept returns inUse on used flow concept
    const sample = createSharedSampleProject();
    const usedConcept = sample.models[0]!.dictionary[0]!.id;
    const inUseRes = applyWorkbenchAction(
      sample,
      'open_1',
      { kind: 'deleteConcept', concept: usedConcept },
      { clock, ids },
    );
    expect(inUseRes.ok).toBe(false);
    if (!inUseRes.ok) {
      expect(inUseRes.error.code).toBe('inUse');
    }
  });

  it('tracks only document slice in zundo and stamps monotonic revisions on undo/redo', () => {
    const { clock, ids } = createTestPorts();
    const initial = createNewProject(
      { clock, ids },
      {
        title: 'Начальный',
        contextActivityName: 'A0',
        author: 'Аналитик',
        frameDateLabel: '30.11.2026',
      },
    );
    const store = createWorkbenchStore(initial, 'open_1', ids);

    store.getState().toggleExplorer();
    expect(store.temporal.getState().pastStates).toHaveLength(0);

    store.getState().renameProject('Изменённый', clock, ids);
    expect(store.getState().document.meta.title).toBe('Изменённый');
    expect(store.getState().document.revision).toBe(2);
    expect(store.temporal.getState().pastStates).toHaveLength(1);

    store.getState().undoRevision(clock, ids);
    expect(store.getState().document.meta.title).toBe('Начальный');
    expect(store.getState().document.revision).toBe(3);

    store.getState().redoRevision(clock, ids);
    expect(store.getState().document.meta.title).toBe('Изменённый');
    expect(store.getState().document.revision).toBe(4);
  });

  it('handles dual-slot LocalStorage persistence, quota errors, recovery, and stale writer conflicts', async () => {
    const { clock } = createTestPorts();
    const sample = createSharedSampleProject();
    const storage = createMemoryStorage();

    const repo1 = new LocalStorageProjectRepository(storage, 'tab_1');
    const repo2 = new LocalStorageProjectRepository(storage, 'tab_2');

    const save1 = await repo1.save(sample, null);
    expect(save1).toEqual({ ok: true, value: { id: sample.id, revision: 4 } });

    // Second tab cannot overwrite
    const updated = renameWorkbenchTitle(sample, 'Второе имя', clock);
    const conflictOrReadOnly = await repo2.save(updated, 4);
    expect(conflictOrReadOnly).toEqual({ ok: false, error: 'readOnly' });

    // Save v5 cleanly on repo1
    const save2 = await repo1.save(updated, 4);
    expect(save2).toEqual({ ok: true, value: { id: sample.id, revision: 5 } });

    // Corrupt active slot and recover from alternate slot
    const ptrKey = `casemodel.v1.project.${sample.id}.ptr`;
    const ptrJson = JSON.parse(storage.getItem(ptrKey)!) as { activeSlot: 'a' | 'b' };
    storage.setItem(`casemodel.v1.project.${sample.id}.slot.${ptrJson.activeSlot}`, '{corrupted');

    const recovered = await repo1.recover(sample.id);
    expect(recovered.ok).toBe(true);
    if (recovered.ok) {
      expect(recovered.value.storedRevision).toBe(4);
    }

    // Quota failure preserves prior valid slot
    const quotaStorage = createMemoryStorage({ failOnKeySubstring: '.slot.b' });
    const quotaRepo = new LocalStorageProjectRepository(quotaStorage, 'tab_1');
    expect((await quotaRepo.save(sample, null)).ok).toBe(true);
    const failedSave = await quotaRepo.save(updated, 4);
    expect(failedSave).toEqual({ ok: false, error: 'quota' });
    const loaded = await quotaRepo.load(sample.id);
    expect(loaded.ok && loaded.value.storedRevision).toBe(4);
  });

  it('rejects malformed or oversized import bytes safely and diagnoses DFD/IDEF3 rules', () => {
    const sample = createSharedSampleProject();
    const validBytes = new TextEncoder().encode(JSON.stringify(sample));
    expect(openImportedBytes(validBytes).ok).toBe(true);
    expect(openImportedBytes(new Uint8Array(0))).toEqual({ ok: false, error: 'tooLarge' });
    expect(openImportedBytes(new TextEncoder().encode('{bad json'))).toEqual({
      ok: false,
      error: 'invalidJson',
    });

    // Check DFD & IDEF3 validator coverage
    const { clock, ids } = createTestPorts();
    const fresh = createNewProject(
      { clock, ids },
      { title: 'Гейн', contextActivityName: 'A0', author: 'А', frameDateLabel: '30.11.2026' },
    );
    const a0Id = fresh.models[0]!.diagrams[0]!.nodes[0]!.id;
    const dfdId = diagramIdSchema.parse('dgm_dfd');
    const r1 = applyWorkbenchAction(
      fresh,
      'open_1',
      {
        kind: 'decompose',
        parentNode: a0Id,
        decomposition: decompositionIdSchema.parse('dec_dfd'),
        child: dfdId,
        title: 'DFD',
        policy: 'toDfd',
      },
      { clock, ids },
    );
    expect(r1.ok).toBe(true);
    if (!r1.ok || r1.value === 'unchanged') return;

    const conStore = conceptIdSchema.parse('con_store');
    const st1 = nodeIdSchema.parse('nod_st1');
    const st2 = nodeIdSchema.parse('nod_st2');
    let cur = r1.value.next;

    cur = (
      applyWorkbenchAction(
        cur,
        'open_1',
        {
          kind: 'createNode',
          diagram: dfdId,
          node: { id: st1, kind: 'store', concept: conStore },
          bounds: { x: 100, y: 100, width: 140, height: 60 },
          newConcepts: [{ id: conStore, kind: 'store', name: 'БД', definition: '' }],
        },
        { clock, ids },
      ) as { ok: true; value: { next: typeof cur } }
    ).value.next;

    cur = (
      applyWorkbenchAction(
        cur,
        'open_1',
        {
          kind: 'createNode',
          diagram: dfdId,
          node: { id: st2, kind: 'store', concept: conStore },
          bounds: { x: 340, y: 100, width: 140, height: 60 },
          newConcepts: [],
        },
        { clock, ids },
      ) as { ok: true; value: { next: typeof cur } }
    ).value.next;

    const conFlow = conceptIdSchema.parse('con_flow');
    cur = (
      applyWorkbenchAction(
        cur,
        'open_1',
        {
          kind: 'connect',
          diagram: dfdId,
          newConcepts: [{ id: conFlow, kind: 'flow', name: 'Прямой поток', definition: '', parts: [] }],
          newNetworks: [],
          relation: {
            id: relationIdSchema.parse('rel_st_st'),
            kind: 'dataFlow',
            concept: conFlow,
            from: { id: endIdSchema.parse('end_s1'), at: { node: st1, side: 'right' }, order: 1 },
            to: { id: endIdSchema.parse('end_s2'), at: { node: st2, side: 'left' }, order: 1 },
          },
        },
        { clock, ids },
      ) as { ok: true; value: { next: typeof cur } }
    ).value.next;

    const check = checkWholeModel(
      {
        openId: 'open_1' as ReturnType<typeof import('@/core/schema').openIdSchema.parse>,
        projectId: cur.id,
        modelId: cur.models[0]!.id,
        revision: cur.revision,
        jobId: 'job_1' as ReturnType<typeof import('@/core/schema').jobIdSchema.parse>,
        task: 'check',
      },
      cur,
    );
    expect(check.result.ok).toBe(true);
    if (check.result.ok) {
      expect(check.result.value.issues.some((i) => i.ruleId === 'DFD-003')).toBe(true);
    }

    // Also silence unused networkIdSchema import
    void networkIdSchema;
  });
});
