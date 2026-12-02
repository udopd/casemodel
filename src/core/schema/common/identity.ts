import { z } from "zod";

const Id = z.string().min(1);

export const ProjectId = Id.brand<"ProjectId">();
export const ModelId = Id.brand<"ModelId">();
export const DiagramId = Id.brand<"DiagramId">();
export const NodeId = Id.brand<"NodeId">();
export const RelationId = Id.brand<"RelationId">();
export const EndId = Id.brand<"EndId">();
export const BoundaryId = Id.brand<"BoundaryId">();
export const VertexId = Id.brand<"VertexId">();
export const NetworkId = Id.brand<"NetworkId">();
export const ConceptId = Id.brand<"ConceptId">();
export const DecompositionId = Id.brand<"DecompositionId">();
export const BindingId = Id.brand<"BindingId">();
export const OpenId = Id.brand<"OpenId">();
export const JobId = Id.brand<"JobId">();

export type ProjectId = z.infer<typeof ProjectId>;
export type ModelId = z.infer<typeof ModelId>;
export type DiagramId = z.infer<typeof DiagramId>;
export type NodeId = z.infer<typeof NodeId>;
export type RelationId = z.infer<typeof RelationId>;
export type EndId = z.infer<typeof EndId>;
export type BoundaryId = z.infer<typeof BoundaryId>;
export type VertexId = z.infer<typeof VertexId>;
export type NetworkId = z.infer<typeof NetworkId>;
export type ConceptId = z.infer<typeof ConceptId>;
export type DecompositionId = z.infer<typeof DecompositionId>;
export type BindingId = z.infer<typeof BindingId>;
export type OpenId = z.infer<typeof OpenId>;
export type JobId = z.infer<typeof JobId>;

export const EntityId = z.union([
  ProjectId, ModelId, DiagramId, NodeId, RelationId, EndId,
  BoundaryId, VertexId, NetworkId, ConceptId, DecompositionId, BindingId,
]);
export type EntityId = z.infer<typeof EntityId>;

export type By<K extends EntityId, V> = Partial<Record<K, V>>;

export const ISODateTime = z.iso.datetime({ offset: true });
export type ISODateTime = z.infer<typeof ISODateTime>;
