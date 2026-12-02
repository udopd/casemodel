import { z } from "zod";
import { DiagramId, ISODateTime, ModelId, ProjectId } from "./common/identity.ts";
import { UInt } from "./common/primitives.ts";
import { Presentation } from "./presentation.ts";
import { Decomposition } from "./process/decomposition.ts";
import { Concept, Diagram } from "./process/diagram.ts";

export const PROJECT_FORMAT = "casemodel.bpw";
export const SCHEMA_VERSION = 1;

export const ProcessModel = z.strictObject({
  kind: z.literal("process"),
  id: ModelId,
  title: z.string(),
  purpose: z.string(),
  viewpoint: z.string(),
  author: z.string(),
  root: DiagramId,
  diagrams: z.array(Diagram),
  decompositions: z.array(Decomposition),
  dictionary: z.array(Concept),
});

export const ProjectDocument = z.strictObject({
  format: z.literal(PROJECT_FORMAT),
  schemaVersion: z.literal(SCHEMA_VERSION),
  appVersion: z.string(),
  id: ProjectId,
  revision: UInt,
  meta: z.strictObject({ title: z.string(), createdAt: ISODateTime, updatedAt: ISODateTime }),
  models: z.array(ProcessModel).length(1),
  presentation: Presentation,
});

export type ProcessModel = z.infer<typeof ProcessModel>;
export type ProjectDocument = z.infer<typeof ProjectDocument>;
