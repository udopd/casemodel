import type { PlacementPort, PlacementReply, PlacementRequest, RoutingPort, RoutingReply, RoutingRequest } from '@/core/ports/geometry';
import { matchesJob } from '@/core/ports/jobs';
import { err } from '@/core/schema';
import { executeLayoutWorkerRequest, isPlacementRequest, type LayoutWorkerRequest, type LayoutWorkerResponse } from './layout.worker';

type Pending = { request: LayoutWorkerRequest; resolve: (reply: LayoutWorkerResponse) => void };

function failed(request: LayoutWorkerRequest, cancelled: boolean): LayoutWorkerResponse {
  const { diagramId } = request.job;
  return isPlacementRequest(request)
    ? { job: request.job, result: err({ code: cancelled ? 'cancelled' : 'noSpace', subjects: [diagramId] }) }
    : { job: request.job, result: err({ code: cancelled ? 'cancelled' : 'unroutable', subjects: [diagramId] }) };
}

export class LayoutWorkerClient implements PlacementPort, RoutingPort {
  private worker: Worker | null = null;
  private pending = new Map<string, Pending>();

  private getWorker(): Worker | null {
    if (typeof Worker === 'undefined') return null;
    if (this.worker) return this.worker;
    try {
      const worker = new Worker(new URL('./layout.worker.ts', import.meta.url));
      worker.onmessage = (event: MessageEvent<LayoutWorkerResponse>) => {
        if (worker !== this.worker) return;
        const reply = event.data;
        const pending = reply?.job && this.pending.get(reply.job.jobId);
        if (!pending || !matchesJob(pending.request.job, reply.job)) return;
        this.pending.delete(reply.job.jobId);
        pending.resolve(reply);
      };
      worker.onerror = () => this.finishPending(worker, false);
      worker.onmessageerror = () => this.finishPending(worker, false);
      this.worker = worker;
      return worker;
    } catch {
      return null;
    }
  }

  private async run(request: LayoutWorkerRequest): Promise<LayoutWorkerResponse> {
    const worker = this.getWorker();
    if (!worker) return executeLayoutWorkerRequest(request).catch(() => failed(request, false));
    if (this.pending.has(request.job.jobId)) return failed(request, true);
    return new Promise(resolve => {
      this.pending.set(request.job.jobId, { request, resolve });
      try {
        worker.postMessage(request);
      } catch {
        this.finishPending(worker, false);
      }
    });
  }

  async place(request: PlacementRequest): Promise<PlacementReply> {
    const reply = await this.run(request);
    return reply.job.task === 'place'
      ? reply as PlacementReply : { job: request.job, result: err({ code: 'cancelled', subjects: [request.job.diagramId] }) };
  }

  async route(request: RoutingRequest): Promise<RoutingReply> {
    const reply = await this.run(request);
    return reply.job.task === 'route'
      ? reply as RoutingReply : { job: request.job, result: err({ code: 'cancelled', subjects: [request.job.diagramId] }) };
  }

  private finishPending(worker: Worker, cancelled: boolean): void {
    if (worker !== this.worker) return;
    worker.terminate();
    this.worker = null;
    const pending = this.pending;
    this.pending = new Map();
    for (const { request, resolve } of pending.values()) {
      if (cancelled) resolve(failed(request, true));
      else void executeLayoutWorkerRequest(request).then(resolve, () => resolve(failed(request, false)));
    }
  }

  dispose(): void {
    if (this.worker) this.finishPending(this.worker, true);
  }
}
