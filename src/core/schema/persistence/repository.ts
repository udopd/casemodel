import type { ProjectId } from '../common/ids';
import type { ISODateTime, UInt } from '../common/primitives';

export type ProjectSummary = {
  id: ProjectId;
  title: string;
  revision: UInt;
  updatedAt: ISODateTime;
  diagramCount: number;
};

export type RepositoryError =
  | 'missing'
  | 'conflict'
  | 'readOnly'
  | 'quota'
  | 'unavailable'
  | 'corrupt';

export type StoredProjectRecord = {
  raw: unknown;
  storedRevision: UInt;
};

export type OpenFileError =
  | 'tooLarge'
  | 'invalidJson'
  | 'unsupportedFormat'
  | 'unsupportedVersion'
  | 'invalidStructure';
