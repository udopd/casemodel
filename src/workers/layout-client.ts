import type { AsyncComputePort, CheckModelError, WholeModelCheckValue } from '@/core/ports';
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
import {
  executeLayoutWorkerRequest,
  type LayoutWorkerRequest,
  type LayoutWorkerResponse,
} from './layout.worker';

interface PendingWorkerEntry {
  readonly request: LayoutWorkerRequest;
  readonly resolve: (res: LayoutWorkerResponse) => void;
}

/**
 * Browser Web Worker client implementing AsyncComputePort with automatic same-thread fallback.
 */
export class LayoutWorkerClient implements AsyncComputePort {
  private worker: Worker | null = null;
  private workerDisabled = false;
  private pending = new Map<string, PendingWorkerEntry>();

  private fallbackPending(): void {
    const entries = [...this.pending.values()];
    this.pending.clear();
    for (const entry of entries) {
      void executeLayoutWorkerRequest(entry.request).then(entry.resolve);
    }
  }

  private getWorker(): Worker | null {
    if (this.workerDisabled || typeof Worker === 'undefined') {
      return null;
    }
    if (!this.worker) {
      try {
        this.worker = new Worker(new URL('./layout.worker.ts', import.meta.url));
        this.worker.onmessage = (event: MessageEvent<LayoutWorkerResponse>) => {
          const res = event.data;
          const jobId = res.reply.job.jobId;
          const entry = this.pending.get(jobId);
          if (entry) {
            this.pending.delete(jobId);
            entry.resolve(res);
          }
        };
        this.worker.onerror = () => {
          this.workerDisabled = true;
          this.worker?.terminate();
          this.worker = null;
          this.fallbackPending();
        };
        this.worker.onmessageerror = () => {
          this.workerDisabled = true;
          this.worker?.terminate();
          this.worker = null;
          this.fallbackPending();
        };
      } catch {
        this.workerDisabled = true;
        this.worker = null;
      }
    }
    return this.worker;
  }

  async run(request: LayoutWorkerRequest): Promise<LayoutWorkerResponse> {
    const worker = this.getWorker();
    if (!worker) {
      return executeLayoutWorkerRequest(request);
    }

    return new Promise<LayoutWorkerResponse>((resolve) => {
      const jobId = request.job.jobId;
      this.pending.set(jobId, { request, resolve });
      try {
        worker.postMessage(request);
      } catch {
        this.pending.delete(jobId);
        this.workerDisabled = true;
        this.worker?.terminate();
        this.worker = null;
        void executeLayoutWorkerRequest(request).then(resolve);
      }
    });
  }

  async checkModel(
    job: Job,
    frozenDoc: ProjectDocument,
  ): Promise<JobReply<WholeModelCheckValue, CheckModelError>> {
    const res = await this.run({
      type: 'checkModel',
      job,
      frozenDoc,
    });
    if (res.type === 'checkModel_reply') {
      return res.reply;
    }
    return { job, result: { ok: false, error: 'failed' } };
  }

  async routeDiagram(
    job: Job,
    diagram: Diagram,
    fixedBounds: By<NodeId, Rect>,
    anchors: By<BoundaryId | VertexId, Point>,
    manualWaypoints: By<RelationId, readonly Point[]>,
    pageBounds?: Rect,
    showFrame?: boolean,
    endOffsets?: By<EndId, number>,
  ): Promise<JobReply<RoutePaths, GeometryError>> {
    const res = await this.run({
      type: 'route',
      job,
      diagram,
      fixedBounds,
      anchors,
      manualWaypoints,
      ...(pageBounds ? { pageBounds } : {}),
      ...(showFrame !== undefined ? { showFrame } : {}),
      ...(endOffsets ? { endOffsets } : {}),
    });
    if (res.type === 'route_reply') {
      return res.reply;
    }
    return { job, result: { ok: false, error: { code: 'cancelled', subjects: [] } } };
  }

  dispose(): void {
    this.workerDisabled = true;
    this.worker?.terminate();
    this.worker = null;
    this.fallbackPending();
  }
}
