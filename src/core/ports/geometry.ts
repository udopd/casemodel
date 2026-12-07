import type {
  BoundaryId,
  EndId,
  EntityId,
  NodeId,
  RelationId,
  VertexId,
} from '../schema/common/ids';
import type { Point, Rect, Side } from '../schema/common/primitives';
import type {
  DrawingScene,
  GeometryError,
  GeometryFault,
  Job,
} from '../schema/geometry/scene';
import type { Diagram } from '../schema/process/diagram';
import type { ProjectDocument } from '../schema/project';
import type { JobReply } from './jobs';
import type { Result } from './result';
import type { TextSize } from './measurement';

export type RoutePaths = Record<RelationId, Result<Point[], GeometryFault>>;

export type EndpointPair = {
  relationId: RelationId;
  from: { id: EndId; point: Point; side?: Side; ownerId: EntityId };
  to: { id: EndId; point: Point; side?: Side; ownerId: EntityId };
};

export type RoutingSettings = {
  gridStep: number;
  obstacleMargin: number;
  bendPenalty: number;
  corridorPadding: number;
};

export type PlacementSettings = {
  horizontalGap: number;
  verticalGap: number;
  diagramPadding: number;
};

export interface PlacementPort {
  place(
    job: Job,
    mode: 'initial' | 'auto',
    diagram: Diagram,
    currentBounds: Record<NodeId, Rect>,
    measuredSizes: Record<NodeId, TextSize>,
    pins: Record<NodeId, boolean>,
    settings: PlacementSettings,
    seed: number,
  ): Promise<JobReply<Record<NodeId, Rect>, GeometryError>>;
}

export interface RoutingPort {
  route(
    job: Job,
    fixedBounds: Record<NodeId, Rect>,
    endpointPairs: EndpointPair[],
    orderedAnchors: Record<BoundaryId | VertexId, Point>,
    obstacles: Rect[],
    waypoints: Record<RelationId, Point[]>,
    settings: RoutingSettings,
  ): Promise<JobReply<RoutePaths, GeometryError>>;
}

export interface SceneBuilderPort {
  buildScene(
    job: Job,
    frozenDoc: ProjectDocument,
    diagramId: Diagram['id'],
    measurements: Record<string, TextSize>,
    routes: RoutePaths,
  ): JobReply<DrawingScene, GeometryError>;
}
