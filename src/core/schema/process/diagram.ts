import { z } from 'zod';
import {
  boundaryIdSchema,
  conceptIdSchema,
  diagramIdSchema,
  endIdSchema,
  networkIdSchema,
  nodeIdSchema,
  relationIdSchema,
  vertexIdSchema,
} from '../common/ids';
import { sideSchema, uintSchema } from '../common/primitives';

export const notationSchema = z.enum([
  'IDEF0',
  'DFD',
  'IDEF3',
  'IDEF3_OSTN',
  'FEO',
  'NODE_TREE',
  'TEXT_ONLY',
  'ORG_CHART',
]);
export type Notation = z.infer<typeof notationSchema>;

export const rootNotationSchema = notationSchema.extract(['IDEF0', 'DFD', 'IDEF3']);
export type RootNotation = z.infer<typeof rootNotationSchema>;

export const dataUsageEntrySchema = z.object({
  entityId: z.string().min(1),
  create: z.boolean().optional(),
  retrieve: z.boolean().optional(),
  update: z.boolean().optional(),
  delete: z.boolean().optional(),
});
export type DataUsageEntry = z.infer<typeof dataUsageEntrySchema>;

export const udpValueSchema = z.union([z.string(), z.number(), z.boolean()]);
export type UdpValue = z.infer<typeof udpValueSchema>;

export const nodeAbcSchema = z.object({
  frequency: z.number().finite().nonnegative(),
  duration: z.number().finite().nonnegative(),
  costs: z.record(z.string(), z.number().finite().nonnegative()),
  overrideChildren: z.boolean().optional(),
});
export type NodeAbc = z.infer<typeof nodeAbcSchema>;

export const uowElaborationSchema = z.object({
  objects: z.string(),
  facts: z.string(),
  constraints: z.string(),
  description: z.string(),
});
export type UowElaboration = z.infer<typeof uowElaborationSchema>;

const entryFields = {
  id: conceptIdSchema,
  name: z.string(),
  definition: z.string(),
  udps: z.record(z.string(), udpValueSchema).optional(),
};

export const flowConceptSchema = z.object({
  ...entryFields,
  kind: z.literal('flow'),
  parts: z.array(conceptIdSchema),
});
export type ArrowConcept = z.infer<typeof flowConceptSchema>;

export const externalConceptSchema = z.object({
  ...entryFields,
  kind: z.literal('external'),
});
export type ExternalConcept = z.infer<typeof externalConceptSchema>;

export const storeConceptSchema = z.object({
  ...entryFields,
  kind: z.literal('store'),
});
export type StoreConcept = z.infer<typeof storeConceptSchema>;

export const conceptSchema = z.discriminatedUnion('kind', [
  flowConceptSchema,
  externalConceptSchema,
  storeConceptSchema,
]);
export type Concept = z.infer<typeof conceptSchema>;

export const junctionOpSchema = z.enum([
  'andAsync',
  'andSync',
  'orAsync',
  'orSync',
  'xor',
]);
export type JunctionOp = z.infer<typeof junctionOpSchema>;

export const junctionIntentSchema = z.enum(['in', 'out']);
export type JunctionIntent = z.infer<typeof junctionIntentSchema>;

export const referentTargetSchema = z.union([
  z.object({ node: nodeIdSchema }),
  z.object({ diagram: diagramIdSchema }),
  z.object({ unresolved: z.string() }),
]);
export type ReferentTarget = z.infer<typeof referentTargetSchema>;

export const nodeSchema = z.discriminatedUnion('kind', [
  z.object({
    id: nodeIdSchema,
    kind: z.literal('activity'),
    name: z.string(),
    definition: z.string().optional(),
    abc: nodeAbcSchema.optional(),
    roleId: z.string().optional(),
    udps: z.record(z.string(), udpValueSchema).optional(),
    dataUsage: z.array(dataUsageEntrySchema).optional(),
  }),
  z.object({
    id: nodeIdSchema,
    kind: z.literal('process'),
    name: z.string(),
    definition: z.string().optional(),
    abc: nodeAbcSchema.optional(),
    roleId: z.string().optional(),
    udps: z.record(z.string(), udpValueSchema).optional(),
    dataUsage: z.array(dataUsageEntrySchema).optional(),
  }),
  z.object({
    id: nodeIdSchema,
    kind: z.literal('external'),
    concept: conceptIdSchema,
  }),
  z.object({
    id: nodeIdSchema,
    kind: z.literal('store'),
    concept: conceptIdSchema,
  }),
  z.object({
    id: nodeIdSchema,
    kind: z.literal('uow'),
    name: z.string(),
    context: z.string(),
    elaboration: z.string(),
    elaborationDetails: uowElaborationSchema.optional(),
    abc: nodeAbcSchema.optional(),
    roleId: z.string().optional(),
    udps: z.record(z.string(), udpValueSchema).optional(),
    dataUsage: z.array(dataUsageEntrySchema).optional(),
  }),
  z.object({
    id: nodeIdSchema,
    kind: z.literal('junction'),
    op: junctionOpSchema,
    intent: junctionIntentSchema,
  }),
  z.object({
    id: nodeIdSchema,
    kind: z.literal('referent'),
    name: z.string(),
    referentType: z.enum(['uow', 'object', 'goto', 'elab', 'call']).optional(),
    target: referentTargetSchema,
  }),
  z.object({
    id: nodeIdSchema,
    kind: z.literal('objectState'),
    name: z.string(),
    stateCode: z.string(),
    definition: z.string().optional(),
  }),
  z.object({
    id: nodeIdSchema,
    kind: z.literal('note'),
    text: z.string(),
  }),
  z.object({
    id: nodeIdSchema,
    kind: z.literal('orgUnit'),
    name: z.string(),
    roleId: z.string().optional(),
    roleGroupId: z.string().optional(),
    definition: z.string().optional(),
  }),
]);
export type Node = z.infer<typeof nodeSchema>;

export const endpointSchema = z.union([
  z.object({ node: nodeIdSchema, side: sideSchema }),
  z.object({ boundary: boundaryIdSchema }),
  z.object({ vertex: vertexIdSchema }),
]);
export type Endpoint = z.infer<typeof endpointSchema>;

export const endSchema = z.object({
  id: endIdSchema,
  at: endpointSchema,
  order: uintSchema,
  tunnelBelow: z.literal(true).optional(),
});
export type End = z.infer<typeof endSchema>;

export const segmentRoleSchema = z.enum(['icom', 'call']);
export type SegmentRole = z.infer<typeof segmentRoleSchema>;

export const relationSchema = z.discriminatedUnion('kind', [
  z.object({
    id: relationIdSchema,
    from: endSchema,
    to: endSchema,
    kind: z.literal('segment'),
    network: networkIdSchema,
    concept: conceptIdSchema,
    role: segmentRoleSchema.optional(),
    udps: z.record(z.string(), udpValueSchema).optional(),
    arrowEntityIds: z.array(z.string()).optional(),
  }),
  z.object({
    id: relationIdSchema,
    from: endSchema,
    to: endSchema,
    kind: z.literal('dataFlow'),
    concept: conceptIdSchema,
    arrowHead: z.enum(['single', 'double']).optional(),
    udps: z.record(z.string(), udpValueSchema).optional(),
    arrowEntityIds: z.array(z.string()).optional(),
  }),
  z.object({
    id: relationIdSchema,
    from: endSchema,
    to: endSchema,
    kind: z.literal('precedence'),
    label: z.string(),
  }),
  z.object({
    id: relationIdSchema,
    from: endSchema,
    to: endSchema,
    kind: z.literal('relational'),
    label: z.string(),
  }),
  z.object({
    id: relationIdSchema,
    from: endSchema,
    to: endSchema,
    kind: z.literal('objectFlow'),
    label: z.string(),
  }),
  z.object({
    id: relationIdSchema,
    from: endSchema,
    to: endSchema,
    kind: z.literal('stateTransition'),
    label: z.string(),
  }),
  z.object({
    id: relationIdSchema,
    from: endSchema,
    to: endSchema,
    kind: z.literal('orgLink'),
    label: z.string(),
  }),
]);
export type Relation = z.infer<typeof relationSchema>;

export const networkVertexSchema = z.object({
  id: vertexIdSchema,
  kind: z.enum(['branch', 'join']),
});
export type NetworkVertex = z.infer<typeof networkVertexSchema>;

export const arrowNetworkSchema = z.object({
  id: networkIdSchema,
  vertices: z.array(networkVertexSchema),
});
export type ArrowNetwork = z.infer<typeof arrowNetworkSchema>;

export const boundarySchema = z.object({
  id: boundaryIdSchema,
  side: sideSchema,
  order: uintSchema,
  concept: conceptIdSchema,
  origin: z.enum(['generated', 'authored']),
  tunnelAbove: z.literal(true).optional(),
});
export type Boundary = z.infer<typeof boundarySchema>;

export const nodeTreeConfigSchema = z.object({
  rootNodeId: nodeIdSchema,
  maxDepth: z.number().int().min(1).max(6),
  style: z.enum(['tree', 'bullet']),
});
export type NodeTreeConfig = z.infer<typeof nodeTreeConfigSchema>;

export const diagramSchema = z.object({
  id: diagramIdSchema,
  notation: notationSchema,
  title: z.string(),
  nodes: z.array(nodeSchema),
  relations: z.array(relationSchema),
  boundaries: z.array(boundarySchema),
  networks: z.array(arrowNetworkSchema),
  sourceDiagramId: diagramIdSchema.optional(),
  nodeTreeConfig: nodeTreeConfigSchema.optional(),
  dfdStyle: z.enum(['ganeSarson', 'yourdon']).optional(),
  swimLaneRoleIds: z.array(z.string()).optional(),
  cNumber: z.string().optional(),
  expositionText: z.string().optional(),
});
export type Diagram = z.infer<typeof diagramSchema>;
