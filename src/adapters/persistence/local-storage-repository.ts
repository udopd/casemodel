import type { ProjectRepositoryPort } from '../../core/ports/repository';
import { err, ok, type Result } from '../../core/ports/result';
import { projectIdSchema, type ProjectId } from '../../core/schema/common/ids';
import type { UInt } from '../../core/schema/common/primitives';
import type {
  ProjectSummary,
  RepositoryError,
  StoredProjectRecord,
} from '../../core/schema/persistence/repository';
import type { ProjectDocument } from '../../core/schema/project';
import { decodeProjectDocument } from '../../core/validators/structure';

const INDEX_KEY = 'casemodel.bpwin.index.v1';
const PROJECT_PREFIX = 'casemodel.bpwin.proj.v1.';
const LOCK_CHANNEL = 'casemodel.bpwin.lock.v1';

interface SlotPointer {
  active: 'a' | 'b';
  aRev: number | null;
  bRev: number | null;
  summary: ProjectSummary;
}

type IndexRecord = Record<string, SlotPointer>;

export class LocalStorageProjectRepository implements ProjectRepositoryPort {
  private readonly storage: Storage | null;
  private readonly tabId: string;
  private readonly heldLocks = new Set<ProjectId>();
  private channel: BroadcastChannel | null = null;
  private readonly onLockLost?: (projectId: ProjectId) => void;

  constructor(options?: {
    storage?: Storage | null;
    tabId?: string;
    onLockLost?: (projectId: ProjectId) => void;
  }) {
    this.storage =
      options?.storage !== undefined
        ? options.storage
        : typeof window !== 'undefined'
          ? window.localStorage
          : null;
    this.tabId =
      options?.tabId ??
      (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `tab-${Date.now()}`);
    this.onLockLost = options?.onLockLost;

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.channel = new BroadcastChannel(LOCK_CHANNEL);
        this.channel.onmessage = (ev) => {
          const msg = ev.data as {
            type?: string;
            projectId?: ProjectId;
            sender?: string;
          };
          if (!msg || msg.sender === this.tabId || !msg.projectId) return;
          if (msg.type === 'ping' && this.heldLocks.has(msg.projectId)) {
            this.channel?.postMessage({
              type: 'pong',
              projectId: msg.projectId,
              sender: this.tabId,
            });
          } else if (msg.type === 'claim' && this.heldLocks.has(msg.projectId)) {
            // Another tab took writer lease only if explicitly claimed; keep lock unless yielded
            this.heldLocks.delete(msg.projectId);
            this.onLockLost?.(msg.projectId);
          }
        };
      } catch {
        this.channel = null;
      }
    }
  }

  private readIndex(): IndexRecord {
    if (!this.storage) return {};
    try {
      const raw = this.storage.getItem(INDEX_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw) as unknown;
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        return {};
      }
      return parsed as IndexRecord;
    } catch {
      return {};
    }
  }

  private writeIndex(index: IndexRecord): void {
    if (!this.storage) return;
    this.storage.setItem(INDEX_KEY, JSON.stringify(index));
  }

  private slotKey(id: ProjectId, slot: 'a' | 'b'): string {
    return `${PROJECT_PREFIX}${id}.${slot}`;
  }

  async acquireWriterLock(id: ProjectId): Promise<boolean> {
    if (!this.channel) {
      this.heldLocks.add(id);
      return true;
    }
    return new Promise<boolean>((resolve) => {
      let conflict = false;
      const listener = (ev: MessageEvent) => {
        const msg = ev.data as { type?: string; projectId?: ProjectId; sender?: string };
        if (msg?.type === 'pong' && msg.projectId === id && msg.sender !== this.tabId) {
          conflict = true;
        }
      };
      this.channel?.addEventListener('message', listener);
      this.channel?.postMessage({ type: 'ping', projectId: id, sender: this.tabId });
      setTimeout(() => {
        this.channel?.removeEventListener('message', listener);
        if (!conflict) {
          this.heldLocks.add(id);
          resolve(true);
        } else {
          resolve(false);
        }
      }, 60);
    });
  }

  releaseWriterLock(id: ProjectId): void {
    this.heldLocks.delete(id);
  }

  async list(): Promise<Result<ProjectSummary[], RepositoryError>> {
    if (!this.storage) return err('unavailable');
    const idx = this.readIndex();
    const list = Object.values(idx)
      .map((entry) => entry.summary)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return ok(list);
  }

  async load(id: ProjectId): Promise<Result<StoredProjectRecord, RepositoryError>> {
    if (!this.storage) return err('unavailable');
    const idx = this.readIndex();
    const ptr = idx[id];
    if (!ptr) return err('missing');
    const slot = ptr.active;
    const rev = slot === 'a' ? ptr.aRev : ptr.bRev;
    if (rev === null) return err('corrupt');
    try {
      const rawStr = this.storage.getItem(this.slotKey(id, slot));
      if (!rawStr) return err('corrupt');
      const raw = JSON.parse(rawStr) as unknown;
      return ok({ raw, storedRevision: rev });
    } catch {
      return err('corrupt');
    }
  }

  async recover(id: ProjectId): Promise<Result<StoredProjectRecord, RepositoryError>> {
    if (!this.storage) return err('unavailable');
    const idx = this.readIndex();
    const ptr = idx[id];
    if (!ptr) return err('missing');
    const altSlot: 'a' | 'b' = ptr.active === 'a' ? 'b' : 'a';
    const altRev = altSlot === 'a' ? ptr.aRev : ptr.bRev;
    if (altRev === null) return err('corrupt');
    try {
      const rawStr = this.storage.getItem(this.slotKey(id, altSlot));
      if (!rawStr) return err('corrupt');
      const raw = JSON.parse(rawStr) as unknown;
      const decoded = decodeProjectDocument(raw);
      if (!decoded.ok) return err('corrupt');
      ptr.active = altSlot;
      ptr.summary = {
        id: decoded.value.id,
        title: decoded.value.meta.title,
        revision: decoded.value.revision,
        updatedAt: decoded.value.meta.updatedAt,
        diagramCount: decoded.value.models[0].diagrams.length,
      };
      idx[id] = ptr;
      this.writeIndex(idx);
      return ok({ raw, storedRevision: altRev });
    } catch {
      return err('corrupt');
    }
  }

  async save(
    doc: ProjectDocument,
    expectedStoredRevision: UInt | null,
  ): Promise<Result<{ id: ProjectId; revision: UInt }, RepositoryError>> {
    if (!this.storage) return err('unavailable');

    const idx = this.readIndex();
    const existing = idx[doc.id];
    const currentStoredRev = existing
      ? existing.active === 'a'
        ? existing.aRev
        : existing.bRev
      : null;

    if (expectedStoredRevision === null) {
      if (existing && currentStoredRev !== null) {
        return err('conflict');
      }
    } else if (currentStoredRev !== expectedStoredRevision) {
      return err('conflict');
    }

    const nextSlot: 'a' | 'b' = existing ? (existing.active === 'a' ? 'b' : 'a') : 'a';
    const serialized = JSON.stringify(doc);

    try {
      this.storage.setItem(this.slotKey(doc.id, nextSlot), serialized);
      const nextPtr: SlotPointer = {
        active: nextSlot,
        aRev: nextSlot === 'a' ? doc.revision : existing?.aRev ?? null,
        bRev: nextSlot === 'b' ? doc.revision : existing?.bRev ?? null,
        summary: {
          id: projectIdSchema.parse(doc.id),
          title: doc.meta.title,
          revision: doc.revision,
          updatedAt: doc.meta.updatedAt,
          diagramCount: doc.models[0].diagrams.length,
        },
      };
      idx[doc.id] = nextPtr;
      this.writeIndex(idx);
      return ok({ id: doc.id, revision: doc.revision });
    } catch (e) {
      const isQuota =
        e instanceof DOMException &&
        (e.name === 'QuotaExceededError' || e.code === 22 || e.code === 1014);
      return err(isQuota ? 'quota' : 'unavailable');
    }
  }

  async remove(
    id: ProjectId,
    expectedStoredRevision: UInt,
  ): Promise<Result<void, RepositoryError>> {
    if (!this.storage) return err('unavailable');
    const idx = this.readIndex();
    const ptr = idx[id];
    if (!ptr) return err('missing');
    const currentRev = ptr.active === 'a' ? ptr.aRev : ptr.bRev;
    if (currentRev !== expectedStoredRevision) return err('conflict');
    this.storage.removeItem(this.slotKey(id, 'a'));
    this.storage.removeItem(this.slotKey(id, 'b'));
    delete idx[id];
    this.writeIndex(idx);
    return ok(undefined);
  }
}
