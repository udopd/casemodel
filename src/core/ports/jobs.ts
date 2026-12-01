import type { DiagramId, JobId, ModelId, OpenId, ProjectId } from "../schema/common/identity.ts";
import type { UInt } from "../schema/common/primitives.ts";
import type { Result } from "./result.ts";

export type Snapshot = {
  openId: OpenId;
  projectId: ProjectId;
  modelId: ModelId;
  revision: UInt;
};

type JobIdentity = Snapshot & {
  jobId: JobId;
};

export type DiagramJob<Task extends "place" | "route" | "scene" | "export"> = JobIdentity & {
  task: Task;
  diagramId: DiagramId;
};

export type ModelJob<Task extends "check" | "export"> = JobIdentity & { task: Task; diagramId?: never };
export type Job = DiagramJob<"place" | "route" | "scene" | "export"> | ModelJob<"check" | "export">;

// Validate the echoed identity before consuming the payload, including errors.
export type JobReply<T, E, J extends Job = Job> = { job: J; result: Result<T, E> };

export function matchesJob(expected: Job, actual: Job): boolean {
  return expected.openId === actual.openId && expected.projectId === actual.projectId
    && expected.modelId === actual.modelId && expected.revision === actual.revision
    && expected.task === actual.task && expected.diagramId === actual.diagramId
    && expected.jobId === actual.jobId;
}
