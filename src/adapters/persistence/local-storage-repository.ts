import type { FileImportPort, RepositoryPort } from '@/core/ports';
import {
  err,
  ok,
  projectIdSchema,
  type LoadedProjectRaw,
  type OpenFileError,
  type ProjectDocument,
  type ProjectId,
  type ProjectSummary,
  type RepositoryError,
  type Result,
  type SavedProjectReceipt,
  type UInt,
} from '@/core/schema';
import { decodeProjectDocument } from '@/core/validators/structure';

const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

const INDEX_KEY = 'casemodel.v1.projects.index';
const ACTIVE_PROJECT_KEY = 'casemodel.v1.activeProjectId';
const PROJECT_META_PREFIX = 'casemodel.v1.project.';
const WRITER_LEASE_MS = 15_000;

type SlotName = 'a' | 'b';

interface SlotPointerRecord {
  readonly activeSlot: SlotName;
  readonly revision: UInt;
  readonly title: string;
  readonly updatedAt: string;
  readonly writerId?: string | undefined;
}

interface StoredSlotEnvelope {
  readonly storedRevision: UInt;
  readonly raw: unknown;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function pointerKey(id: ProjectId): string {
  return `${PROJECT_META_PREFIX}${id}.ptr`;
}

function slotKey(id: ProjectId, slot: SlotName): string {
  return `${PROJECT_META_PREFIX}${id}.slot.${slot}`;
}

function lockKey(id: ProjectId): string {
  return `${PROJECT_META_PREFIX}${id}.lock`;
}

function readWriterLease(storage: StorageLike, id: ProjectId): string | null {
  const raw = storage.getItem(lockKey(id));
  if (!raw) return null;
  try {
    const lease = JSON.parse(raw) as { writerId?: unknown; at?: unknown } | null;
    return typeof lease?.writerId === 'string' && typeof lease.at === 'number' &&
      Date.now() - lease.at < WRITER_LEASE_MS ? lease.writerId : null;
  } catch {
    return null;
  }
}

function isQuotaError(error: unknown): boolean {
  if (typeof DOMException !== 'undefined' && error instanceof DOMException) {
    return error.name === 'QuotaExceededError' || error.code === 22 || error.code === 1014;
  }
  if (typeof error === 'object' && error !== null && 'name' in error) {
    return (error as { name: unknown }).name === 'QuotaExceededError';
  }
  return false;
}

/**
 * Coordinates single-writer tab lock leases via BroadcastChannel + LocalStorage fallback.
 */
export class TabWriterLock {
  private readonly projectId: ProjectId;
  private readonly writerId: string;
  private readonly storage: StorageLike | null;
  private readonly channel: BroadcastChannel | null;
  private readOnly = false;
  private readonly onChange: ((isReadOnly: boolean) => void) | undefined;
  private readonly heartbeat: number | undefined;
  private suspended = false;

  constructor(
    projectId: ProjectId,
    writerId: string,
    onChange?: (isReadOnly: boolean) => void,
    storage?: StorageLike | null,
  ) {
    this.projectId = projectId;
    this.writerId = writerId;
    this.onChange = onChange;
    this.storage =
      storage !== undefined
        ? storage
        : typeof window !== 'undefined' && typeof window.localStorage !== 'undefined'
          ? window.localStorage
          : null;
    this.channel =
      typeof BroadcastChannel !== 'undefined'
        ? new BroadcastChannel(`casemodel.lock.${projectId}`)
        : null;

    this.acquireOrCheck();
    if (this.channel) {
      this.channel.onmessage = (event) => {
        const msg = event.data as { kind?: string; writerId?: string } | null;
        if (!msg || msg.writerId === this.writerId) return;
        if (msg.kind === 'claim' || msg.kind === 'takeover') this.acquireOrCheck();
      };
      this.channel.postMessage({ kind: 'claim', writerId: this.writerId });
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', this.handlePageHide);
      window.addEventListener('pageshow', this.handlePageShow);
      window.addEventListener('storage', this.handleStorageChange);
      this.heartbeat = window.setInterval(this.refreshLease, WRITER_LEASE_MS / 3);
    }
  }

  private setReadOnly(next: boolean): void {
    if (this.readOnly !== next) {
      this.readOnly = next;
      this.onChange?.(next);
    }
  }

  isReadOnly(): boolean {
    return this.readOnly;
  }

  takeOver(): void {
    try {
      this.storage?.setItem(
        lockKey(this.projectId),
        JSON.stringify({ writerId: this.writerId, at: Date.now() }),
      );
      this.setReadOnly(false);
    } catch {
      return;
    }
    this.channel?.postMessage({ kind: 'takeover', writerId: this.writerId });
  }

  private acquireOrCheck(): void {
    if (!this.storage || this.suspended) return;
    try {
      const owner = readWriterLease(this.storage, this.projectId);
      if (owner && owner !== this.writerId) {
        this.setReadOnly(true);
        return;
      }
      this.storage.setItem(
        lockKey(this.projectId),
        JSON.stringify({ writerId: this.writerId, at: Date.now() }),
      );
      this.setReadOnly(false);
    } catch {
      // ignore invalid lock json
    }
  }

  refreshLease = (): void => {
    this.acquireOrCheck();
  };

  private releaseLease(): void {
    if (!this.readOnly && this.storage) {
      try {
        const raw = this.storage.getItem(lockKey(this.projectId));
        if (raw) {
          const parsed = JSON.parse(raw) as { writerId?: string };
          if (parsed.writerId === this.writerId) {
            this.storage.removeItem(lockKey(this.projectId));
          }
        }
      } catch {
        // ignore
      }
    }
  }

  private handlePageHide = (): void => {
    this.suspended = true;
    this.releaseLease();
  };

  private handlePageShow = (): void => {
    this.suspended = false;
    this.refreshLease();
  };

  private handleStorageChange = (event: StorageEvent): void => {
    if (event.key !== lockKey(this.projectId) || !this.storage || this.suspended) return;
    try {
      const owner = readWriterLease(this.storage, this.projectId);
      if (owner) this.setReadOnly(owner !== this.writerId);
      else this.refreshLease();
    } catch {
      // The next lease refresh can retry the read.
    }
  };

  dispose(): void {
    this.releaseLease();
    if (typeof window !== 'undefined') {
      window.removeEventListener('pagehide', this.handlePageHide);
      window.removeEventListener('pageshow', this.handlePageShow);
      window.removeEventListener('storage', this.handleStorageChange);
      window.clearInterval(this.heartbeat);
    }
    this.channel?.close();
  }
}

/**
 * Dual-slot LocalStorage ProjectRepository adapter with recovery fallback and revision checks.
 */
export class LocalStorageProjectRepository implements RepositoryPort {
  private readonly storage: StorageLike | null;
  private readonly writerId: string;

  constructor(storage?: StorageLike | null, writerId = 'writer_default') {
    if (storage !== undefined) {
      this.storage = storage;
    } else if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
      this.storage = window.localStorage;
    } else {
      this.storage = null;
    }
    this.writerId = writerId;
  }

  async list(): Promise<Result<ProjectSummary[], RepositoryError>> {
    if (!this.storage) return err('unavailable');
    try {
      const ids = this.readIndex();
      const summaries: ProjectSummary[] = [];
      for (const id of ids) {
        const ptr = this.readPointer(id);
        if (!ptr) continue;
        summaries.push({
          id,
          title: ptr.title,
          revision: ptr.revision,
          updatedAt: ptr.updatedAt,
        });
      }
      return ok(summaries);
    } catch {
      return err('corrupt');
    }
  }

  async load(id: ProjectId): Promise<Result<LoadedProjectRaw, RepositoryError>> {
    if (!this.storage) return err('unavailable');
    const ptr = this.readPointer(id);
    if (!ptr) return err('missing');

    const active = this.readSlot(id, ptr.activeSlot);
    if (!active) return err('corrupt');
    return ok(active);
  }

  async recover(id: ProjectId): Promise<Result<LoadedProjectRaw, RepositoryError>> {
    if (!this.storage) return err('unavailable');
    const ptr = this.readPointer(id);
    const candidateSlots: SlotName[] = ptr
      ? [ptr.activeSlot === 'a' ? 'b' : 'a', ptr.activeSlot]
      : ['b', 'a'];

    for (const slot of candidateSlots) {
      const loaded = this.readSlot(id, slot);
      if (!loaded) continue;
      const decoded = decodeProjectDocument(loaded.raw);
      if (decoded.ok) {
        return ok(loaded);
      }
    }
    return ptr ? err('corrupt') : err('missing');
  }

  async save(
    doc: ProjectDocument,
    expectedStoredRevision: UInt | null,
  ): Promise<Result<SavedProjectReceipt, RepositoryError>> {
    if (!this.storage) return err('unavailable');

    try {
      const ptr = this.readPointer(doc.id);
      let nextSlot: SlotName = 'a';
      if (expectedStoredRevision === null) {
        if (ptr !== null) return err('conflict');
      } else {
        if (!ptr) return err('conflict');
        const alternate = ptr.activeSlot === 'a' ? 'b' : 'a';
        nextSlot = alternate;
        const active = this.readSlot(doc.id, ptr.activeSlot);
        const activeIsValid = active && active.storedRevision === ptr.revision && decodeProjectDocument(active.raw).ok;
        if (activeIsValid) {
          if (ptr.revision !== expectedStoredRevision) return err('conflict');
        } else {
          const backup = this.readSlot(doc.id, alternate);
          if (backup?.storedRevision !== expectedStoredRevision || !decodeProjectDocument(backup.raw).ok) return err('conflict');
          // Repair the damaged slot and preserve the valid backup until the new pointer commits.
          nextSlot = ptr.activeSlot;
        }
      }
      const owner = readWriterLease(this.storage, doc.id) ?? ptr?.writerId;
      if (owner && owner !== this.writerId) return err('readOnly');

      const nextRevision = doc.revision;
      const envelope: StoredSlotEnvelope = { storedRevision: nextRevision, raw: doc };
      const ids = this.readIndex();
      if (!ids.includes(doc.id)) this.storage.setItem(INDEX_KEY, JSON.stringify([...ids, doc.id]));
      this.storage.setItem(slotKey(doc.id, nextSlot), JSON.stringify(envelope));
      const nextPointer: SlotPointerRecord = {
        activeSlot: nextSlot,
        revision: nextRevision,
        title: doc.meta.title,
        updatedAt: doc.meta.updatedAt,
        writerId: this.writerId,
      };
      this.storage.setItem(pointerKey(doc.id), JSON.stringify(nextPointer));

      return ok({ id: doc.id, revision: nextRevision });
    } catch (error) {
      if (isQuotaError(error)) {
        return err('quota');
      }
      return err('unavailable');
    }
  }

  async remove(id: ProjectId, expectedStoredRevision: UInt): Promise<Result<void, RepositoryError>> {
    if (!this.storage) return err('unavailable');
    const ptr = this.readPointer(id);
    if (!ptr) return err('missing');
    if (ptr.revision !== expectedStoredRevision) return err('conflict');
    try {
      const owner = readWriterLease(this.storage, id) ?? ptr.writerId;
      if (owner && owner !== this.writerId) return err('readOnly');
      this.storage.removeItem(pointerKey(id));
      this.storage.removeItem(slotKey(id, 'a'));
      this.storage.removeItem(slotKey(id, 'b'));
      this.storage.removeItem(lockKey(id));
      const ids = this.readIndex().filter((item) => item !== id);
      this.storage.setItem(INDEX_KEY, JSON.stringify(ids));
      return ok(undefined);
    } catch {
      return err('unavailable');
    }
  }

  private readIndex(): ProjectId[] {
    if (!this.storage) return [];
    const raw = this.storage.getItem(INDEX_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: ProjectId[] = [];
    for (const item of parsed) {
      const res = projectIdSchema.safeParse(item);
      if (res.success) valid.push(res.data);
    }
    return valid;
  }

  private readPointer(id: ProjectId): SlotPointerRecord | null {
    if (!this.storage) return null;
    const raw = this.storage.getItem(pointerKey(id));
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as Partial<SlotPointerRecord>;
      if (
        (parsed.activeSlot !== 'a' && parsed.activeSlot !== 'b') ||
        typeof parsed.revision !== 'number' ||
        typeof parsed.title !== 'string' ||
        typeof parsed.updatedAt !== 'string'
      ) {
        return null;
      }
      return {
        activeSlot: parsed.activeSlot,
        revision: parsed.revision,
        title: parsed.title,
        updatedAt: parsed.updatedAt,
        writerId: parsed.writerId,
      };
    } catch {
      return null;
    }
  }

  private readSlot(id: ProjectId, slot: SlotName): LoadedProjectRaw | null {
    if (!this.storage) return null;
    const raw = this.storage.getItem(slotKey(id, slot));
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as Partial<StoredSlotEnvelope>;
      if (typeof parsed.storedRevision !== 'number' || parsed.raw === undefined) {
        return null;
      }
      return {
        storedRevision: parsed.storedRevision,
        raw: parsed.raw,
      };
    } catch {
      return null;
    }
  }
}

export interface ActiveProjectSessionPort {
  readActiveProjectId(): ProjectId | null;
  writeActiveProjectId(id: ProjectId): void;
}

export const browserActiveProjectSession: ActiveProjectSessionPort = {
  readActiveProjectId(): ProjectId | null {
    if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
      return null;
    }
    const raw = window.localStorage.getItem(ACTIVE_PROJECT_KEY);
    if (!raw) return null;
    const parsed = projectIdSchema.safeParse(raw);
    return parsed.success ? parsed.data : null;
  },
  writeActiveProjectId(id: ProjectId): void {
    if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
      return;
    }
    try {
      window.localStorage.setItem(ACTIVE_PROJECT_KEY, id);
    } catch {
      // ignore storage quota errors on pointer write
    }
  },
};

export const browserFileImportPort: FileImportPort = {
  async openFile(boundedBytes: Uint8Array): Promise<Result<ProjectDocument, OpenFileError>> {
    if (boundedBytes.byteLength === 0 || boundedBytes.byteLength > MAX_IMPORT_BYTES) {
      return err('tooLarge');
    }
    let parsedJson: unknown;
    try {
      const text = new TextDecoder('utf-8', { fatal: true }).decode(boundedBytes);
      parsedJson = JSON.parse(text) as unknown;
    } catch {
      return err('invalidJson');
    }
    return decodeProjectDocument(parsedJson);
  },
};
