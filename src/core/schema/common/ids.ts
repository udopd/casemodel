import { z } from 'zod';
export const nonEmptyIdSchema = z.string().min(1);
export {
  ProjectId as projectIdSchema, ModelId as modelIdSchema, DiagramId as diagramIdSchema,
  NodeId as nodeIdSchema, ConceptId as conceptIdSchema, EndId as endIdSchema,
  RelationId as relationIdSchema, NetworkId as networkIdSchema, VertexId as vertexIdSchema,
  BoundaryId as boundaryIdSchema, DecompositionId as decompositionIdSchema,
  BindingId as bindingIdSchema, OpenId as openIdSchema, JobId as jobIdSchema, EntityId as entityIdSchema,
} from './identity';
export type {
  ProjectId, ModelId, DiagramId, NodeId, ConceptId, EndId, RelationId, NetworkId,
  VertexId, BoundaryId, DecompositionId, BindingId, OpenId, JobId, EntityId,
} from './identity';
