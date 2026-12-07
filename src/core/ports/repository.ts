import type { ProjectId } from '../schema/common/ids';
import type { UInt } from '../schema/common/primitives';
import type {
  OpenFileError,
  ProjectSummary,
  RepositoryError,
  StoredProjectRecord,
} from '../schema/persistence/repository';
import type { ProjectDocument } from '../schema/project';
import type { Result } from './result';

export interface ProjectRepositoryPort {
  list(): Promise<Result<ProjectSummary[], RepositoryError>>;
  load(id: ProjectId): Promise<Result<StoredProjectRecord, RepositoryError>>;
  recover(id: ProjectId): Promise<Result<StoredProjectRecord, RepositoryError>>;
  save(
    doc: ProjectDocument,
    expectedStoredRevision: UInt | null,
  ): Promise<Result<{ id: ProjectId; revision: UInt }, RepositoryError>>;
  remove(id: ProjectId, expectedStoredRevision: UInt): Promise<Result<void, RepositoryError>>;
  acquireWriterLock?(id: ProjectId): Promise<boolean>;
  releaseWriterLock?(id: ProjectId): void;
}

export interface FileImportPort {
  openFile(bytes: Uint8Array): Promise<Result<ProjectDocument, OpenFileError>>;
}
