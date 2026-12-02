import type { ProjectId } from '../common/ids';
import type { ISODateTime, UInt } from '../common/primitives';

export interface ProjectSummary {
  readonly id: ProjectId;
  readonly title: string;
  readonly revision: UInt;
  readonly updatedAt: ISODateTime;
}

export type RepositoryError = 'missing' | 'conflict' | 'readOnly' | 'quota' | 'unavailable' | 'corrupt';

export interface LoadedProjectRaw {
  readonly raw: unknown;
  readonly storedRevision: UInt;
}

export interface SavedProjectReceipt {
  readonly id: ProjectId;
  readonly revision: UInt;
}

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export type OpenFileError =
  | 'tooLarge'
  | 'invalidJson'
  | 'unsupportedFormat'
  | 'unsupportedVersion'
  | 'invalidStructure';
