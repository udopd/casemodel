import { DEFAULT_ROUTING_SETTINGS, routeDiagramRelations } from '../core/layout/router';
import type { RoutePaths, RoutingSettings } from '../core/ports/geometry';
import type { Diagram } from '../core/schema/process/diagram';
import type { Presentation } from '../core/schema/presentation';

export interface RouteWorkerRequest {
  requestId: string;
  revision: number;
  diagram: Diagram;
  presentation: Presentation;
  settings?: RoutingSettings;
}

export interface RouteWorkerResponse {
  requestId: string;
  revision: number;
  routes: RoutePaths;
}

self.onmessage = (event: MessageEvent<RouteWorkerRequest>) => {
  const { requestId, revision, diagram, presentation, settings } = event.data;
  const routes = routeDiagramRelations(
    diagram,
    presentation,
    settings ?? DEFAULT_ROUTING_SETTINGS,
  );
  const response: RouteWorkerResponse = { requestId, revision, routes };
  self.postMessage(response);
};
