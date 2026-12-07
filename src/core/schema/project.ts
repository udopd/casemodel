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
});
export type ProjectDocument = z.infer<typeof projectDocumentSchema>;
