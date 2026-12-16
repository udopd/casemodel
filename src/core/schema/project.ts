import { z } from 'zod';
import { projectIdSchema } from './common/ids';
import { isoDateTimeSchema, uintSchema } from './common/primitives';
import { presentationSchema } from './presentation';
import { processModelSchema } from './process/document';

export const projectMetaSchema = z.object({
  title: z.string(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});
export type ProjectMeta = z.infer<typeof projectMetaSchema>;

export const projectDocumentSchema = z.object({
  format: z.literal('casemodel.bpw'),
  schemaVersion: z.literal(1),
  appVersion: z.string().min(1),
  id: projectIdSchema,
  revision: uintSchema,
  meta: projectMetaSchema,
  models: z.tuple([processModelSchema]),
  presentation: presentationSchema,
  // Optional source for byte-exact BPwin saves. Older v1 documents omit it.
  bp1Source: z.object({
    hex: z.string().max(2_097_152).regex(/^[0-9a-f]+$/),
    ids: z.array(z.string().min(1).max(128)).max(100_000),
  }).optional(),
});
export type ProjectDocument = z.infer<typeof projectDocumentSchema>;
