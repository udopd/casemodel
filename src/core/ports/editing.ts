import type {
  BindingId, BoundaryId, By, ConceptId, DecompositionId, DiagramId, EndId, EntityId,
  ISODateTime, NodeId, RelationId, VertexId,
} from "../schema/common/identity.ts";
import type { Rect, UInt } from "../schema/common/primitives.ts";
import type { Decomposition } from "../schema/process/decomposition.ts";
import type { ArrowNetwork, Concept, Endpoint, Node, Relation } from "../schema/process/diagram.ts";
import type { ProjectDocument } from "../schema/project.ts";
import type { Snapshot } from "./jobs.ts";
import type { Result } from "./result.ts";

export type DeleteTarget =
  | { node: NodeId }
  | { relation: RelationId }
  | { boundary: BoundaryId }
  | { vertex: VertexId }
  | { decomposition: DecompositionId };

export type Action =
  | { kind: "createNode"; diagram: DiagramId; node: Node; bounds: Rect; newConcepts: Concept[] }
  | { kind: "connect"; diagram: DiagramId; relation: Relation; newConcepts: Concept[]; newNetworks: ArrowNetwork[] }
  | { kind: "reconnect"; diagram: DiagramId; end: EndId; at: Endpoint; order: UInt }
  | { kind: "moveNodes"; diagram: DiagramId; bounds: By<NodeId, Rect> }
  | {
      kind: "decompose"; parentNode: NodeId; decomposition: DecompositionId; child: DiagramId;
      title: string; policy: Decomposition["policy"];
    }
  | { kind: "deleteSelection"; diagram: DiagramId; targets: DeleteTarget[]; descendants: "restrict" | "cascade" }
  | { kind: "deleteConcept"; concept: ConceptId };

export type ProjectionIds = {
  decomposition: DecompositionId;
  parentEnd: EndId;
  binding?: BindingId;
  boundary?: BoundaryId;
};
export type Edit = { base: Snapshot; action: Action; issuedAt: ISODateTime; projections: ProjectionIds[] };
export type EditError =
  | { code: "stale" | "missing" | "conflict" | "invalidStructure" }
  | { code: "inUse"; concept: ConceptId; referrers: EntityId[] };
export type Change = { next: ProjectDocument; touched: EntityId[]; diagrams: DiagramId[] };

export type ApplyEdit = (document: ProjectDocument, edit: Edit) => Result<Change | "unchanged", EditError>;

export interface HistoryCommands {
  undo(base: Snapshot, issuedAt: ISODateTime): Result<Change, "stale" | "empty">;
  redo(base: Snapshot, issuedAt: ISODateTime): Result<Change, "stale" | "empty">;
}
