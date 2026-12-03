import { ElkPlacementAdapter } from '@/adapters/layout/elk-placement';
import { DEFAULT_LAYOUT_SETTINGS, routeDiagramOrthogonal } from '@/core/layout/bounds';
import { computeDefaultAnchorsForDiagram } from '@/core/layout/placement';
import type { CheckModelError, LayoutSettings, PlacementMode, TextMeasurement, WholeModelCheckValue } from '@/core/ports';
import type {
  BoundaryId,
  By,
  Diagram,
  EndId,
  GeometryError,
  Job,
  JobReply,
  NodeId,
  Point,
  ProjectDocument,
  Rect,
  RelationId,
  RoutePaths,
  VertexId,
} from '@/core/schema';
import { checkWholeModel } from '@/core/validators/check-model';

const placementAdapter = new ElkPlacementAdapter();

export type LayoutWorkerRequest =
  | {
      readonly type: 'route';
      readonly job: Job;
      readonly diagram: Diagram;
      readonly fixedBounds: By<NodeId, Rect>;
      readonly anchors: By<BoundaryId | VertexId, Point>;
      readonly manualWaypoints: By<RelationId, readonly Point[]>;
      readonly pageBounds?: Rect;
      readonly showFrame?: boolean;
      readonly endOffsets?: By<EndId, number>;
    }
  | {
      readonly type: 'autoLayout';
      readonly job: Job;
      readonly mode: PlacementMode;
      readonly diagram: Diagram;
      readonly currentBounds: By<NodeId, Rect>;
      readonly measuredSizes: By<NodeId, TextMeasurement>;
      readonly pins: By<NodeId, boolean>;
      readonly currentAnchors: By<BoundaryId | VertexId, Point>;
      readonly pageBounds: Rect;
      readonly settings?: LayoutSettings;
      readonly seed?: number;
    }
  | {
      readonly type: 'checkModel';
      readonly job: Job;
      readonly frozenDoc: ProjectDocument;
    };

export type LayoutWorkerResponse =
  | {
      readonly type: 'route_reply';
      readonly reply: JobReply<RoutePaths, GeometryError>;
    }
  | {
      readonly type: 'autoLayout_reply';
      readonly reply: JobReply<
        {
          readonly bounds: By<NodeId, Rect>;
          readonly anchors: By<BoundaryId | VertexId, Point>;
          readonly routes: RoutePaths;
        },
        GeometryError
      >;
    }
  | {
      readonly type: 'checkModel_reply';
      readonly reply: JobReply<WholeModelCheckValue, CheckModelError>;
    };

export async function executeLayoutWorkerRequest(
  req: LayoutWorkerRequest,
): Promise<LayoutWorkerResponse> {
  if (req.type === 'route') {
    return {
      type: 'route_reply',
      reply: routeDiagramOrthogonal(
        req.job,
        req.diagram,
        req.fixedBounds,
        req.anchors,
        req.manualWaypoints,
        DEFAULT_LAYOUT_SETTINGS.obstacleMargin,
        req.pageBounds,
        req.showFrame,
        req.endOffsets,
      ),
    };
  }

  if (req.type === 'checkModel') {
    return {
      type: 'checkModel_reply',
      reply: checkWholeModel(req.job, req.frozenDoc),
    };
  }

  const placedReply = await placementAdapter.place(
    req.job,
    req.mode,
    req.diagram,
    req.currentBounds,
    req.measuredSizes,
    req.pins,
    req.settings ?? DEFAULT_LAYOUT_SETTINGS,
    req.seed ?? 42,
  );
  if (!placedReply.result.ok) {
    return {
      type: 'autoLayout_reply',
      reply: { job: req.job, result: placedReply.result },
    };
  }

  const nextBounds = placedReply.result.value;
  const nextAnchors = computeDefaultAnchorsForDiagram(
    req.diagram,
    nextBounds,
    req.currentAnchors,
    req.pageBounds,
  );
  const routesReply = routeDiagramOrthogonal(
    req.job,
    req.diagram,
    nextBounds,
    nextAnchors,
    {},
    DEFAULT_LAYOUT_SETTINGS.obstacleMargin,
    req.pageBounds,
  );
  if (!routesReply.result.ok) {
    return {
      type: 'autoLayout_reply',
      reply: { job: req.job, result: routesReply.result },
    };
  }

  return {
    type: 'autoLayout_reply',
    reply: {
      job: req.job,
      result: {
        ok: true,
        value: {
          bounds: nextBounds,
          anchors: nextAnchors,
          routes: routesReply.result.value,
        },
      },
    },
  };
}

export function isStaleWorkerReply(
  activeRevision: number,
  activeOpenId: string,
  reply: JobReply<unknown, unknown>,
): boolean {
  return reply.job.revision !== activeRevision || reply.job.openId !== activeOpenId;
}

// Self-register inside dedicated Web Worker global scope without DOM globals
if (
  typeof self !== 'undefined' &&
  typeof (self as { importScripts?: unknown }).importScripts === 'function' &&
  'postMessage' in self
) {
  self.onmessage = (event: MessageEvent<LayoutWorkerRequest>) => {
    void executeLayoutWorkerRequest(event.data).then((response) => {
      self.postMessage(response);
    });
  };
}
