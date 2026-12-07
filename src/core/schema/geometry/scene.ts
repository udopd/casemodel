import type { DiagramId, EntityId, ModelId, OpenId, ProjectId, JobId } from '../common/ids';
import type { Color, FontKey, Point, Rect, UInt } from '../common/primitives';

export type JobTask = 'check' | 'place' | 'route' | 'scene' | 'export';

export type Job = {
  openId: OpenId;
  projectId: ProjectId;
  modelId: ModelId;
  revision: UInt;
  jobId: JobId;
  task: JobTask;
  diagramId?: DiagramId;
};

export type GeometryFault = {
  code: 'unmeasured' | 'noSpace' | 'unroutable';
  subjects: EntityId[];
};

export type GeometryError =
  | GeometryFault
  | { code: 'cancelled'; subjects: EntityId[] };

export type ResolvedStyle = {
  fill: Color | null;
  stroke: Color | null;
  lineWidth: number;
  dash: number[];
  textSize: number;
  fontWeight?: 'normal' | 'bold';
  fontStyle?: 'normal' | 'italic';
};

export type Primitive = {
  subject?: EntityId;
  layer: 'diagram' | 'frame';
  style: ResolvedStyle;
} & (
  | { kind: 'rect'; bounds: Rect; radius: number }
  | { kind: 'path'; d: string }
  | {
      kind: 'text';
      baseline: Point;
      text: string;
      font: FontKey;
      bounds: Rect;
      align?: 'left' | 'center' | 'right';
    }
);

export type DrawingScene = {
  diagramId: DiagramId;
  revision: UInt;
  bounds: Rect;
  items: Primitive[];
};
