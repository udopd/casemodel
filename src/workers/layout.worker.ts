import { ElkPlacementAdapter } from '@/adapters/layout/elk-placement';
import { routeDiagramOrthogonal } from '@/core/layout/bounds';
import type { PlacementReply, PlacementRequest, RoutingReply, RoutingRequest } from '@/core/ports/geometry';
import type { JobReply } from '@/core/ports/jobs';

const placement = new ElkPlacementAdapter();

export type LayoutWorkerRequest = PlacementRequest | RoutingRequest;
export type LayoutWorkerResponse = PlacementReply | RoutingReply;

export function isPlacementRequest(request: LayoutWorkerRequest): request is PlacementRequest {
  return request.job.task === 'place';
}

export async function executeLayoutWorkerRequest(request: LayoutWorkerRequest): Promise<LayoutWorkerResponse> {
  return isPlacementRequest(request) ? placement.place(request) : routeDiagramOrthogonal(request);
}

// Snapshot preflight for the existing model-check consumer. Transport acceptance also compares the full job.
export function isStaleWorkerReply(activeRevision: number, activeOpenId: string, reply: JobReply<unknown, unknown>): boolean {
  return reply.job.revision !== activeRevision || reply.job.openId !== activeOpenId;
}

if (
  typeof self !== 'undefined'
  && typeof (self as { importScripts?: unknown }).importScripts === 'function'
  && 'postMessage' in self
) {
  self.onmessage = (event: MessageEvent<LayoutWorkerRequest>) => {
    void executeLayoutWorkerRequest(event.data).then(response => self.postMessage(response));
  };
}
