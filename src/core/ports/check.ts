import type { DiagramId, EntityId } from "../schema/common/identity.ts";
import type { ProjectDocument } from "../schema/project.ts";
import type { JobReply, ModelJob } from "./jobs.ts";

export type Diagnostic = {
  ruleId: string;
  severity: "warning" | "error";
  diagramId: DiagramId;
  subject: EntityId;
  related: EntityId[];
  messageKey: string;
  params: Record<string, string | number>;
};

export type CheckCoverage = { coverage: "wholeModel"; issues: Diagnostic[] };
export type CheckError = "cancelled" | "failed";
export type CheckModel = (job: ModelJob<"check">, frozenDoc: ProjectDocument) =>
  JobReply<CheckCoverage, CheckError, ModelJob<"check">>;
