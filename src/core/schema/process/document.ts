import { z } from 'zod';
import {
  bindingIdSchema,
  boundaryIdSchema,
  conceptIdSchema,
  decompositionIdSchema,
  diagramIdSchema,
  endIdSchema,
  entityIdSchema,
  modelIdSchema,
  networkIdSchema,
  nodeIdSchema,
  projectIdSchema,
  relationIdSchema,
  vertexIdSchema,
  type BoundaryId,
  type DiagramId,
  type EndId,
  type EntityId,
  type NodeId,
  type RelationId,
  type VertexId,
} from '../common/ids';
import {
  colorSchema,
  isoDateTimeSchema,
  pointSchema,
  positiveNumberSchema,
  rectSchema,
  uintSchema,
  unitFractionSchema,
  type By,
} from '../common/primitives';

export const notationSchema = z.enum(['IDEF0', 'DFD', 'IDEF3']);
export type Notation = z.infer<typeof notationSchema>;

export const sideSchema = z.enum(['left', 'top', 'right', 'bottom']);
export type Side = z.infer<typeof sideSchema>;

export const lifecycleStatusSchema = z.enum(['working', 'draft', 'recommended', 'publication']);
export type LifecycleStatus = z.infer<typeof lifecycleStatusSchema>;

const entryFields = {
  id: conceptIdSchema,
  name: z.string(),
  definition: z.string(),
};

export const arrowConceptSchema = z.object({
  ...entryFields,
  kind: z.literal('flow'),
  parts: z.array(conceptIdSchema),
});
export type ArrowConcept = z.infer<typeof arrowConceptSchema>;

export const dictionaryActorConceptSchema = z.object({
  ...entryFields,
  kind: z.enum(['external', 'store']),
});

export const conceptSchema = z.discriminatedUnion('kind', [
  arrowConceptSchema,
  dictionaryActorConceptSchema,
]);
export type Concept = z.infer<typeof conceptSchema>;

export const referentTargetSchema = z.union([
  z.object({ node: nodeIdSchema }).strict(),
  z.object({ diagram: diagramIdSchema }).strict(),
  z.object({ unresolved: z.string().min(1) }).strict(),
]);
export type ReferentTarget = z.infer<typeof referentTargetSchema>;

export const junctionOpSchema = z.enum(['andAsync', 'andSync', 'orAsync', 'orSync', 'xor']);
export type JunctionOp = z.infer<typeof junctionOpSchema>;

export const nodeSchema = z.discriminatedUnion('kind', [
  z.object({ id: nodeIdSchema, kind: z.enum(['activity', 'process']), name: z.string() }),
  z.object({ id: nodeIdSchema, kind: z.enum(['external', 'store']), concept: conceptIdSchema }),
  z.object({
    id: nodeIdSchema,
    kind: z.literal('uow'),
    name: z.string(),
    context: z.string(),
    elaboration: z.string(),
  }),
  z.object({
    id: nodeIdSchema,
    kind: z.literal('junction'),
    op: junctionOpSchema,
    intent: z.enum(['in', 'out']),
  }),
  z.object({
    id: nodeIdSchema,
    kind: z.literal('referent'),
    name: z.string(),
    target: referentTargetSchema,
  }),
]);
export type Node = z.infer<typeof nodeSchema>;

export const endpointSchema = z.union([
  z.object({ node: nodeIdSchema, side: sideSchema }).strict(),
  z.object({ boundary: boundaryIdSchema }).strict(),
  z.object({ vertex: vertexIdSchema }).strict(),
]);
export type Endpoint = z.infer<typeof endpointSchema>;

export const endSchema = z.object({
  id: endIdSchema,
  at: endpointSchema,
  order: uintSchema,
  tunnelBelow: z.literal(true).optional(),
});
export type End = z.infer<typeof endSchema>;

export const relationSchema = z.discriminatedUnion('kind', [
  z.object({
    id: relationIdSchema,
    from: endSchema,
    to: endSchema,
    kind: z.literal('segment'),
    network: networkIdSchema,
    concept: conceptIdSchema,
  }),
  z.object({
    id: relationIdSchema,
    from: endSchema,
    to: endSchema,
    kind: z.literal('dataFlow'),
    concept: conceptIdSchema,
  }),
  z.object({
    id: relationIdSchema,
    from: endSchema,
    to: endSchema,
    kind: z.enum(['precedence', 'relational', 'objectFlow']),
    label: z.string(),
  }),
]);
export type Relation = z.infer<typeof relationSchema>;

export const arrowVertexSchema = z.object({
  id: vertexIdSchema,
  kind: z.enum(['branch', 'join']),
});
export type ArrowVertex = z.infer<typeof arrowVertexSchema>;

export const arrowNetworkSchema = z.object({
  id: networkIdSchema,
  vertices: z.array(arrowVertexSchema),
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

export const diagramSchema = z.object({
  id: diagramIdSchema,
  notation: notationSchema,
  title: z.string(),
  nodes: z.array(nodeSchema),
  relations: z.array(relationSchema),
  boundaries: z.array(boundarySchema),
  networks: z.array(arrowNetworkSchema),
});
export type Diagram = z.infer<typeof diagramSchema>;

export const bindingRoleSchema = z.enum(['I', 'C', 'O', 'M', 'in', 'out']);
export type BindingRole = z.infer<typeof bindingRoleSchema>;

export const bindingTargetSchema = z.union([
  z.object({ boundary: boundaryIdSchema }).strict(),
  z.object({ node: nodeIdSchema }).strict(),
]);
export type Target = z.infer<typeof bindingTargetSchema>;

export const boundaryBindingSchema = z.discriminatedUnion('state', [
  z.object({
    id: bindingIdSchema,
    role: bindingRoleSchema,
    order: uintSchema,
    state: z.literal('bound'),
    parent: endIdSchema,
    targets: z.array(bindingTargetSchema),
  }),
  z.object({
    id: bindingIdSchema,
    role: bindingRoleSchema,
    order: uintSchema,
    state: z.literal('pending'),
    parent: endIdSchema,
    targets: z.array(bindingTargetSchema),
  }),
  z.object({
    id: bindingIdSchema,
    role: bindingRoleSchema,
    order: uintSchema,
    state: z.literal('excluded'),
    parent: endIdSchema,
    reason: z.string(),
  }),
  z.object({
    id: bindingIdSchema,
    role: bindingRoleSchema,
    order: uintSchema,
    state: z.literal('orphan'),
    formerEnd: z.string().min(1),
    targets: z.array(bindingTargetSchema),
  }),
]);
export type BoundaryBinding = z.infer<typeof boundaryBindingSchema>;

export const decompositionPolicySchema = z.enum(['icom', 'toDfd', 'toIdef3', 'balance', 'scenario']);
export type DecompositionPolicy = z.infer<typeof decompositionPolicySchema>;

export const decompositionSchema = z.object({
  id: decompositionIdSchema,
  parentNode: nodeIdSchema,
  child: diagramIdSchema,
  policy: decompositionPolicySchema,
  bindings: z.array(boundaryBindingSchema),
});
export type Decomposition = z.infer<typeof decompositionSchema>;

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
});
export type ProcessModel = z.infer<typeof processModelSchema>;

export const kitFieldsSchema = z.object({
  usedAt: z.string(),
  author: z.string(),
  date: z.string(),
  revision: z.string(),
  lifecycleStatus: lifecycleStatusSchema,
  notes: z.array(z.string()).max(10),
  node: z.string(),
  title: z.string(),
  number: z.string(),
  template: z.enum(['ru', 'kit-en']),
});
export type KitFields = z.infer<typeof kitFieldsSchema>;

export const nodePresentationSchema = z.object({
  bounds: rectSchema,
  pinned: z.boolean(),
});
export type NodePresentation = z.infer<typeof nodePresentationSchema>;

export const relationPresentationSchema = z.object({
  waypoints: z.array(pointSchema),
  labelAt: pointSchema.optional(),
});
export type RelationPresentation = z.infer<typeof relationPresentationSchema>;

export const styleOverrideSchema = z.object({
  fill: colorSchema.optional(),
  stroke: colorSchema.optional(),
  lineWidth: positiveNumberSchema.optional(),
  textSize: positiveNumberSchema.optional(),
});
export type StyleOverride = z.infer<typeof styleOverrideSchema>;

export const pagePresentationSchema = z.object({
  bounds: rectSchema,
  showFrame: z.boolean(),
  frame: kitFieldsSchema,
});
export type PagePresentation = z.infer<typeof pagePresentationSchema>;

function recordBySchema<K extends z.ZodType<string>, V extends z.ZodTypeAny>(keySchema: K, valueSchema: V) {
  return z.record(keySchema, valueSchema);
}

export const presentationSchema = z.object({
  nodes: recordBySchema(nodeIdSchema, nodePresentationSchema) as z.ZodType<By<NodeId, NodePresentation>>,
  anchors: recordBySchema(
    z.union([boundaryIdSchema, vertexIdSchema]),
    pointSchema,
  ) as z.ZodType<By<BoundaryId | VertexId, z.infer<typeof pointSchema>>>,
  endOffsets: recordBySchema(endIdSchema, unitFractionSchema) as z.ZodType<By<EndId, number>>,
  relations: recordBySchema(
    relationIdSchema,
    relationPresentationSchema,
  ) as z.ZodType<By<RelationId, RelationPresentation>>,
  styles: recordBySchema(entityIdSchema, styleOverrideSchema) as z.ZodType<By<EntityId, StyleOverride>>,
  pages: recordBySchema(diagramIdSchema, pagePresentationSchema) as z.ZodType<By<DiagramId, PagePresentation>>,
});
export type Presentation = z.infer<typeof presentationSchema>;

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
  models: z.array(processModelSchema).length(1),
  presentation: presentationSchema,
});
export type ProjectDocument = z.infer<typeof projectDocumentSchema>;
