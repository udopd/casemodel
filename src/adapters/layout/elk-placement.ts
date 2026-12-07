import ELK from 'elkjs/lib/elk.bundled.js';
import { clampRectToContainer } from '../../core/layout/bounds';
import { KIT_DIAGRAM_RECT } from '../../core/layout/kit-frame';
import { computeIdef0StaircaseBounds, defaultNodeSize } from '../../core/layout/placement';
import type { PlacementPort, PlacementSettings } from '../../core/ports/geometry';
import type { JobReply } from '../../core/ports/jobs';
import type { TextSize } from '../../core/ports/measurement';
import { ok } from '../../core/ports/result';
import type { NodeId } from '../../core/schema/common/ids';
import type { Rect } from '../../core/schema/common/primitives';
import type { GeometryError, Job } from '../../core/schema/geometry/scene';
import type { Diagram } from '../../core/schema/process/diagram';

export class ElkPlacementAdapter implements PlacementPort {
  private readonly elk = new ELK();

  async place(
    job: Job,
    _mode: 'initial' | 'auto',
    diagram: Diagram,
    currentBounds: Record<NodeId, Rect>,
    _measuredSizes: Record<NodeId, TextSize>,
    pins: Record<NodeId, boolean>,
    settings: PlacementSettings,
    _seed: number,
  ): Promise<JobReply<Record<NodeId, Rect>, GeometryError>> {
    if (diagram.notation === 'IDEF0' || diagram.notation === 'FEO') {
      const isRoot = diagram.nodes.filter((n) => n.kind === 'activity').length === 1;
      const bounds = computeIdef0StaircaseBounds(diagram, isRoot, currentBounds, pins);
      return { job, result: ok(bounds) };
    }

    const children = diagram.nodes.map((n) => {
      const b = currentBounds[n.id];
      const def = defaultNodeSize(n.kind);
      return {
        id: n.id,
        width: b?.width ?? def.width,
        height: b?.height ?? def.height,
      };
    });

    const nodeIdSet = new Set(diagram.nodes.map((n) => n.id));
    const edges = diagram.relations
      .filter(
        (r) =>
          'node' in r.from.at &&
          'node' in r.to.at &&
          nodeIdSet.has(r.from.at.node) &&
          nodeIdSet.has(r.to.at.node) &&
          r.from.at.node !== r.to.at.node,
      )
      .map((r) => ({
        id: r.id,
        sources: [(r.from.at as { node: NodeId }).node],
        targets: [(r.to.at as { node: NodeId }).node],
      }));

    try {
      const layouted = await this.elk.layout({
        id: diagram.id,
        layoutOptions: {
          'elk.algorithm': 'layered',
          'elk.direction': 'RIGHT',
          'elk.spacing.nodeNode': String(settings.verticalGap),
          'elk.layered.spacing.nodeNodeBetweenLayers': String(settings.horizontalGap),
          'elk.padding': `[top=${settings.diagramPadding},left=${settings.diagramPadding},bottom=${settings.diagramPadding},right=${settings.diagramPadding}]`,
        },
        children,
        edges,
      });

      const out: Record<NodeId, Rect> = {};
      for (const ch of layouted.children ?? []) {
        const nId = ch.id as NodeId;
        if (pins[nId] && currentBounds[nId]) {
          out[nId] = currentBounds[nId]!;
        } else {
          out[nId] = clampRectToContainer(
            {
              x: Math.round(KIT_DIAGRAM_RECT.x + (ch.x ?? 80)),
              y: Math.round(KIT_DIAGRAM_RECT.y + (ch.y ?? 80)),
              width: Math.round(ch.width ?? 160),
              height: Math.round(ch.height ?? 90),
            },
            KIT_DIAGRAM_RECT,
            24,
          );
        }
      }
      return { job, result: ok(out) };
    } catch {
      const out: Record<NodeId, Rect> = {};
      diagram.nodes.forEach((n, idx) => {
        if (pins[n.id] && currentBounds[n.id]) {
          out[n.id] = currentBounds[n.id]!;
        } else {
          const def = defaultNodeSize(n.kind);
          const col = idx % 4;
          const row = Math.floor(idx / 4);
          out[n.id] = {
            x: KIT_DIAGRAM_RECT.x + 60 + col * (def.width + 64),
            y: KIT_DIAGRAM_RECT.y + 60 + row * (def.height + 56),
            width: def.width,
            height: def.height,
          };
        }
      });
      return { job, result: ok(out) };
    }
  }
}
