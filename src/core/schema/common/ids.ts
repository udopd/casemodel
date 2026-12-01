import { z } from 'zod';

export const nonEmptyIdSchema = z.string().min(1).max(128);

export const projectIdSchema = nonEmptyIdSchema.brand<'ProjectId'>();
export const modelIdSchema = nonEmptyIdSchema.brand<'ModelId'>();
export const diagramIdSchema = nonEmptyIdSchema.brand<'DiagramId'>();
export const nodeIdSchema = nonEmptyIdSchema.brand<'NodeId'>();
export const conceptIdSchema = nonEmptyIdSchema.brand<'ConceptId'>();
export const endIdSchema = nonEmptyIdSchema.brand<'EndId'>();
export const relationIdSchema = nonEmptyIdSchema.brand<'RelationId'>();
export const networkIdSchema = nonEmptyIdSchema.brand<'NetworkId'>();
export const vertexIdSchema = nonEmptyIdSchema.brand<'VertexId'>();
export const boundaryIdSchema = nonEmptyIdSchema.brand<'BoundaryId'>();
export const decompositionIdSchema = nonEmptyIdSchema.brand<'DecompositionId'>();
export const bindingIdSchema = nonEmptyIdSchema.brand<'BindingId'>();
export const openIdSchema = nonEmptyIdSchema.brand<'OpenId'>();
export const jobIdSchema = nonEmptyIdSchema.brand<'JobId'>();

export type ProjectId = z.infer<typeof projectIdSchema>;
export type ModelId = z.infer<typeof modelIdSchema>;
export type DiagramId = z.infer<typeof diagramIdSchema>;
export type NodeId = z.infer<typeof nodeIdSchema>;
export type ConceptId = z.infer<typeof conceptIdSchema>;
export type EndId = z.infer<typeof endIdSchema>;
export type RelationId = z.infer<typeof relationIdSchema>;
export type NetworkId = z.infer<typeof networkIdSchema>;
export type VertexId = z.infer<typeof vertexIdSchema>;
export type BoundaryId = z.infer<typeof boundaryIdSchema>;
export type DecompositionId = z.infer<typeof decompositionIdSchema>;
export type BindingId = z.infer<typeof bindingIdSchema>;
export type OpenId = z.infer<typeof openIdSchema>;
export type JobId = z.infer<typeof jobIdSchema>;

export type EntityId =
  | ProjectId
  | ModelId
  | DiagramId
  | NodeId
  | ConceptId
  | EndId
  | RelationId
  | NetworkId
  | VertexId
  | BoundaryId
  | DecompositionId
  | BindingId;

export const entityIdSchema = z.union([
  projectIdSchema,
  modelIdSchema,
  diagramIdSchema,
  nodeIdSchema,
  conceptIdSchema,
  endIdSchema,
  relationIdSchema,
  networkIdSchema,
  vertexIdSchema,
  boundaryIdSchema,
  decompositionIdSchema,
  bindingIdSchema,
]);
