import type { ISODateTime, ProjectId } from "../schema/common/identity.ts";
import type { UInt } from "../schema/common/primitives.ts";
import type { ProjectDocument } from "../schema/project.ts";
import type { Result } from "./result.ts";

export type ProjectSummary = { id: ProjectId; title: string; revision: UInt; updatedAt: ISODateTime };
export type StoredProject = { raw: unknown; storedRevision: UInt };
export type SaveReceipt = { id: ProjectId; revision: UInt };
export type RepositoryError = "missing" | "conflict" | "readOnly" | "quota" | "unavailable" | "corrupt";

export interface ProjectRepository {
  list(): Promise<Result<ProjectSummary[], RepositoryError>>;
  load(id: ProjectId): Promise<Result<StoredProject, RepositoryError>>;
  recover(id: ProjectId): Promise<Result<StoredProject, RepositoryError>>;
  save(doc: ProjectDocument, expectedStoredRevision: UInt | null): Promise<Result<SaveReceipt, RepositoryError>>;
  remove(id: ProjectId, expectedStoredRevision: UInt): Promise<Result<void, RepositoryError>>;
}

export type OpenFileError = "tooLarge" | "invalidJson" | "unsupportedFormat" | "unsupportedVersion" | "invalidStructure";
export type OpenFile = (boundedBytes: Uint8Array) => Result<ProjectDocument, OpenFileError>;

export type RepositoryPort = ProjectRepository;
export interface FileImportPort { openFile(boundedBytes: Uint8Array): Promise<Result<ProjectDocument, OpenFileError>>; }
