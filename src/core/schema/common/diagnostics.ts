import { z } from 'zod';
import { diagramIdSchema, entityIdSchema } from './ids';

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

export type ModelValidationState =
  | { status: 'checking'; revision: number }
  | { status: 'valid'; revision: number; issues: [] }
  | { status: 'warnings'; revision: number; issues: Diagnostic[] }
  | { status: 'errors'; revision: number; issues: Diagnostic[] }
  | { status: 'failed'; revision: number; reason: 'cancelled' | 'failed' };
