import {
  executeLayoutWorkerRequest,
  type LayoutWorkerRequest,
  type LayoutWorkerResponse,
} from './layout.worker';

/**
 * Browser Web Worker client with automatic same-thread fallback when Web Workers are unavailable.
 */
export class LayoutWorkerClient {
  private worker: Worker | null = null;
  private pending = new Map<string, (res: LayoutWorkerResponse) => void>();

  private getWorker(): Worker | null {
    if (typeof Worker === 'undefined') {
      return null;
    }
    if (!this.worker) {
      try {
        this.worker = new Worker(new URL('./layout.worker.ts', import.meta.url));
        this.worker.onmessage = (event: MessageEvent<LayoutWorkerResponse>) => {
          const res = event.data;
          const jobId = res.reply.job.jobId;
          const resolver = this.pending.get(jobId);
          if (resolver) {
            this.pending.delete(jobId);
            resolver(res);
          }
        };
      } catch {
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
      this.pending.set(jobId, resolve);
      worker.postMessage(request);
    });
  }

  dispose(): void {
    this.worker?.terminate();
    this.worker = null;
    this.pending.clear();
  }
}
