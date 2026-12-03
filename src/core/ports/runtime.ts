import type { Job, JobReply } from '../schema/common/diagnostics';
import type { BoundaryId, EndId, NodeId, RelationId, VertexId } from '../schema/common/ids';
import type { By, ISODateTime, Point, Rect } from '../schema/common/primitives';
import type { FontKey, GeometryError, RoutePaths } from '../schema/geometry/scene';
import type { Diagram, ProjectDocument } from '../schema/process/document';
import type { CheckModelError, WholeModelCheckValue } from './validation';

export interface ClockPort {
  nowIso(): ISODateTime;
}

export interface IdGeneratorPort {
  nextId(prefix: string): string;
}

export interface TextMeasurement {
  readonly width: number;
  readonly height: number;
}

export interface TextMeasurementPort {
  measureText(text: string, font: FontKey, fontSize: number, maxWidth?: number): TextMeasurement;
}

export interface AsyncComputePort {
  checkModel(
    job: Job,
    frozenDoc: ProjectDocument,
  ): Promise<JobReply<WholeModelCheckValue, CheckModelError>>;

  routeDiagram(
    job: Job,
    diagram: Diagram,
    fixedBounds: By<NodeId, Rect>,
    anchors: By<BoundaryId | VertexId, Point>,
    manualWaypoints: By<RelationId, readonly Point[]>,
    pageBounds?: Rect,
    showFrame?: boolean,
    endOffsets?: By<EndId, number>,
  ): Promise<JobReply<RoutePaths, GeometryError>>;

  dispose?(): void;
}
