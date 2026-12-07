import type { EndpointPair, RoutePaths, RoutingSettings } from '../ports/geometry';
import { err, ok } from '../ports/result';
import type {
  BoundaryId,
  EndId,
  EntityId,
  NodeId,
  VertexId,
} from '../schema/common/ids';
import type { Point, Rect, Side } from '../schema/common/primitives';
import type { Diagram, End, Endpoint } from '../schema/process/diagram';
import type { Presentation } from '../schema/presentation';
import {
  defaultBoundaryAnchor,
  KIT_DIAGRAM_RECT,
} from './kit-frame';
import { inflateRect, rectsOverlap, segmentIntersectsRect } from './bounds';

export const DEFAULT_ROUTING_SETTINGS: RoutingSettings = {
  gridStep: 16,
  obstacleMargin: 18,
  bendPenalty: 38,
  corridorPadding: 28,
};

export function allocateEndOffsets(
  diagram: Diagram,
  presentation: Presentation,
): Record<EndId, number> {
  const result: Record<EndId, number> = { ...presentation.endOffsets };
  const byNodeSide = new Map<string, End[]>();

  for (const rel of diagram.relations) {
    for (const end of [rel.from, rel.to]) {
      if ('node' in end.at) {
        const key = `${end.at.node}::${end.at.side}`;
        const list = byNodeSide.get(key) ?? [];
        list.push(end);
        byNodeSide.set(key, list);
      }
    }
  }

  for (const [, list] of byNodeSide.entries()) {
    const sorted = [...list].sort((a, b) =>
      a.order !== b.order ? a.order - b.order : a.id.localeCompare(b.id),
    );
    const count = sorted.length;
    sorted.forEach((end, i) => {
      if (result[end.id] === undefined) {
        result[end.id] = (i + 1) / (count + 1);
      }
    });
  }

  return result;
}

export function resolveEndpointPoint(
  ep: Endpoint,
  endId: EndId,
  nodeBounds: Record<NodeId, Rect>,
  anchors: Record<BoundaryId | VertexId, Point>,
  endOffsets: Record<EndId, number>,
  diagram: Diagram,
): Point {
  if ('node' in ep) {
    const rect = nodeBounds[ep.node];
    if (!rect) return { x: KIT_DIAGRAM_RECT.x + 100, y: KIT_DIAGRAM_RECT.y + 100 };
    const frac = Math.min(0.92, Math.max(0.08, endOffsets[endId] ?? 0.5));
    switch (ep.side) {
      case 'left':
        return { x: rect.x, y: Math.round(rect.y + rect.height * frac) };
      case 'right':
        return { x: rect.x + rect.width, y: Math.round(rect.y + rect.height * frac) };
      case 'top':
        return { x: Math.round(rect.x + rect.width * frac), y: rect.y };
      case 'bottom':
        return { x: Math.round(rect.x + rect.width * frac), y: rect.y + rect.height };
    }
  }
  if ('boundary' in ep) {
    const existing = anchors[ep.boundary];
    if (existing) return existing;
    const b = diagram.boundaries.find((x) => x.id === ep.boundary);
    if (!b) return { x: KIT_DIAGRAM_RECT.x, y: KIT_DIAGRAM_RECT.y + 120 };
    const sameSide = diagram.boundaries.filter((x) => x.side === b.side);
    const idx = Math.max(0, sameSide.findIndex((x) => x.id === b.id));
    return defaultBoundaryAnchor(b.side, idx, sameSide.length);
  }
  return (
    anchors[ep.vertex] ?? {
      x: KIT_DIAGRAM_RECT.x + 300,
      y: KIT_DIAGRAM_RECT.y + 240,
    }
  );
}

function stepOutFromSide(p: Point, side: Side | undefined, dist: number): Point {
  if (!side) return p;
  switch (side) {
    case 'left':
      return { x: p.x - dist, y: p.y };
    case 'right':
      return { x: p.x + dist, y: p.y };
    case 'top':
      return { x: p.x, y: p.y - dist };
    case 'bottom':
      return { x: p.x, y: p.y + dist };
  }
}

function simplifyOrthogonal(pts: Point[]): Point[] {
  if (pts.length <= 2) return pts;
  const dedup: Point[] = [];
  for (const p of pts) {
    const prev = dedup[dedup.length - 1];
    if (!prev || prev.x !== p.x || prev.y !== p.y) {
      dedup.push(p);
    }
  }
  if (dedup.length <= 2) return dedup;
  const out: Point[] = [dedup[0]!];
  for (let i = 1; i < dedup.length - 1; i += 1) {
    const a = out[out.length - 1]!;
    const b = dedup[i]!;
    const c = dedup[i + 1]!;
    const sameX = Math.abs(a.x - b.x) < 0.5 && Math.abs(b.x - c.x) < 0.5;
    const sameY = Math.abs(a.y - b.y) < 0.5 && Math.abs(b.y - c.y) < 0.5;
    if (!sameX && !sameY) {
      out.push(b);
    }
  }
  out.push(dedup[dedup.length - 1]!);
  return out;
}

function buildVisibilityGridRoute(
  startStub: Point,
  endStub: Point,
  obstacles: Rect[],
  bendPenalty: number,
): Point[] | null {
  const xsSet = new Set<number>([
    startStub.x,
    endStub.x,
    Math.round((startStub.x + endStub.x) / 2),
    KIT_DIAGRAM_RECT.x + 18,
    KIT_DIAGRAM_RECT.x + KIT_DIAGRAM_RECT.width - 18,
  ]);
  const ysSet = new Set<number>([
    startStub.y,
    endStub.y,
    Math.round((startStub.y + endStub.y) / 2),
    KIT_DIAGRAM_RECT.y + 18,
    KIT_DIAGRAM_RECT.y + KIT_DIAGRAM_RECT.height - 18,
  ]);

  for (const r of obstacles) {
    xsSet.add(Math.round(r.x));
    xsSet.add(Math.round(r.x + r.width));
    ysSet.add(Math.round(r.y));
    ysSet.add(Math.round(r.y + r.height));
  }

  const xs = Array.from(xsSet).sort((a, b) => a - b);
  const ys = Array.from(ysSet).sort((a, b) => a - b);

  const sx = xs.indexOf(startStub.x);
  const sy = ys.indexOf(startStub.y);
  const tx = xs.indexOf(endStub.x);
  const ty = ys.indexOf(endStub.y);
  if (sx < 0 || sy < 0 || tx < 0 || ty < 0) return null;

  type Dir = 0 | 1 | 2 | 3 | 4; // 0=none, 1=R, 2=L, 3=D, 4=U
  interface State {
    ix: number;
    iy: number;
    dir: Dir;
    g: number;
    f: number;
  }

  const key = (ix: number, iy: number, dir: Dir): number =>
    ((iy * xs.length + ix) * 5) + dir;

  const distMap = new Map<number, number>();
  const prevMap = new Map<number, number>();
  const open: State[] = [];

  const h = (ix: number, iy: number): number =>
    Math.abs(xs[ix]! - xs[tx]!) + Math.abs(ys[iy]! - ys[ty]!);

  const startKey = key(sx, sy, 0);
  distMap.set(startKey, 0);
  open.push({ ix: sx, iy: sy, dir: 0, g: 0, f: h(sx, sy) });

  const blockedSeg = (p1: Point, p2: Point): boolean => {
    for (const obs of obstacles) {
      if (segmentIntersectsRect(p1, p2, obs)) return true;
    }
    return false;
  };

  let bestEndKey: number | null = null;
  let guard = 0;

  while (open.length > 0 && guard < 12000) {
    guard += 1;
    let minIdx = 0;
    for (let i = 1; i < open.length; i += 1) {
      if (open[i]!.f < open[minIdx]!.f) minIdx = i;
    }
    const curr = open.splice(minIdx, 1)[0]!;
    const currKey = key(curr.ix, curr.iy, curr.dir);
    if (curr.g > (distMap.get(currKey) ?? Infinity)) continue;

    if (curr.ix === tx && curr.iy === ty) {
      bestEndKey = currKey;
      break;
    }

    const pCurr: Point = { x: xs[curr.ix]!, y: ys[curr.iy]! };
    const neighbors: { ix: number; iy: number; dir: Dir }[] = [];
    if (curr.ix + 1 < xs.length) neighbors.push({ ix: curr.ix + 1, iy: curr.iy, dir: 1 });
    if (curr.ix - 1 >= 0) neighbors.push({ ix: curr.ix - 1, iy: curr.iy, dir: 2 });
    if (curr.iy + 1 < ys.length) neighbors.push({ ix: curr.ix, iy: curr.iy + 1, dir: 3 });
    if (curr.iy - 1 >= 0) neighbors.push({ ix: curr.ix, iy: curr.iy - 1, dir: 4 });

    for (const nb of neighbors) {
      const pNext: Point = { x: xs[nb.ix]!, y: ys[nb.iy]! };
      if (blockedSeg(pCurr, pNext)) continue;
      const segLen = Math.abs(pNext.x - pCurr.x) + Math.abs(pNext.y - pCurr.y);
      const bend = curr.dir !== 0 && curr.dir !== nb.dir ? bendPenalty : 0;
      const g = curr.g + segLen + bend;
      const nbKey = key(nb.ix, nb.iy, nb.dir);
      if (g < (distMap.get(nbKey) ?? Infinity)) {
        distMap.set(nbKey, g);
        prevMap.set(nbKey, currKey);
        open.push({
          ix: nb.ix,
          iy: nb.iy,
          dir: nb.dir,
          g,
          f: g + h(nb.ix, nb.iy),
        });
      }
    }
  }

  if (bestEndKey === null) return null;

  const rev: Point[] = [];
  let cursor: number | undefined = bestEndKey;
  while (cursor !== undefined) {
    const rem = cursor % 5;
    const cell = (cursor - rem) / 5;
    const ix = cell % xs.length;
    const iy = Math.floor(cell / xs.length);
    rev.push({ x: xs[ix]!, y: ys[iy]! });
    cursor = prevMap.get(cursor);
  }
  rev.reverse();
  return rev;
}

export function routePairOrthogonal(
  pair: EndpointPair,
  obstacles: Rect[],
  manualWaypoints: Point[],
  settings: RoutingSettings = DEFAULT_ROUTING_SETTINGS,
  laneOffset = 0,
): Point[] {
  const start = pair.from.point;
  const end = pair.to.point;

  if (manualWaypoints.length > 0) {
    const raw: Point[] = [start];
    let prev = start;
    for (const wp of manualWaypoints) {
      if (Math.abs(prev.x - wp.x) > 1 && Math.abs(prev.y - wp.y) > 1) {
        raw.push({ x: wp.x, y: prev.y });
      }
      raw.push(wp);
      prev = wp;
    }
    if (Math.abs(prev.x - end.x) > 1 && Math.abs(prev.y - end.y) > 1) {
      raw.push({ x: prev.x, y: end.y });
    }
    raw.push(end);
    return simplifyOrthogonal(raw);
  }

  const stubDist = 20 + (laneOffset % 4) * 6;
  const startStub = stepOutFromSide(start, pair.from.side, stubDist);
  const endStub = stepOutFromSide(end, pair.to.side, stubDist);

  // Exclude source and target owner rects from inflated obstacle collision at stub entry
  const inflated = obstacles.map((r) => inflateRect(r, settings.obstacleMargin));

  const gridPath = buildVisibilityGridRoute(
    startStub,
    endStub,
    inflated,
    settings.bendPenalty,
  );

  if (gridPath) {
    return simplifyOrthogonal([start, startStub, ...gridPath, endStub, end]);
  }

  // Deterministic exterior corridor fallback for feedback or crowded layouts
  const isFeedback = end.x < start.x - 10;
  if (isFeedback) {
    const corridorY =
      Math.max(
        KIT_DIAGRAM_RECT.y + 24,
        Math.min(startStub.y, endStub.y) - 96 - (laneOffset % 5) * 14,
      );
    return simplifyOrthogonal([
      start,
      startStub,
      { x: startStub.x, y: corridorY },
      { x: endStub.x, y: corridorY },
      endStub,
      end,
    ]);
  }

  const midX = Math.round((startStub.x + endStub.x) / 2) + (laneOffset % 3) * 8;
  return simplifyOrthogonal([
    start,
    startStub,
    { x: midX, y: startStub.y },
    { x: midX, y: endStub.y },
    endStub,
    end,
  ]);
}

export function routeDiagramRelations(
  diagram: Diagram,
  presentation: Presentation,
  settings: RoutingSettings = DEFAULT_ROUTING_SETTINGS,
): RoutePaths {
  const endOffsets = allocateEndOffsets(diagram, presentation);
  const nodeBounds: Record<NodeId, Rect> = {};
  for (const n of diagram.nodes) {
    const b = presentation.nodes[n.id]?.bounds;
    if (b) nodeBounds[n.id] = b;
  }

  const obstacles = Object.values(nodeBounds);
  const out: RoutePaths = {};

  diagram.relations.forEach((rel, idx) => {
    const fromPoint = resolveEndpointPoint(
      rel.from.at,
      rel.from.id,
      nodeBounds,
      presentation.anchors,
      endOffsets,
      diagram,
    );
    const toPoint = resolveEndpointPoint(
      rel.to.at,
      rel.to.id,
      nodeBounds,
      presentation.anchors,
      endOffsets,
      diagram,
    );
    const fromOwner: EntityId =
      'node' in rel.from.at
        ? rel.from.at.node
        : 'boundary' in rel.from.at
          ? rel.from.at.boundary
          : rel.from.at.vertex;
    const toOwner: EntityId =
      'node' in rel.to.at
        ? rel.to.at.node
        : 'boundary' in rel.to.at
          ? rel.to.at.boundary
          : rel.to.at.vertex;

    const fromSide: Side | undefined =
      'node' in rel.from.at
        ? rel.from.at.side
        : 'boundary' in rel.from.at
          ? invertSide(diagram.boundaries.find((b) => b.id === (rel.from.at as { boundary: BoundaryId }).boundary)?.side)
          : undefined;
    const toSide: Side | undefined =
      'node' in rel.to.at
        ? rel.to.at.side
        : 'boundary' in rel.to.at
          ? invertSide(diagram.boundaries.find((b) => b.id === (rel.to.at as { boundary: BoundaryId }).boundary)?.side)
          : undefined;

    const pair: EndpointPair = {
      relationId: rel.id,
      from: { id: rel.from.id, point: fromPoint, side: fromSide, ownerId: fromOwner },
      to: { id: rel.to.id, point: toPoint, side: toSide, ownerId: toOwner },
    };

    const manual = presentation.relations[rel.id]?.waypoints ?? [];
    const pts = routePairOrthogonal(pair, obstacles, manual, settings, idx);
    if (pts.length < 2) {
      out[rel.id] = err({ code: 'unroutable', subjects: [rel.id] });
    } else {
      out[rel.id] = ok(pts);
    }
  });

  return out;
}

function invertSide(side: Side | undefined): Side | undefined {
  if (!side) return undefined;
  switch (side) {
    case 'left':
      return 'right';
    case 'right':
      return 'left';
    case 'top':
      return 'bottom';
    case 'bottom':
      return 'top';
  }
}

export function polylineMidpoint(pts: Point[]): Point {
  if (pts.length === 0) return { x: 0, y: 0 };
  if (pts.length === 1) return pts[0]!;
  let total = 0;
  const lens: number[] = [];
  for (let i = 0; i < pts.length - 1; i += 1) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    lens.push(len);
    total += len;
  }
  if (total === 0) return pts[0]!;
  let target = total / 2;
  for (let i = 0; i < lens.length; i += 1) {
    const len = lens[i]!;
    if (target <= len || i === lens.length - 1) {
      const t = len === 0 ? 0 : target / len;
      const a = pts[i]!;
      const b = pts[i + 1]!;
      return {
        x: Math.round(a.x + (b.x - a.x) * t),
        y: Math.round(a.y + (b.y - a.y) * t),
      };
    }
    target -= len;
  }
  return pts[0]!;
}

export function closestPointOnPolyline(pts: Point[], target: Point): Point {
  if (pts.length === 0) return target;
  if (pts.length === 1) return pts[0]!;
  let best = pts[0]!;
  let bestDist = Infinity;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    const t =
      len2 === 0
        ? 0
        : Math.max(0, Math.min(1, ((target.x - a.x) * dx + (target.y - a.y) * dy) / len2));
    const proj = { x: Math.round(a.x + dx * t), y: Math.round(a.y + dy * t) };
    const d = Math.hypot(proj.x - target.x, proj.y - target.y);
    if (d < bestDist) {
      bestDist = d;
      best = proj;
    }
  }
  return best;
}

export function findBestLabelPosition(
  pts: Point[],
  labelWidth: number,
  labelHeight: number,
  occupied: Rect[],
): Point {
  const mid = polylineMidpoint(pts);
  const candidates: Point[] = [
    { x: mid.x, y: mid.y - labelHeight / 2 - 10 },
    { x: mid.x, y: mid.y + labelHeight / 2 + 12 },
    { x: mid.x + labelWidth / 2 + 12, y: mid.y },
    { x: mid.x - labelWidth / 2 - 12, y: mid.y },
    { x: mid.x, y: mid.y - labelHeight - 24 },
    { x: mid.x, y: mid.y + labelHeight + 24 },
  ];

  for (const c of candidates) {
    const rect: Rect = {
      x: c.x - labelWidth / 2,
      y: c.y - labelHeight / 2,
      width: labelWidth,
      height: labelHeight,
    };
    if (!occupied.some((o) => rectsOverlap(rect, o, 4))) {
      occupied.push(rect);
      return c;
    }
  }

  const fallback = candidates[0]!;
  occupied.push({
    x: fallback.x - labelWidth / 2,
    y: fallback.y - labelHeight / 2,
    width: labelWidth,
    height: labelHeight,
  });
  return fallback;
}

/**
 * Generates an authentic BPwin wavy S-curve "squiggle" SVG path
 * connecting an arrow's anchor point to its displaced label.
 */
export function computeSquigglePath(from: Point, to: Point): string {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy);
  if (len < 12) return '';
  const nx = -dy / len;
  const ny = dx / len;
  const amp = Math.min(10, Math.max(4, len * 0.12));
  const c1 = {
    x: Math.round(from.x + dx * 0.33 + nx * amp),
    y: Math.round(from.y + dy * 0.33 + ny * amp),
  };
  const c2 = {
    x: Math.round(from.x + dx * 0.67 - nx * amp),
    y: Math.round(from.y + dy * 0.67 - ny * amp),
  };
  return `M ${Math.round(from.x)} ${Math.round(from.y)} C ${c1.x} ${c1.y} ${c2.x} ${c2.y} ${Math.round(to.x)} ${Math.round(to.y)}`;
}

export interface CrossingHop {
  relationId: string;
  segmentIndex: number;
  x: number;
  y: number;
}

/**
 * Detects orthogonal horizontal/vertical intersections between distinct edges
 * and assigns bridge hops onto the horizontal segment so BPwin arrows clearly jump over each other.
 */
export function computeCrossingHops(routes: RoutePaths): Record<string, CrossingHop[]> {
  const hopsByRel: Record<string, CrossingHop[]> = {};
  const relEntries: { id: string; pts: Point[] }[] = [];

  for (const [id, res] of Object.entries(routes)) {
    if (res.ok && res.value.length >= 2) {
      relEntries.push({ id, pts: res.value });
    }
  }

  const addHop = (h: CrossingHop) => {
    const arr = hopsByRel[h.relationId] ?? [];
    if (!arr.some((x) => x.segmentIndex === h.segmentIndex && Math.abs(x.x - h.x) < 10 && Math.abs(x.y - h.y) < 10)) {
      arr.push(h);
      hopsByRel[h.relationId] = arr;
    }
  };

  for (let i = 0; i < relEntries.length; i += 1) {
    const a = relEntries[i]!;
    for (let j = i + 1; j < relEntries.length; j += 1) {
      const b = relEntries[j]!;
      for (let sa = 0; sa < a.pts.length - 1; sa += 1) {
        const a1 = a.pts[sa]!;
        const a2 = a.pts[sa + 1]!;
        const aHoriz = Math.abs(a1.y - a2.y) < 1 && Math.abs(a1.x - a2.x) > 16;
        const aVert = Math.abs(a1.x - a2.x) < 1 && Math.abs(a1.y - a2.y) > 16;
        if (!aHoriz && !aVert) continue;

        for (let sb = 0; sb < b.pts.length - 1; sb += 1) {
          const b1 = b.pts[sb]!;
          const b2 = b.pts[sb + 1]!;
          const bHoriz = Math.abs(b1.y - b2.y) < 1 && Math.abs(b1.x - b2.x) > 16;
          const bVert = Math.abs(b1.x - b2.x) < 1 && Math.abs(b1.y - b2.y) > 16;

          if (aHoriz && bVert) {
            const minX = Math.min(a1.x, a2.x) + 10;
            const maxX = Math.max(a1.x, a2.x) - 10;
            const minY = Math.min(b1.y, b2.y) + 10;
            const maxY = Math.max(b1.y, b2.y) - 10;
            if (b1.x > minX && b1.x < maxX && a1.y > minY && a1.y < maxY) {
              addHop({ relationId: a.id, segmentIndex: sa, x: Math.round(b1.x), y: Math.round(a1.y) });
            }
          } else if (aVert && bHoriz) {
            const minX = Math.min(b1.x, b2.x) + 10;
            const maxX = Math.max(b1.x, b2.x) - 10;
            const minY = Math.min(a1.y, a2.y) + 10;
            const maxY = Math.max(a1.y, a2.y) - 10;
            if (a1.x > minX && a1.x < maxX && b1.y > minY && b1.y < maxY) {
              addHop({ relationId: b.id, segmentIndex: sb, x: Math.round(a1.x), y: Math.round(b1.y) });
            }
          }
        }
      }
    }
  }

  return hopsByRel;
}

export function polylineToSvgPathWithHops(pts: Point[], hops: CrossingHop[] = []): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${Math.round(pts[0]!.x)} ${Math.round(pts[0]!.y)}`;

  const r = 5;
  const parts: string[] = [`M ${Math.round(pts[0]!.x)} ${Math.round(pts[0]!.y)}`];

  for (let i = 0; i < pts.length - 1; i += 1) {
    const p1 = pts[i]!;
    const p2 = pts[i + 1]!;
    const segHops = hops.filter((h) => h.segmentIndex === i);

    if (segHops.length > 0 && Math.abs(p1.y - p2.y) < 1) {
      const goingRight = p2.x > p1.x;
      const ordered = [...segHops].sort((a, b) => (goingRight ? a.x - b.x : b.x - a.x));
      for (const hop of ordered) {
        const startX = goingRight ? hop.x - r : hop.x + r;
        const endX = goingRight ? hop.x + r : hop.x - r;
        parts.push(`L ${startX} ${hop.y}`);
        parts.push(`A ${r} ${r} 0 0 ${goingRight ? 1 : 0} ${endX} ${hop.y}`);
      }
    }
    parts.push(`L ${Math.round(p2.x)} ${Math.round(p2.y)}`);
  }

  return parts.join(' ');
}
