import { ElkPlacementAdapter } from '@/adapters/layout/elk-placement';
import { routeDiagramOrthogonal } from '@/core/layout/bounds';
import type { PlacementReply, PlacementRequest, RoutingReply, RoutingRequest } from '@/core/ports/geometry';
import { checkWholeModel } from '@/core/validators/check-model';
import type { CheckModel } from '@/core/ports/check';
import type { JobReply } from '@/core/ports/jobs';

const placement = new ElkPlacementAdapter();

export type CheckRequest = { job: Parameters<CheckModel>[0]; frozenDoc: Parameters<CheckModel>[1] };
export type LayoutWorkerRequest = PlacementRequest | RoutingRequest | CheckRequest;
export function isCheckRequest(request: LayoutWorkerRequest): request is CheckRequest { return request.job.task === 'check'; }
export type LayoutWorkerResponse = PlacementReply | RoutingReply | ReturnType<CheckModel>;

export function isPlacementRequest(request: LayoutWorkerRequest): request is PlacementRequest {
  return request.job.task === 'place';
}

export async function executeLayoutWorkerRequest(request: LayoutWorkerRequest): Promise<LayoutWorkerResponse> {
  if (isCheckRequest(request)) return { job: request.job, result: checkWholeModel(request.job, request.frozenDoc).result };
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
