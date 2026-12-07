import { DEFAULT_ROUTING_SETTINGS, routeDiagramRelations } from '../core/layout/router';
import type { RoutePaths, RoutingSettings } from '../core/ports/geometry';
import type { Diagram } from '../core/schema/process/diagram';
import type { Presentation } from '../core/schema/presentation';
import type { RouteWorkerRequest, RouteWorkerResponse } from './layout.worker';

export class LayoutWorkerClient {
  private worker: Worker | null = null;
  private counter = 0;
  private pending = new Map<
    string,
    { resolve: (r: RoutePaths) => void; fallback: () => RoutePaths }
  >();

  private ensureWorker(): Worker | null {
    if (this.worker) return this.worker;
    if (typeof Worker === 'undefined') return null;
    try {
      this.worker = new Worker(new URL('./layout.worker.ts', import.meta.url), {
        type: 'module',
      });
      this.worker.onmessage = (ev: MessageEvent<RouteWorkerResponse>) => {
        const entry = this.pending.get(ev.data.requestId);
        if (entry) {
          this.pending.delete(ev.data.requestId);
          entry.resolve(ev.data.routes);
        }
      };
      this.worker.onerror = () => {
        for (const [id, entry] of this.pending.entries()) {
          this.pending.delete(id);
          entry.resolve(entry.fallback());
        }
        this.worker?.terminate();
        this.worker = null;
      };
      return this.worker;
    } catch {
      return null;
    }
  }

  async routeDiagram(
    revision: number,
    diagram: Diagram,
    presentation: Presentation,
    settings: RoutingSettings = DEFAULT_ROUTING_SETTINGS,
  ): Promise<RoutePaths> {
    const fallback = () => routeDiagramRelations(diagram, presentation, settings);
    const w = this.ensureWorker();
    if (!w) {
      return fallback();
    }
    this.counter += 1;
    const requestId = `rt_${this.counter}`;
    return new Promise<RoutePaths>((resolve) => {
      const timer = setTimeout(() => {
        if (this.pending.has(requestId)) {
          this.pending.delete(requestId);
          resolve(fallback());
        }
      }, 2500);
      this.pending.set(requestId, {
        resolve: (r) => {
          clearTimeout(timer);
          resolve(r);
        },
        fallback,
      });
      const req: RouteWorkerRequest = { requestId, revision, diagram, presentation, settings };
      w.postMessage(req);
    });
  }

  dispose(): void {
    this.worker?.terminate();
    this.worker = null;
    for (const entry of this.pending.values()) {
      entry.resolve(entry.fallback());
    }
    this.pending.clear();
  }
}
