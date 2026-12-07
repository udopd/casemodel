import { z } from 'zod';
import { diagramIdSchema, modelIdSchema } from '../common/ids';
import { conceptSchema, diagramSchema, udpValueSchema } from './diagram';
import { decompositionSchema } from './decomposition';

export const costCenterSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  definition: z.string(),
});
export type CostCenter = z.infer<typeof costCenterSchema>;

export const abcSettingsSchema = z.object({
  currency: z.string().min(1),
  durationUnit: z.enum(['sec', 'min', 'hour', 'day']),
});
export type AbcSettings = z.infer<typeof abcSettingsSchema>;

export const roleGroupSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
});
export type RoleGroup = z.infer<typeof roleGroupSchema>;

export const roleSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  groupId: z.string().optional(),
  definition: z.string(),
});
export type Role = z.infer<typeof roleSchema>;

export const udpDataTypeSchema = z.enum([
  'text',
  'number',
  'integer',
  'date',
  'list',
  'boolean',
]);
export type UdpDataType = z.infer<typeof udpDataTypeSchema>;

export const udpDefinitionSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  target: z.enum(['activity', 'arrow', 'model']),
  dataType: udpDataTypeSchema,
  listValues: z.array(z.string()).optional(),
  defaultValue: z.string().optional(),
});
export type UdpDefinition = z.infer<typeof udpDefinitionSchema>;

export const idef3ObjectSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  definition: z.string(),
});
export type Idef3Object = z.infer<typeof idef3ObjectSchema>;

export const attributeDefSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  dataType: z.string().optional(),
  definition: z.string().optional(),
});
export type AttributeDef = z.infer<typeof attributeDefSchema>;

export const entityDefSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  definition: z.string(),
  attributes: z.array(attributeDefSchema).optional(),
});
export type EntityDef = z.infer<typeof entityDefSchema>;

export const resourceDefSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  unitCost: z.number().finite().nonnegative().optional(),
  definition: z.string(),
});
export type ResourceDef = z.infer<typeof resourceDefSchema>;

export const modelStatusSchema = z.enum(['WORKING', 'DRAFT', 'RECOMMENDED', 'PUBLICATION']);
export type ModelStatus = z.infer<typeof modelStatusSchema>;

export const displayOptionsSchema = z.object({
  showShadows: z.boolean().optional(),
  markUndecomposedDiagonal: z.boolean().optional(),
  showTunnels: z.boolean().optional(),
});
export type DisplayOptions = z.infer<typeof displayOptionsSchema>;

export const processModelSchema = z.object({
  kind: z.literal('process'),
  id: modelIdSchema,
  title: z.string(),
  purpose: z.string(),
  viewpoint: z.string(),
  author: z.string(),
  root: diagramIdSchema,
  diagrams: z.array(diagramSchema).min(1),
  decompositions: z.array(decompositionSchema),
  dictionary: z.array(conceptSchema),
  costCenters: z.array(costCenterSchema).optional(),
  abcSettings: abcSettingsSchema.optional(),
  roleGroups: z.array(roleGroupSchema).optional(),
  roles: z.array(roleSchema).optional(),
  udpDefinitions: z.array(udpDefinitionSchema).optional(),
  udps: z.record(z.string(), udpValueSchema).optional(),
  idef3Objects: z.array(idef3ObjectSchema).optional(),
  entities: z.array(entityDefSchema).optional(),
  resources: z.array(resourceDefSchema).optional(),
  status: modelStatusSchema.optional(),
  scope: z.string().optional(),
  timeFrame: z.string().optional(),
  source: z.string().optional(),
  displayOptions: displayOptionsSchema.optional(),
});
export type ProcessModel = z.infer<typeof processModelSchema>;
