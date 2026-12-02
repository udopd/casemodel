import ELK, { type ElkExtendedEdge, type ElkNode } from 'elkjs/lib/elk.bundled.js';
import {
  DEFAULT_LAYOUT_SETTINGS,
  rectsOverlap,
} from '@/core/layout/bounds';
import {
  computeIdef0StaircasePlacement,
  computeTopologicalFallbackPlacement,
  resolveNodeDimensions,
  snapToGrid,
} from '@/core/layout/placement';
import type { LayoutSettings, PlacementMode, WorkbenchPlacementPort, TextMeasurement } from '@/core/ports';
import {
  ok,
  type By,
  type Diagram,
  type GeometryError,
  type Job,
  type JobReply,
  type NodeId,
  type Rect,
} from '@/core/schema';

/**
 * WorkbenchPlacementPort implementation using deterministic IDEF0 staircase rules and bundled elkjs for DFD/IDEF3.
 */
export class ElkPlacementAdapter implements WorkbenchPlacementPort {
  private readonly elk = new ELK();

  async place(
    job: Job,
    mode: PlacementMode,
    diagram: Diagram,
    currentBounds: By<NodeId, Rect>,
    measuredSizes: By<NodeId, TextMeasurement>,
    pins: By<NodeId, boolean>,
    settings: LayoutSettings = DEFAULT_LAYOUT_SETTINGS,
    seed = 42,
  ): Promise<JobReply<By<NodeId, Rect>, GeometryError>> {
    if (diagram.notation === 'IDEF0' || mode === 'initial') {
      const placed =
        diagram.notation === 'IDEF0'
          ? computeIdef0StaircasePlacement(diagram, currentBounds, measuredSizes, pins, settings)
          : computeTopologicalFallbackPlacement(diagram, currentBounds, measuredSizes, pins, settings);
      return { job, result: ok(placed) };
    }

    // DFD / IDEF3 ELK layered graph
    try {
      const sizeById = new Map<NodeId, { width: number; height: number }>();
      const children: ElkNode[] = diagram.nodes.map((node) => {
        const sz = resolveNodeDimensions(diagram, node.id, measuredSizes, settings);
        sizeById.set(node.id, sz);
        return {
          id: node.id,
          width: sz.width,
          height: sz.height,
        };
      });

      const edges: ElkExtendedEdge[] = [];
      diagram.relations.forEach((rel, idx) => {
        if ('node' in rel.from.at && 'node' in rel.to.at) {
          edges.push({
            id: `${rel.id}_${idx}`,
            sources: [rel.from.at.node],
            targets: [rel.to.at.node],
          });
        }
      });

      const laidOut = await this.elk.layout({
        id: diagram.id,
        layoutOptions: {
          'elk.algorithm': 'layered',
          'elk.direction': 'RIGHT',
          'elk.randomSeed': String(seed),
          'elk.spacing.nodeNode': String(Math.max(36, settings.nodePadding + 8)),
          'elk.layered.spacing.nodeNodeBetweenLayers': '86',
          'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
          'elk.padding': '[top=118,left=96,bottom=72,right=96]',
        },
        children,
        edges,
      });

      const result: By<NodeId, Rect> = {};
      const placedRects: Rect[] = [];

      // Keep pinned nodes fixed first
      for (const node of diagram.nodes) {
        if (pins[node.id] && currentBounds[node.id]) {
          const cur = currentBounds[node.id]!;
          const sz = sizeById.get(node.id) ?? { width: cur.width, height: cur.height };
          const fixed: Rect = {
            x: cur.x,
            y: cur.y,
            width: Math.max(cur.width, sz.width),
            height: Math.max(cur.height, sz.height),
          };
          result[node.id] = fixed;
          placedRects.push(fixed);
        }
      }

      for (const elkChild of laidOut.children ?? []) {
        const nodeId = elkChild.id as NodeId;
        if (result[nodeId]) continue;
        const sz = sizeById.get(nodeId) ?? {
          width: elkChild.width ?? 186,
          height: elkChild.height ?? 92,
        };
        const x = snapToGrid(Math.max(88, Math.round(elkChild.x ?? 100)), settings.gridStep);
        let y = snapToGrid(Math.max(116, Math.round(elkChild.y ?? 120)), settings.gridStep);

        let candidate: Rect = { x, y, width: sz.width, height: sz.height };
        let tries = 0;
        while (
          placedRects.some((r) => rectsOverlap(candidate, r, settings.nodePadding)) &&
          tries < 20
        ) {
          y += settings.gridStep * 3;
          candidate = { x, y, width: sz.width, height: sz.height };
          tries += 1;
        }
        result[nodeId] = candidate;
        placedRects.push(candidate);
      }

      return { job, result: ok(result) };
    } catch {
      const fallback = computeTopologicalFallbackPlacement(
        diagram,
        currentBounds,
        measuredSizes,
        pins,
        settings,
      );
      return { job, result: ok(fallback) };
    }
  }
}
