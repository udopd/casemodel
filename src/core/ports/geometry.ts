import type { By, EndId, EntityId, NodeId, RelationId } from "../schema/common/identity.ts";
import type { Point, Rect, UInt } from "../schema/common/primitives.ts";
import type { Diagram, End, Side } from "../schema/process/diagram.ts";
import type { DiagramJob, JobReply } from "./jobs.ts";
import type { Result } from "./result.ts";

export type GeometryFault = { code: "unmeasured" | "noSpace" | "unroutable"; subjects: EntityId[] };
export type GeometryError = GeometryFault | { code: "cancelled"; subjects: EntityId[] };
// A successful batch contains exactly the requested relation IDs, including individual faults.
export type RoutePaths = By<RelationId, Result<Point[], GeometryFault>>;

type InputBounds = Readonly<By<NodeId, Readonly<Rect>>>;
export type NodeSize = Readonly<Pick<Rect, "width" | "height">>;
export type PlacementSettings = { nodeGap: number; layerGap: number };
export type PlacementRequest = {
  job: DiagramJob<"place">;
  mode: "initial" | "auto";
  diagram: Diagram;
  currentBounds: InputBounds;
  measuredSizes: Readonly<By<NodeId, NodeSize>>;
  pinned: readonly NodeId[];
  settings: PlacementSettings;
  seed: UInt;
};
export type PlacementReply = JobReply<By<NodeId, Rect>, GeometryError, DiagramJob<"place">>;
export interface PlacementPort {
  place(request: PlacementRequest): Promise<PlacementReply>;
}

export type EndpointPair = { relationId: RelationId; from: EndId; to: EndId; feedback: boolean };
export type RouteAnchor = Pick<End, "id" | "at" | "order"> & { point: Readonly<Point>; outward: Side };
export type RouteObstacle = {
  kind: "frame" | "label";
  subject: EntityId;
  bounds: Readonly<Rect>;
  // Only these ends' terminal stubs may cross the reserved rectangle.
  terminalEnds: readonly EndId[];
};
export type RoutingSettings = { clearance: number; bendPenalty: number; feedbackLaneGap: number };
export type RoutingRequest = {
  job: DiagramJob<"route">;
  fixedBounds: InputBounds;
  endpointPairs: readonly EndpointPair[];
  orderedAnchors: readonly RouteAnchor[];
  obstacles: readonly RouteObstacle[];
  waypoints: Readonly<By<RelationId, readonly Readonly<Point>[]>>;
  settings: RoutingSettings;
  seed: UInt;
};
export type RoutingReply = JobReply<RoutePaths, GeometryError, DiagramJob<"route">>;
export interface RoutingPort {
  route(request: RoutingRequest): Promise<RoutingReply>;
}

// Check the key set on receipt of a successful worker batch before publishing any paths.
export function hasCompleteRouteBatch(pairs: readonly EndpointPair[], paths: RoutePaths): boolean {
  const ids = new Set(pairs.map(pair => pair.relationId));
  return ids.size === pairs.length && ids.size === Object.keys(paths).length
    && pairs.every(({ relationId }) => Object.hasOwn(paths, relationId) && paths[relationId] !== undefined);
}
