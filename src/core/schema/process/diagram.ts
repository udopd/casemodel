import { z } from "zod";
import {
  BoundaryId, ConceptId, DiagramId, EndId, NetworkId, NodeId, RelationId, VertexId,
} from "../common/identity.ts";
import { UInt } from "../common/primitives.ts";

const ConceptEntry = z.strictObject({
  id: ConceptId, name: z.string(), definition: z.string(),
});

export const ArrowConcept = ConceptEntry.extend({
  kind: z.literal("flow"), parts: z.array(ConceptId),
});

export const Concept = z.discriminatedUnion("kind", [
  ArrowConcept,
  ConceptEntry.extend({ kind: z.enum(["external", "store"]) }),
]);

export const ReferentTarget = z.union([
  z.strictObject({ node: NodeId }),
  z.strictObject({ diagram: DiagramId }),
  z.strictObject({ unresolved: z.string() }),
]);

const NodeEntry = z.strictObject({ id: NodeId });

export const Node = z.discriminatedUnion("kind", [
  NodeEntry.extend({ kind: z.enum(["activity", "process"]), name: z.string() }),
  NodeEntry.extend({ kind: z.enum(["external", "store"]), concept: ConceptId }),
  NodeEntry.extend({
    kind: z.literal("uow"), name: z.string(), context: z.string(), elaboration: z.string(),
  }),
  NodeEntry.extend({
    kind: z.literal("junction"),
    op: z.enum(["andAsync", "andSync", "orAsync", "orSync", "xor"]),
    intent: z.enum(["in", "out"]),
  }),
  NodeEntry.extend({ kind: z.literal("referent"), name: z.string(), target: ReferentTarget }),
]);

export const Side = z.enum(["left", "top", "right", "bottom"]);
export const Endpoint = z.union([
  z.strictObject({ node: NodeId, side: Side }),
  z.strictObject({ boundary: BoundaryId }),
  z.strictObject({ vertex: VertexId }),
]);

export const End = z.strictObject({
  id: EndId, at: Endpoint, order: UInt, tunnelBelow: z.literal(true).optional(),
});

const RelationEntry = z.strictObject({ id: RelationId, from: End, to: End });
export const Relation = z.discriminatedUnion("kind", [
  RelationEntry.extend({ kind: z.literal("segment"), network: NetworkId, concept: ConceptId }),
  RelationEntry.extend({ kind: z.literal("dataFlow"), concept: ConceptId }),
  RelationEntry.extend({
    kind: z.enum(["precedence", "relational", "objectFlow"]), label: z.string(),
  }),
]);

export const Vertex = z.strictObject({ id: VertexId, kind: z.enum(["branch", "join"]) });
export const ArrowNetwork = z.strictObject({ id: NetworkId, vertices: z.array(Vertex) });
export const Boundary = z.strictObject({
  id: BoundaryId,
  side: Side,
  order: UInt,
  concept: ConceptId,
  origin: z.enum(["generated", "authored"]),
  tunnelAbove: z.literal(true).optional(),
});

export const Diagram = z.strictObject({
  id: DiagramId,
  notation: z.enum(["IDEF0", "DFD", "IDEF3"]),
  title: z.string(),
  nodes: z.array(Node),
  relations: z.array(Relation),
  boundaries: z.array(Boundary),
  networks: z.array(ArrowNetwork),
});

export type ArrowConcept = z.infer<typeof ArrowConcept>;
export type Concept = z.infer<typeof Concept>;
export type Node = z.infer<typeof Node>;
export type Side = z.infer<typeof Side>;
export type Endpoint = z.infer<typeof Endpoint>;
export type End = z.infer<typeof End>;
export type Relation = z.infer<typeof Relation>;
export type Vertex = z.infer<typeof Vertex>;
export type ArrowNetwork = z.infer<typeof ArrowNetwork>;
export type Boundary = z.infer<typeof Boundary>;
export type Diagram = z.infer<typeof Diagram>;
