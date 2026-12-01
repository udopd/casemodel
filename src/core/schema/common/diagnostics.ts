import { z } from 'zod';
import {
  diagramIdSchema,
  entityIdSchema,
  jobIdSchema,
  modelIdSchema,
  openIdSchema,
  projectIdSchema,
} from './ids';
import { uintSchema, type Result } from './primitives';

export const snapshotSchema = z.object({
  openId: openIdSchema,
  projectId: projectIdSchema,
  modelId: modelIdSchema,
  revision: uintSchema,
});
export type Snapshot = z.infer<typeof snapshotSchema>;

export const jobTaskSchema = z.enum(['check', 'place', 'route', 'scene', 'export']);
export type JobTask = z.infer<typeof jobTaskSchema>;

export const jobSchema = snapshotSchema.extend({
  jobId: jobIdSchema,
  task: jobTaskSchema,
  diagramId: diagramIdSchema.optional(),
});
export type Job = z.infer<typeof jobSchema>;

export interface JobReply<T, E> {
  readonly job: Job;
  readonly result: Result<T, E>;
}

export const diagnosticSeveritySchema = z.enum(['warning', 'error']);
export type DiagnosticSeverity = z.infer<typeof diagnosticSeveritySchema>;

export const diagnosticSchema = z.object({
  ruleId: z.string().min(1),
  severity: diagnosticSeveritySchema,
  diagramId: diagramIdSchema,
  subject: entityIdSchema,
  related: z.array(entityIdSchema),
  messageKey: z.string().min(1),
  params: z.record(z.string(), z.union([z.string(), z.number()])),
});
export type Diagnostic = z.infer<typeof diagnosticSchema>;

export const modelValidationStateSchema = z.enum([
  'checking',
  'valid',
  'warnings',
  'errors',
  'failed',
]);
export type ModelValidationState = z.infer<typeof modelValidationStateSchema>;

export interface ModelValidationSummary {
  readonly state: ModelValidationState;
  readonly errorCount: number;
  readonly warningCount: number;
  readonly checkedRevision: number | null;
  readonly currentRevision: number;
  readonly issues: readonly Diagnostic[];
}
