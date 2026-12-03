import { z } from 'zod';
import {
  bindingIdSchema,
  boundaryIdSchema,
  conceptIdSchema,
  decompositionIdSchema,
  diagramIdSchema,
  endIdSchema,
  nodeIdSchema,
  relationIdSchema,
  vertexIdSchema,
  type BoundaryId,
  type ConceptId,
  type DiagramId,
  type EntityId,
  type NodeId,
  type VertexId,
} from '../common/ids';
import { snapshotSchema } from '../common/diagnostics';
import {
  isoDateTimeSchema,
  pointSchema,
  rectSchema,
  uintSchema,
  type By,
  type Point,
  type Rect,
} from '../common/primitives';
import {
  arrowNetworkSchema,
  bindingTargetSchema,
  boundarySchema,
  conceptSchema,
  decompositionPolicySchema,
  endpointSchema,
  junctionOpSchema,
  kitFieldsSchema,
  nodeSchema,
  referentTargetSchema,
  relationSchema,
  sideSchema,
  type ProjectDocument,
} from '../process/document';

export const deleteTargetSchema = z.union([
  z.object({ node: nodeIdSchema }).strict(),
  z.object({ relation: relationIdSchema }).strict(),
  z.object({ boundary: boundaryIdSchema }).strict(),
  z.object({ vertex: vertexIdSchema }).strict(),
  z.object({ decomposition: decompositionIdSchema }).strict(),
]);
export type DeleteTarget = z.infer<typeof deleteTargetSchema>;

export const splitSegmentVertexKindSchema = z.enum(['branch', 'join']);
export type SplitSegmentVertexKind = z.infer<typeof splitSegmentVertexKindSchema>;

export const tunnelToggleSchema = z.union([
  z.object({ end: endIdSchema, tunnelBelow: z.boolean() }).strict(),
  z.object({ boundary: boundaryIdSchema, tunnelAbove: z.boolean() }).strict(),
]);
export type TunnelToggle = z.infer<typeof tunnelToggleSchema>;

export const bindingResolutionSchema = z.union([
  z
    .object({
      mode: z.literal('bind'),
      targets: z.array(bindingTargetSchema),
      newBoundaries: z
        .array(
          z.object({
            boundary: boundarySchema,
            anchor: pointSchema,
          }),
        )
        .optional(),
    })
    .strict(),
  z
    .object({
      mode: z.literal('exclude'),
      reason: z.string(),
    })
    .strict(),
  z.object({ mode: z.literal('clearOrphan') }).strict(),
]);
export type BindingResolution = z.infer<typeof bindingResolutionSchema>;

export const actionSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('createNode'),
    diagram: diagramIdSchema,
    node: nodeSchema,
    bounds: rectSchema,
    newConcepts: z.array(conceptSchema),
  }),
  z.object({
    kind: z.literal('connect'),
    diagram: diagramIdSchema,
    relation: relationSchema,
    newConcepts: z.array(conceptSchema),
    newNetworks: z.array(arrowNetworkSchema),
  }),
  z.object({
    kind: z.literal('reconnect'),
    diagram: diagramIdSchema,
    end: endIdSchema,
    at: endpointSchema,
    order: uintSchema,
  }),
  z.object({
    kind: z.literal('moveNodes'),
    diagram: diagramIdSchema,
    bounds: z.record(nodeIdSchema, rectSchema) as z.ZodType<By<NodeId, Rect>>,
  }),
  z.object({
    kind: z.literal('decompose'),
    parentNode: nodeIdSchema,
    decomposition: decompositionIdSchema,
    child: diagramIdSchema,
    title: z.string(),
    policy: decompositionPolicySchema,
    initialNodes: z
      .array(
        z.object({
          node: nodeSchema,
          bounds: rectSchema,
        }),
      )
      .optional(),
  }),
  z.object({
    kind: z.literal('pasteNodes'),
    diagram: diagramIdSchema,
    nodes: z
      .array(
        z.object({
          node: nodeSchema,
          bounds: rectSchema,
        }),
      )
      .min(1),
    newConcepts: z.array(conceptSchema),
  }),
  z.object({
    kind: z.literal('deleteSelection'),
    diagram: diagramIdSchema,
    targets: z.array(deleteTargetSchema),
    descendants: z.enum(['restrict', 'cascade']),
  }),
  z.object({
    kind: z.literal('createConcept'),
    concept: conceptSchema,
  }),
  z.object({
    kind: z.literal('deleteConcept'),
    concept: conceptIdSchema,
  }),
  z.object({
    kind: z.literal('splitSegment'),
    diagram: diagramIdSchema,
    segment: relationIdSchema,
    vertexId: vertexIdSchema,
    vertexKind: splitSegmentVertexKindSchema,
    vertexAnchor: pointSchema,
    trunkVertexEndId: endIdSchema,
    continuationRelationId: relationIdSchema,
    continuationVertexEndId: endIdSchema,
    branchRelationId: relationIdSchema,
    branchFromEndId: endIdSchema,
    branchToEndId: endIdSchema,
    newEndpoint: endpointSchema,
    newConceptId: conceptIdSchema.optional(),
    newConcepts: z.array(conceptSchema),
  }),
  z.object({
    kind: z.literal('updateNode'),
    diagram: diagramIdSchema,
    node: nodeIdSchema,
    patch: z.object({
      name: z.string().optional(),
      context: z.string().optional(),
      elaboration: z.string().optional(),
      op: junctionOpSchema.optional(),
      intent: z.enum(['in', 'out']).optional(),
      target: referentTargetSchema.optional(),
      concept: conceptIdSchema.optional(),
    }),
  }),
  z.object({
    kind: z.literal('updateConcept'),
    concept: conceptIdSchema,
    name: z.string().optional(),
    definition: z.string().optional(),
    parts: z.array(conceptIdSchema).optional(),
  }),
  z.object({
    kind: z.literal('updateDiagram'),
    diagram: diagramIdSchema,
    title: z.string().optional(),
    nodeOrder: z.array(nodeIdSchema).optional(),
    pinNodes: (z.record(nodeIdSchema, z.boolean()) as z.ZodType<By<NodeId, boolean>>).optional(),
    frame: kitFieldsSchema.partial().optional(),
    showFrame: z.boolean().optional(),
  }),
  z.object({
    kind: z.literal('updateModelMeta'),
    title: z.string().optional(),
    purpose: z.string().optional(),
    viewpoint: z.string().optional(),
    author: z.string().optional(),
  }),
  z.object({
    kind: z.literal('setTunnel'),
    diagram: diagramIdSchema,
    target: tunnelToggleSchema,
  }),
  z.object({
    kind: z.literal('createBoundary'),
    diagram: diagramIdSchema,
    boundary: boundarySchema,
    anchor: pointSchema,
    newConcepts: z.array(conceptSchema),
  }),
  z.object({
    kind: z.literal('updateBoundary'),
    diagram: diagramIdSchema,
    boundary: boundaryIdSchema,
    anchor: pointSchema.optional(),
    side: sideSchema.optional(),
    order: uintSchema.optional(),
    concept: conceptIdSchema.optional(),
  }),
  z.object({
    kind: z.literal('moveAnchors'),
    diagram: diagramIdSchema,
    anchors: z.record(z.union([boundaryIdSchema, vertexIdSchema]), pointSchema) as z.ZodType<
      By<BoundaryId | VertexId, Point>
    >,
  }),
  z.object({
    kind: z.literal('updateRelation'),
    diagram: diagramIdSchema,
    relation: relationIdSchema,
    concept: conceptIdSchema.optional(),
    label: z.string().optional(),
    nextKind: z.enum(['precedence', 'relational', 'objectFlow']).optional(),
    waypoints: z.array(pointSchema).optional(),
    labelAt: pointSchema.nullable().optional(),
  }),
  z.object({
    kind: z.literal('replaceDecomposition'),
    decomposition: decompositionIdSchema,
    newDecomposition: decompositionIdSchema,
    child: diagramIdSchema,
    title: z.string(),
    policy: decompositionPolicySchema,
  }),
  z.object({
    kind: z.literal('reconcileBinding'),
    decomposition: decompositionIdSchema,
    binding: bindingIdSchema,
    resolution: bindingResolutionSchema,
  }),
  z.object({
    kind: z.literal('applyAutoLayout'),
    diagram: diagramIdSchema,
    bounds: z.record(nodeIdSchema, rectSchema) as z.ZodType<By<NodeId, Rect>>,
    anchors: z.record(z.union([boundaryIdSchema, vertexIdSchema]), pointSchema) as z.ZodType<
      By<BoundaryId | VertexId, Point>
    >,
    relationWaypoints: z.record(relationIdSchema, z.array(pointSchema)).optional(),
  }),
]);
export type Action = z.infer<typeof actionSchema>;

export const projectionIdsSchema = z.object({
  decomposition: decompositionIdSchema,
  parentEnd: endIdSchema,
  binding: bindingIdSchema.optional(),
  boundary: boundaryIdSchema.optional(),
});
export type ProjectionIds = z.infer<typeof projectionIdsSchema>;

export const editSchema = z.object({
  base: snapshotSchema,
  action: actionSchema,
  issuedAt: isoDateTimeSchema,
  projections: z.array(projectionIdsSchema),
});
export type Edit = z.infer<typeof editSchema>;

export interface Change {
  readonly next: ProjectDocument;
  readonly touched: EntityId[];
  readonly diagrams: DiagramId[];
}

export type EditError =
  | { readonly code: 'stale' | 'missing' | 'conflict' | 'invalidStructure' }
  | { readonly code: 'inUse'; readonly concept: ConceptId; readonly referrers: EntityId[] };

export type { ConceptId };
