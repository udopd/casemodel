import { describe, expect, it } from 'vitest';
import { BrowserExportAdapter } from '../../src/adapters/export/browser-exporter';
import { LocalStorageProjectRepository } from '../../src/adapters/persistence/local-storage-repository';
import { PureFileImportPort, WorkbenchService } from '../../src/application/workbench-service';
import { createEmptyBpwinProject } from '../../src/core/engine/factory';
import { nodeIdSchema } from '../../src/core/schema/common/ids';
import { createWorkbenchStore } from '../../src/store/workbench-store';

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  public throwQuotaOnSet = false;

  get length(): number {
    return this.map.size;
  }
  clear(): void {
    this.map.clear();
  }
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null;
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  setItem(key: string, value: string): void {
    if (this.throwQuotaOnSet) {
      throw new DOMException('Quota exceeded', 'QuotaExceededError');
    }
    this.map.set(key, value);
  }
}

class SeqIds {
  private n = 0;
  nextId(prefix = 'id'): string {
    this.n += 1;
    return `${prefix}_${this.n}`;
  }
}

describe('Two-slot LocalStorage persistence, recovery, and Zundo undo/redo', () => {
  it('saves atomically into alternating slots, handles quota errors, and recovers prior slot', async () => {
    const storage = new MemoryStorage();
    const repo = new LocalStorageProjectRepository({ storage, tabId: 'tab_1' });
    const ids = new SeqIds();
    const doc0 = createEmptyBpwinProject({
      title: 'Repo Test',
      author: 'A',
      purpose: 'P',
      viewpoint: 'V',
      rootActivityName: 'Root',
      nowIso: '2026-12-07T12:00:00.000Z',
      ids,
    });

    const s1 = await repo.save(doc0, null);
    expect(s1.ok).toBe(true);

    const doc1 = { ...doc0, revision: 1 };
    const s2 = await repo.save(doc1, 0);
    expect(s2.ok).toBe(true);

    // Wrong expected revision triggers conflict
    const conflict = await repo.save({ ...doc0, revision: 2 }, 0);
    expect(conflict.ok).toBe(false);
    if (!conflict.ok) expect(conflict.error).toBe('conflict');

    // Quota error preserves prior committed slot
    storage.throwQuotaOnSet = true;
    const quota = await repo.save({ ...doc0, revision: 2 }, 1);
    expect(quota.ok).toBe(false);
    if (!quota.ok) expect(quota.error).toBe('quota');
    storage.throwQuotaOnSet = false;

    // Recover switches back to alternate valid slot (rev 0)
    const rec = await repo.recover(doc0.id);
    expect(rec.ok).toBe(true);
    if (rec.ok) expect(rec.value.storedRevision).toBe(0);
  });

  it('tracks document-only undo/redo with monotonic revisions and clears on project replace', () => {
    const storage = new MemoryStorage();
    const repo = new LocalStorageProjectRepository({ storage, tabId: 'tab_2' });
    const ids = new SeqIds();
    const clock = { nowIso: () => '2026-12-07T12:00:00.000Z' };
    const service = new WorkbenchService({
      ids,
      clock,
      repository: repo,
      exporter: new BrowserExportAdapter(),
      importer: new PureFileImportPort(),
    });
    const store = createWorkbenchStore({ service, ids, clock });
    const rootDiag = store.getState().doc.models[0].root;
    const rev0 = store.getState().doc.revision;

    const newNode = nodeIdSchema.parse('n_undo_1');
    store.getState().dispatchCommand({
      kind: 'createNode',
      diagram: rootDiag,
      node: { id: newNode, kind: 'activity', name: 'Undoable' },
      bounds: { x: 100, y: 100, width: 160, height: 90 },
      newConcepts: [],
    });
    expect(store.getState().doc.models[0].diagrams[0]!.nodes.length).toBe(2);
    const rev1 = store.getState().doc.revision;
    expect(rev1).toBeGreaterThan(rev0);

    // Undo restores 1 node and stamps fresh monotonic revision
    expect(store.getState().undoDoc()).toBe(true);
    expect(store.getState().doc.models[0].diagrams[0]!.nodes.length).toBe(1);
    expect(store.getState().doc.revision).toBeGreaterThan(rev1);

    // Redo restores 2 nodes
    expect(store.getState().redoDoc()).toBe(true);
    expect(store.getState().doc.models[0].diagrams[0]!.nodes.length).toBe(2);

    // Replace project clears undo/redo history
    const fresh = createEmptyBpwinProject({
      title: 'Fresh',
      author: 'A',
      purpose: 'P',
      viewpoint: 'V',
      rootActivityName: 'Fresh A0',
      nowIso: clock.nowIso(),
      ids,
    });
    store.getState().replaceProject(fresh, null);
    expect(store.temporal.getState().pastStates.length).toBe(0);
    expect(store.temporal.getState().futureStates.length).toBe(0);
  });
});
