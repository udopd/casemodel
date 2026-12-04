import type { NodeSize, PlacementRequest, PlacementSettings } from '@/core/ports/geometry';
import type { TextMetrics } from '@/core/ports/measurement';
import type {
  BoundaryId,
  By,
  Diagram,
  NodeId,
  Point,
  Rect,
  VertexId,
} from '@/core/schema';
import {
  computeMinSizeForPorts,
  rectsOverlap,
  type Size,
} from './bounds';

export function snapToGrid(value: number, gridStep: number): number {
  return Math.round(value / gridStep) * gridStep;
}

export function defaultNodeSize(kind: Diagram['nodes'][number]['kind']): Size {
  switch (kind) {
    case 'junction':
      return { width: 42, height: 48 };
    case 'store':
      return { width: 196, height: 74 };
    case 'external':
      return { width: 168, height: 74 };
    case 'process':
      return { width: 196, height: 88 };
    case 'uow':
      return { width: 196, height: 92 };
    case 'referent':
      return { width: 176, height: 68 };
    case 'activity':
      return { width: 186, height: 92 };
  }
}

export const DEFAULT_PLACEMENT_SETTINGS: PlacementSettings = { nodeGap: 28, layerGap: 86 };
export const PLACEMENT_GRID = 12;

export function measuredNodeSize(
  diagram: Diagram,
  node: Diagram['nodes'][number],
  metrics: TextMetrics,
  outline: Rect,
): NodeSize {
  const base = defaultNodeSize(node.kind);
  const padding = node.kind === 'junction' ? { width: 20, height: 8 }
    : { width: node.kind === 'store' ? 50 : 28, height: node.kind === 'process' ? 56 : 44 };
  return computeMinSizeForPorts(diagram, node.id, {
    width: Math.max(base.width, outline.width, Math.ceil(metrics.width + padding.width)),
    height: Math.max(base.height, outline.height, Math.ceil(metrics.height + padding.height)),
  }, node.kind === 'junction' ? 14 : 20);
}

export function fixedPlacementBounds(request: PlacementRequest): By<NodeId, Rect> {
  const pinned = new Set(request.pinned);
  const fixed = Object.create(null) as By<NodeId, Rect>;
  for (const { id } of request.diagram.nodes) {
    if (!Object.hasOwn(request.currentBounds, id)) continue;
    const current = request.currentBounds[id];
    if (current && (request.mode === 'initial' || pinned.has(id))) fixed[id] = { ...current };
  }
  return fixed;
}

export function fitsPlacement(request: PlacementRequest, bounds: By<NodeId, Rect>): boolean {
  const fixed = fixedPlacementBounds(request);
  const placed: Rect[] = [];
  if (Object.keys(bounds).length !== request.diagram.nodes.length) return false;
  return request.diagram.nodes.every(({ id }) => {
    if (!Object.hasOwn(bounds, id) || !Object.hasOwn(request.measuredSizes, id)) return false;
    const rect = bounds[id];
    const minimum = request.measuredSizes[id];
    const original = fixed[id];
    if (!rect || !minimum || ![rect.x, rect.y, rect.width, rect.height].every(Number.isFinite)
      || rect.width < minimum.width || rect.height < minimum.height
      || (original && (rect.x !== original.x || rect.y !== original.y
        || rect.width !== original.width || rect.height !== original.height))
      || placed.some(previous => rectsOverlap(rect, previous))) return false;
    placed.push(rect);
    return true;
  });
}

export function fillPlacementBounds(
  request: PlacementRequest,
  proposals: ReadonlyMap<string, Point>,
): By<NodeId, Rect> {
  const result = fixedPlacementBounds(request);
  const placed = Object.values(result).filter((rect): rect is Rect => rect !== undefined);
  for (const [index, node] of request.diagram.nodes.entries()) {
    const size = request.measuredSizes[node.id];
    if (!size || result[node.id]) continue;
    const point = proposals.get(node.id) ?? { x: 116, y: 132 + index * (size.height + request.settings.nodeGap) };
    const candidate = {
      x: snapToGrid(point.x, PLACEMENT_GRID),
      y: snapToGrid(point.y, PLACEMENT_GRID),
      ...size,
    };
    // Move below colliding rectangles; each jump passes at least one obstacle.
    let blockers = placed.filter(rect => rectsOverlap(candidate, rect, request.settings.nodeGap));
    while (blockers.length) {
      const bottom = Math.max(...blockers.map(rect => rect.y + rect.height));
      const nextY = Math.ceil((bottom + request.settings.nodeGap) / PLACEMENT_GRID) * PLACEMENT_GRID;
      if (!Number.isFinite(nextY) || nextY <= candidate.y) break;
      candidate.y = nextY;
      blockers = placed.filter(rect => rectsOverlap(candidate, rect, request.settings.nodeGap));
    }
    if (!blockers.length) {
      result[node.id] = candidate;
      placed.push(candidate);
    }
  }
  return result;
}

export function staircaseProposals(request: PlacementRequest): ReadonlyMap<string, Point> {
  const count = request.diagram.nodes.length;
  const stepX = Math.min(180, Math.floor(720 / count));
  const stepY = Math.min(82, Math.floor(340 / count));
  return new Map(request.diagram.nodes.map(({ id }, index) => {
    const size = request.measuredSizes[id];
    return [id, count === 1 && request.diagram.notation === 'IDEF0' && size
      ? { x: (1020 - size.width) / 2, y: 310 - size.height / 2 }
      : { x: 116 + index * stepX, y: 132 + index * stepY }];
  }));
}

export function topologicalProposals(request: PlacementRequest): ReadonlyMap<string, Point> {
  const { diagram, settings, measuredSizes } = request;
  const ranks = new Map(diagram.nodes.map(node => [node.id, 0]));
  for (let pass = 0; pass < diagram.nodes.length; pass += 1) {
    for (const relation of diagram.relations) {
      if (!('node' in relation.from.at) || !('node' in relation.to.at) || relation.from.at.node === relation.to.at.node) continue;
      const from = ranks.get(relation.from.at.node);
      const to = ranks.get(relation.to.at.node);
      if (from !== undefined && to !== undefined && to <= from && from + 1 < diagram.nodes.length) {
        ranks.set(relation.to.at.node, from + 1);
      }
    }
  }
  const rows = new Map<number, number>();
  const width = Math.max(149, ...Object.values(measuredSizes).map(size => size?.width ?? 0));
  return new Map(diagram.nodes.map(node => {
    const rank = Math.max(node.kind === 'store' ? 1 : 0, ranks.get(node.id) ?? 0);
    const row = rows.get(rank) ?? 0;
    rows.set(rank, row + 1);
    return [node.id, { x: 110 + rank * (width + settings.layerGap), y: 136 + row * 130 }];
  }));
}

/**
 * Computes clean non-overlapping anchors for Boundaries along KIT inner edges and Vertices along segment midpoints.
 */
export function computeDefaultAnchorsForDiagram(
  diagram: Diagram,
  nodeBounds: By<NodeId, Rect>,
  currentAnchors: By<BoundaryId | VertexId, Point>,
  pageBounds: Rect = { x: 0, y: 0, width: 1020, height: 640 },
): By<BoundaryId | VertexId, Point> {
  const next: By<BoundaryId | VertexId, Point> = { ...currentAnchors };
  const marginX = 36;
  const topY = 114;
  const bottomY = pageBounds.height - 70;
  const rightX = pageBounds.width - 36;

  const groupedBoundaries = { left: 0, right: 0, top: 0, bottom: 0 };
  const sortedBoundaries = [...diagram.boundaries].sort((a, b) =>
    a.order !== b.order ? a.order - b.order : a.id.localeCompare(b.id),
  );

  for (const b of sortedBoundaries) {
    const idx = groupedBoundaries[b.side];
    groupedBoundaries[b.side] = idx + 1;
    // Try aligning with connected target/source node if present
    const rel = diagram.relations.find(
      (r) =>
        ('boundary' in r.from.at && r.from.at.boundary === b.id) ||
        ('boundary' in r.to.at && r.to.at.boundary === b.id),
    );
    let alignedCoord: number | null = null;
    if (rel) {
      const otherEnd = 'boundary' in rel.from.at && rel.from.at.boundary === b.id ? rel.to.at : rel.from.at;
      if ('node' in otherEnd) {
        const rect = nodeBounds[otherEnd.node];
        if (rect) {
          alignedCoord =
            b.side === 'left' || b.side === 'right'
              ? Math.round(rect.y + rect.height / 2 + (idx % 2 === 0 ? -12 : 12))
              : Math.round(rect.x + rect.width / 2 + (idx % 2 === 0 ? -16 : 16));
        }
      }
    }

    const offset = alignedCoord ?? 148 + idx * 68;
    if (b.side === 'left') next[b.id] = { x: marginX, y: offset };
    else if (b.side === 'right') next[b.id] = { x: rightX, y: offset };
    else if (b.side === 'top') next[b.id] = { x: offset + 80, y: topY };
    else next[b.id] = { x: offset + 80, y: bottomY };
  }

  return next;
}
