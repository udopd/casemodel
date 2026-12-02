// Existing workbench driver interfaces; portable S2 requests live in geometry.ts and scene.ts.
import type { Job, JobReply } from '../schema/common/diagnostics';
import type { BoundaryId, DiagramId, EndId, NodeId, RelationId, VertexId } from '../schema/common/ids';
import type { By, Point, Rect } from '../schema/common/primitives';
import type {
  DrawingScene,
  FontKey,
  GeometryError,
  RoutePaths,
} from '../schema/geometry/scene';
import type { Diagram, ProjectDocument } from '../schema/process/document';
import type { TextMeasurement } from './runtime';

export type PlacementMode = 'initial' | 'auto';

export interface LayoutSettings {
  readonly gridStep: number;
  readonly nodePadding: number;
  readonly portSpacing: number;
  readonly obstacleMargin: number;
  readonly feedbackLaneGap: number;
  readonly strategyVersion: string;
}

export interface WorkbenchEndpointPair {
  readonly relationId: RelationId;
  readonly fromEndId: EndId;
  readonly toEndId: EndId;
}

export interface SymbolCatalog {
  readonly profile: 'bpwin-ru';
}

export type MeasuredTextByKey = Record<string, TextMeasurement>;

export interface WorkbenchPlacementPort {
  place(
    job: Job,
    mode: PlacementMode,
    diagram: Diagram,
    currentBounds: By<NodeId, Rect>,
    measuredSizes: By<NodeId, TextMeasurement>,
    pins: By<NodeId, boolean>,
    settings: LayoutSettings,
    seed: number,
  ): Promise<JobReply<By<NodeId, Rect>, GeometryError>>;
}

export interface WorkbenchRoutingPort {
  route(
    job: Job,
    fixedBounds: By<NodeId, Rect>,
    endpointPairs: readonly WorkbenchEndpointPair[],
    orderedAnchors: By<BoundaryId | VertexId | EndId, Point>,
    obstacles: readonly Rect[],
    waypoints: By<RelationId, readonly Point[]>,
    settings: LayoutSettings,
  ): Promise<JobReply<RoutePaths, GeometryError>>;
}

export interface WorkbenchSceneBuilderPort {
  buildScene(
    job: Job,
    frozenDoc: ProjectDocument,
    diagramId: DiagramId,
    measurements: MeasuredTextByKey,
    routes: RoutePaths,
    symbols: SymbolCatalog,
    measureFont?: (text: string, font: FontKey, size: number) => TextMeasurement,
  ): JobReply<DrawingScene, GeometryError>;
}
