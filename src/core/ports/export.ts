import type { DiagramId, ModelId } from "../schema/common/identity.ts";
import type { ProjectDocument } from "../schema/project.ts";
import type { GeometryError, GeometryFault } from "./geometry.ts";
import type { DiagramJob, JobReply, ModelJob } from "./jobs.ts";
import type { Result } from "./result.ts";
import type { DrawingScene } from "./scene.ts";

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

export type PrepareScene = (
  doc: ProjectDocument, owner: DiagramJob<"export"> | ModelJob<"export">,
  diagramId: DiagramId, isCurrent: () => boolean,
) => Promise<Result<DrawingScene, GeometryError>>;

export type DiagramExport = Extract<ExportRequest, { scope: { kind: "diagram" } }>;

export function hasExportScope(
  request: ExportRequest, doc: ProjectDocument, job: DiagramJob<"export"> | ModelJob<"export">,
): boolean {
  if (job.task !== "export" || doc.id !== job.projectId || doc.revision !== job.revision) return false;
  const model = doc.models.find(candidate => candidate.id === job.modelId);
  if (!model) return false;
  const { scope } = request;
  if (scope.kind === "diagram") {
    return (request.format === "png" || request.format === "svg") && job.diagramId === scope.diagramId
      && model.diagrams.some(diagram => diagram.id === scope.diagramId);
  }
  if (job.diagramId !== undefined) return false;
  return scope.kind === "model" ? request.format === "pdf" && scope.modelId === model.id : request.format === "json";
}

export interface ExportSnapshot {
  (request: DiagramExport, frozenDoc: ProjectDocument, job: DiagramJob<"export">):
    Promise<JobReply<FileArtifact, ExportError, DiagramJob<"export">>>;
  (request: Exclude<ExportRequest, DiagramExport>, frozenDoc: ProjectDocument, job: ModelJob<"export">):
    Promise<JobReply<FileArtifact, ExportError, ModelJob<"export">>>;
}
