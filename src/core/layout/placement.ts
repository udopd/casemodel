import type { LayoutSettings, TextMeasurement } from '@/core/ports';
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
  DEFAULT_LAYOUT_SETTINGS,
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

/**
 * Resolves measured text size and port-count spacing requirements into final node dimensions.
 */
export function resolveNodeDimensions(
  diagram: Diagram,
  nodeId: NodeId,
  measuredSizes: By<NodeId, TextMeasurement>,
  settings: LayoutSettings = DEFAULT_LAYOUT_SETTINGS,
): Size {
  const node = diagram.nodes.find((n) => n.id === nodeId);
  const base = node ? defaultNodeSize(node.kind) : { width: 186, height: 92 };

  if (node?.kind === 'junction') {
    return computeMinSizeForPorts(diagram, nodeId, base, 14);
  }

  const measured = measuredSizes[nodeId];
  const withText: Size = measured
    ? {
        width: Math.max(base.width, Math.min(280, Math.ceil(measured.width + 36))),
        height: Math.max(base.height, Math.min(180, Math.ceil(measured.height + 44))),
      }
    : base;

  return computeMinSizeForPorts(diagram, nodeId, withText, settings.portSpacing);
}

/**
 * Deterministic IDEF0 staircase placement inside the KIT working area, honoring pinned bounds.
 */
export function computeIdef0StaircasePlacement(
  diagram: Diagram,
  currentBounds: By<NodeId, Rect>,
  measuredSizes: By<NodeId, TextMeasurement>,
  pins: By<NodeId, boolean>,
  settings: LayoutSettings = DEFAULT_LAYOUT_SETTINGS,
): By<NodeId, Rect> {
  const result: By<NodeId, Rect> = {};
  const count = diagram.nodes.length;
  if (count === 0) return result;

  // Keep A-0 single context activity centered
  if (count === 1) {
    const only = diagram.nodes[0]!;
    const existing = currentBounds[only.id];
    if (pins[only.id] && existing) {
      result[only.id] = existing;
      return result;
    }
    const sz = resolveNodeDimensions(diagram, only.id, measuredSizes, settings);
    result[only.id] = {
      x: snapToGrid(Math.round((1020 - sz.width) / 2), settings.gridStep),
      y: snapToGrid(Math.round(310 - sz.height / 2), settings.gridStep),
      width: sz.width,
      height: sz.height,
    };
    return result;
  }

  const placedRects: Rect[] = [];
  for (const node of diagram.nodes) {
    if (pins[node.id] && currentBounds[node.id]) {
      const sz = resolveNodeDimensions(diagram, node.id, measuredSizes, settings);
      const pinned = currentBounds[node.id]!;
      const rect: Rect = {
        x: pinned.x,
        y: pinned.y,
        width: Math.max(pinned.width, sz.width),
        height: Math.max(pinned.height, sz.height),
      };
      result[node.id] = rect;
      placedRects.push(rect);
    }
  }

  const availW = 720;
  const availH = 340;
  const stepX = count > 1 ? Math.min(180, Math.floor(availW / count)) : 0;
  const stepY = count > 1 ? Math.min(82, Math.floor(availH / count)) : 0;

  diagram.nodes.forEach((node, idx) => {
    if (result[node.id]) return;
    const sz = resolveNodeDimensions(diagram, node.id, measuredSizes, settings);
    let x = snapToGrid(116 + idx * stepX, settings.gridStep);
    let y = snapToGrid(132 + idx * stepY, settings.gridStep);

    let candidate: Rect = { x, y, width: sz.width, height: sz.height };
    let attempts = 0;
    while (placedRects.some((r) => rectsOverlap(candidate, r, settings.nodePadding)) && attempts < 24) {
      y += settings.gridStep * 3;
      x += settings.gridStep * 2;
      candidate = { x, y, width: sz.width, height: sz.height };
      attempts += 1;
    }
    result[node.id] = candidate;
    placedRects.push(candidate);
  });

  return result;
}

/**
 * Deterministic topological fallback placement for DFD/IDEF3 (also used when ELK runs async/worker).
 */
export function computeTopologicalFallbackPlacement(
  diagram: Diagram,
  currentBounds: By<NodeId, Rect>,
  measuredSizes: By<NodeId, TextMeasurement>,
  pins: By<NodeId, boolean>,
  settings: LayoutSettings = DEFAULT_LAYOUT_SETTINGS,
): By<NodeId, Rect> {
  const result: By<NodeId, Rect> = {};
  const placed: Rect[] = [];

  for (const node of diagram.nodes) {
    if (pins[node.id] && currentBounds[node.id]) {
      const sz = resolveNodeDimensions(diagram, node.id, measuredSizes, settings);
      const cur = currentBounds[node.id]!;
      const rect: Rect = {
        x: cur.x,
        y: cur.y,
        width: Math.max(cur.width, sz.width),
        height: Math.max(cur.height, sz.height),
      };
      result[node.id] = rect;
      placed.push(rect);
    }
  }

  // Kahn-inspired rank computation (tolerant to cycles)
  const inEdges = new Map<NodeId, NodeId[]>();
  const rank = new Map<NodeId, number>();
  for (const n of diagram.nodes) {
    inEdges.set(n.id, []);
    rank.set(n.id, 0);
  }
  for (const rel of diagram.relations) {
    if ('node' in rel.from.at && 'node' in rel.to.at && rel.from.at.node !== rel.to.at.node) {
      inEdges.get(rel.to.at.node)?.push(rel.from.at.node);
    }
  }

  for (let pass = 0; pass < diagram.nodes.length; pass += 1) {
    for (const rel of diagram.relations) {
      if ('node' in rel.from.at && 'node' in rel.to.at && rel.from.at.node !== rel.to.at.node) {
        const fromRank = rank.get(rel.from.at.node) ?? 0;
        const toRank = rank.get(rel.to.at.node) ?? 0;
        if (toRank <= fromRank && fromRank + 1 < diagram.nodes.length) {
          rank.set(rel.to.at.node, fromRank + 1);
        }
      }
    }
  }

  const columns = new Map<number, typeof diagram.nodes>();
  for (const n of diagram.nodes) {
    if (result[n.id]) continue;
    const r = n.kind === 'store' ? Math.max(1, rank.get(n.id) ?? 0) : (rank.get(n.id) ?? 0);
    const list = columns.get(r) ?? [];
    list.push(n);
    columns.set(r, list);
  }

  const colKeys = [...columns.keys()].sort((a, b) => a - b);
  colKeys.forEach((colKey, colIdx) => {
    const colNodes = columns.get(colKey) ?? [];
    colNodes.forEach((node, rowIdx) => {
      const sz = resolveNodeDimensions(diagram, node.id, measuredSizes, settings);
      const x = snapToGrid(110 + colIdx * 235, settings.gridStep);
      let y = snapToGrid(136 + rowIdx * 130, settings.gridStep);
      let candidate: Rect = { x, y, width: sz.width, height: sz.height };
      let tries = 0;
      while (placed.some((p) => rectsOverlap(candidate, p, settings.nodePadding)) && tries < 20) {
        y += settings.gridStep * 3;
        candidate = { x, y, width: sz.width, height: sz.height };
        tries += 1;
      }
      result[node.id] = candidate;
      placed.push(candidate);
    });
  });

  return result;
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
