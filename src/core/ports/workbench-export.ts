import type { Job, JobReply } from '../schema/common/diagnostics';
import type { ExportError, ExportRequest, FileArtifact } from '../schema/geometry/scene';
import type { ProjectDocument } from '../schema/process/document';

export interface WorkbenchExportPort {
  exportSnapshot(
    request: ExportRequest,
    frozenDoc: ProjectDocument,
    job: Job,
  ): Promise<JobReply<FileArtifact, ExportError>>;
}
