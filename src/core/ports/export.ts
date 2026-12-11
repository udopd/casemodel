import type { DiagramId, ModelId } from '../schema/common/ids';
import type { GeometryFault, Job } from '../schema/geometry/scene';
import type { ProjectDocument } from '../schema/project';
import type { JobReply } from './jobs';

export type ExportRequest =
  | { format: 'json'; scope: { kind: 'project' } }
  | { format: 'pdf'; scope: { kind: 'model'; modelId: ModelId } }
  | { format: 'png' | 'svg'; scope: { kind: 'diagram'; diagramId: DiagramId } };

export type FileArtifact = {
  bytes: Uint8Array;
  filename: string;
  mimeType:
    | 'application/json'
    | 'application/pdf'
    | 'application/octet-stream'
    | 'image/png'
    | 'image/svg+xml';
};

export type ExportError =
  | { code: 'geometry'; cause: GeometryFault }
  | { code: 'invalidScope' | 'checkFailed' | 'renderFailed' | 'io' | 'cancelled' };

export interface ExportPort {
  exportSnapshot(
    request: ExportRequest,
    frozenDoc: ProjectDocument,
    job: Job,
  ): Promise<JobReply<FileArtifact, ExportError>>;
}

export interface FileDownloadPort {
  download(artifact: FileArtifact): void;
}
