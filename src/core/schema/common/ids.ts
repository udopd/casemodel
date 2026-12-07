import { z } from 'zod';

const nonEmptyId = z.string().min(1).max(128);

export const projectIdSchema = nonEmptyId.brand<'ProjectId'>();
export type ProjectId = z.infer<typeof projectIdSchema>;

export const modelIdSchema = nonEmptyId.brand<'ModelId'>();
export type ModelId = z.infer<typeof modelIdSchema>;

export const diagramIdSchema = nonEmptyId.brand<'DiagramId'>();
export type DiagramId = z.infer<typeof diagramIdSchema>;

export const nodeIdSchema = nonEmptyId.brand<'NodeId'>();
export type NodeId = z.infer<typeof nodeIdSchema>;

export const relationIdSchema = nonEmptyId.brand<'RelationId'>();
export type RelationId = z.infer<typeof relationIdSchema>;

export const endIdSchema = nonEmptyId.brand<'EndId'>();
export type EndId = z.infer<typeof endIdSchema>;

export const boundaryIdSchema = nonEmptyId.brand<'BoundaryId'>();
export type BoundaryId = z.infer<typeof boundaryIdSchema>;

export const networkIdSchema = nonEmptyId.brand<'NetworkId'>();
export type NetworkId = z.infer<typeof networkIdSchema>;

export const vertexIdSchema = nonEmptyId.brand<'VertexId'>();
export type VertexId = z.infer<typeof vertexIdSchema>;

export const conceptIdSchema = nonEmptyId.brand<'ConceptId'>();
export type ConceptId = z.infer<typeof conceptIdSchema>;

export const decompositionIdSchema = nonEmptyId.brand<'DecompositionId'>();
export type DecompositionId = z.infer<typeof decompositionIdSchema>;

export const bindingIdSchema = nonEmptyId.brand<'BindingId'>();
export type BindingId = z.infer<typeof bindingIdSchema>;

export const openIdSchema = nonEmptyId.brand<'OpenId'>();
export type OpenId = z.infer<typeof openIdSchema>;

export const jobIdSchema = nonEmptyId.brand<'JobId'>();
export type JobId = z.infer<typeof jobIdSchema>;

export const entityIdSchema = z.union([
  nodeIdSchema,
  relationIdSchema,
  endIdSchema,
  boundaryIdSchema,
  vertexIdSchema,
  networkIdSchema,
  conceptIdSchema,
  decompositionIdSchema,
  bindingIdSchema,
  diagramIdSchema,
  modelIdSchema,
]);
export type EntityId = z.infer<typeof entityIdSchema>;

export function asEntityId(
  id:
    | NodeId
    | RelationId
    | EndId
    | BoundaryId
    | VertexId
    | NetworkId
    | ConceptId
    | DecompositionId
    | BindingId
    | DiagramId
    | ModelId,
): EntityId {
  return id as EntityId;
}
