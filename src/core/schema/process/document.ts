// Workbench-compatible names for the canonical v1 schemas. No second file format.
import { z } from 'zod';
import { Diagram, Node, ReferentTarget } from './diagram';
import { Decomposition, BoundaryBinding } from './decomposition';
import { ProjectDocument } from '../project';
import type { NodeId, RelationId, DiagramId, EntityId } from '../common/identity';
export {
  ArrowConcept as arrowConceptSchema, Concept as conceptSchema, Node as nodeSchema,
  Endpoint as endpointSchema, End as endSchema, Relation as relationSchema,
  Vertex as arrowVertexSchema, ArrowNetwork as arrowNetworkSchema,
  Boundary as boundarySchema, Diagram as diagramSchema, Side as sideSchema,
  ReferentTarget as referentTargetSchema,
} from './diagram';
export type { ArrowConcept, Concept, Node, Endpoint, End, Relation, Vertex as ArrowVertex,
  ArrowNetwork, Boundary, Diagram, Side } from './diagram';
export { Decomposition as decompositionSchema, BoundaryBinding as boundaryBindingSchema,
  Target as bindingTargetSchema } from './decomposition';
export type { Decomposition, BoundaryBinding, Target } from './decomposition';
export { ProcessModel as processModelSchema, ProjectDocument as projectDocumentSchema } from '../project';
export type { ProcessModel, ProjectDocument } from '../project';
export { KitFields as kitFieldsSchema, Presentation as presentationSchema } from '../presentation';
export type { KitFields, Presentation } from '../presentation';
export const notationSchema = Diagram.shape.notation;
export type Notation = z.infer<typeof notationSchema>;
export const decompositionPolicySchema = Decomposition.shape.policy;
export type DecompositionPolicy = z.infer<typeof decompositionPolicySchema>;
export const bindingRoleSchema = BoundaryBinding.options[0].shape.role;
export type BindingRole = z.infer<typeof bindingRoleSchema>;
export const junctionOpSchema = Node.options[3].shape.op;
export type JunctionOp = z.infer<typeof junctionOpSchema>;
export const lifecycleStatusSchema = z.enum(['working', 'draft', 'recommended', 'publication']);
export type LifecycleStatus = z.infer<typeof lifecycleStatusSchema>;
export type ReferentTarget = z.infer<typeof ReferentTarget>;
export type ProjectMeta = ProjectDocument['meta'];
export type NodePresentation = NonNullable<ProjectDocument['presentation']['nodes'][NodeId]>;
export type RelationPresentation = NonNullable<ProjectDocument['presentation']['relations'][RelationId]>;
export type PagePresentation = NonNullable<ProjectDocument['presentation']['pages'][DiagramId]>;
export type StyleOverride = NonNullable<ProjectDocument['presentation']['styles'][EntityId]>;
