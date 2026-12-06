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

export function isOrthogonalPath(points: readonly Point[]): boolean {
  return points.length >= 2 && points.every((point, index) =>
    Number.isFinite(point.x) && Number.isFinite(point.y)
    && (!index || point.x === points[index - 1]!.x || point.y === points[index - 1]!.y));
}

const samePoint = (a: Readonly<Point>, b: Readonly<Point>) => a.x === b.x && a.y === b.y;

export function hasAnchoredRouteBatch(request: RoutingRequest, paths: RoutePaths): boolean {
  if (!hasCompleteRouteBatch(request.endpointPairs, paths)) return false;
  const anchors = new Map(request.orderedAnchors.map(anchor => [anchor.id, anchor.point]));
  if (anchors.size !== request.orderedAnchors.length) return false;
  return request.endpointPairs.every(({ relationId, from, to }) => {
    const path = paths[relationId]!;
    if (!path.ok) return true;
    const start = anchors.get(from);
    const end = anchors.get(to);
    return from !== to && Boolean(start && end && isOrthogonalPath(path.value)
      && samePoint(path.value[0]!, start) && samePoint(path.value.at(-1)!, end));
  });
}

// Check the key set on receipt of a successful worker batch before publishing any paths.
export function hasCompleteRouteBatch(pairs: readonly Pick<EndpointPair, 'relationId'>[], paths: RoutePaths): boolean {
  const ids = new Set(pairs.map(pair => pair.relationId));
  return ids.size === pairs.length && ids.size === Object.keys(paths).length
    && pairs.every(({ relationId }) => Object.hasOwn(paths, relationId) && paths[relationId] !== undefined);
}
