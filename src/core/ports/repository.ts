import type { ProjectId } from '../schema/common/ids';
import type { Result, UInt } from '../schema/common/primitives';
import type {
  LoadedProjectRaw,
  OpenFileError,
  ProjectSummary,
  RepositoryError,
  SavedProjectReceipt,
} from '../schema/persistence/repository';
import type { ProjectDocument } from '../schema/process/document';

export interface RepositoryPort {
  list(): Promise<Result<ProjectSummary[], RepositoryError>>;
  load(id: ProjectId): Promise<Result<LoadedProjectRaw, RepositoryError>>;
  recover(id: ProjectId): Promise<Result<LoadedProjectRaw, RepositoryError>>;
  save(
    doc: ProjectDocument,
    expectedStoredRevision: UInt | null,
  ): Promise<Result<SavedProjectReceipt, RepositoryError>>;
  remove(id: ProjectId, expectedStoredRevision: UInt): Promise<Result<void, RepositoryError>>;
}

export interface FileImportPort {
  openFile(boundedBytes: Uint8Array): Promise<Result<ProjectDocument, OpenFileError>>;
}
