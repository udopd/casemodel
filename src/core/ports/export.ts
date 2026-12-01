import type { DiagramId, ModelId } from "../schema/common/identity.ts";
import type { ProjectDocument } from "../schema/project.ts";
import type { GeometryFault } from "./geometry.ts";
import type { DiagramJob, JobReply, ModelJob } from "./jobs.ts";

export type ExportRequest =
  | { format: "json"; scope: { kind: "project" } }
  | { format: "pdf"; scope: { kind: "model"; modelId: ModelId } }
  | { format: "png" | "svg"; scope: { kind: "diagram"; diagramId: DiagramId } };

export type FileArtifact = {
  bytes: Uint8Array;
  filename: string;
  mimeType: "application/json" | "image/png" | "image/svg+xml" | "application/pdf";
};

export type ExportError =
  | { code: "geometry"; cause: GeometryFault }
  | { code: "invalidScope" | "checkFailed" | "renderFailed" | "io" | "cancelled" };

type DiagramExport = Extract<ExportRequest, { scope: { kind: "diagram" } }>;

export interface ExportSnapshot {
  (request: DiagramExport, frozenDoc: ProjectDocument, job: DiagramJob<"export">):
    Promise<JobReply<FileArtifact, ExportError, DiagramJob<"export">>>;
  (request: Exclude<ExportRequest, DiagramExport>, frozenDoc: ProjectDocument, job: ModelJob<"export">):
    Promise<JobReply<FileArtifact, ExportError, ModelJob<"export">>>;
}
