import { KIT_FOOTER_HEIGHT, KIT_HEADER_HEIGHT } from './kit-frame';
import type { LayoutSettings } from '@/core/ports';
import {
  err,
  ok,
  type BoundaryId,
  type By,
  type Diagram,
  type End,
  type EndId,
  type GeometryError,
  type GeometryFault,
  type Job,
  type JobReply,
  type NodeId,
  type Point,
  type Rect,
  type RelationId,
  type RoutePaths,
  type Side,
  type VertexId,
} from '@/core/schema';

export interface Size {
  readonly width: number;
  readonly height: number;
}

export const DEFAULT_LAYOUT_SETTINGS: LayoutSettings = {
  gridStep: 12,
  nodePadding: 28,
  portSpacing: 20,
  obstacleMargin: 22,
  feedbackLaneGap: 34,
  strategyVersion: '2.0',
};

const CORNER_RESERVE = 14;

/**
 * Checks whether two axis-aligned rectangles overlap with positive area (plus optional padding).
 */
export function rectsOverlap(a: Rect, b: Rect, padding = 0): boolean {
  return (
    a.x < b.x + b.width + padding &&
    a.x + a.width + padding > b.x &&
    a.y < b.y + b.height + padding &&
    a.y + a.height + padding > b.y
  );
}

/**
 * Checks whether a single polyline contains only orthogonal segments and avoids node interiors.
 */
export function isPolylineOrthogonalAndClear(
  pts: readonly Point[],
  obstacles: readonly Rect[],
  allowedEndpointRects: readonly Rect[] = [],
): boolean {
  if (pts.length < 2) return false;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    const ortho = Math.abs(a.x - b.x) < 0.05 || Math.abs(a.y - b.y) < 0.05;
    if (!ortho) return false;
  }

  for (let i = 0; i < pts.length - 1; i += 1) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    // First and last exit/entry stubs are allowed to leave/touch their endpoint box
    const isEndStub = i === 0 || i === pts.length - 2;
    for (const obs of obstacles) {
      if (isEndStub && allowedEndpointRects.some((r) => rectsMatch(r, obs))) {
        continue;
      }
      if (segmentIntersectsRect(a, b, obs, 1)) {
        return false;
      }
    }
  }
  return true;
}

function rectsMatch(a: Rect, b: Rect): boolean {
  return (
    Math.abs(a.x - b.x) < 0.1 &&
    Math.abs(a.y - b.y) < 0.1 &&
    Math.abs(a.width - b.width) < 0.1 &&
    Math.abs(a.height - b.height) < 0.1
  );
}

/**
 * Computes minimum node dimensions needed so parallel ports fit with corner reserve and spacing.
 */
export function computeMinSizeForPorts(
  diagram: Diagram,
  nodeId: NodeId,
  baseSize: Size,
  portSpacing = DEFAULT_LAYOUT_SETTINGS.portSpacing,
): Size {
  const counts: Record<Side, number> = { left: 0, right: 0, top: 0, bottom: 0 };
  for (const rel of diagram.relations) {
    if ('node' in rel.from.at && rel.from.at.node === nodeId) {
      counts[rel.from.at.side] += 1;
    }
    if ('node' in rel.to.at && rel.to.at.node === nodeId) {
      counts[rel.to.at.side] += 1;
    }
  }

  const maxH = Math.max(counts.top, counts.bottom);
  const maxV = Math.max(counts.left, counts.right);
  const minW = maxH > 1 ? CORNER_RESERVE * 2 + (maxH - 1) * portSpacing : 0;
  const minH = maxV > 1 ? CORNER_RESERVE * 2 + (maxV - 1) * portSpacing : 0;

  return {
    width: Math.max(baseSize.width, Math.ceil(minW)),
    height: Math.max(baseSize.height, Math.ceil(minH)),
  };
}

/**
 * Computes ordered attachment coordinates along each node side with corner reserve separation.
 */
interface SideEndPlacement {
  readonly nodeId: NodeId;
  readonly side: Side;
  readonly fraction: number;
}

function computeNodeSideFractions(
  diagram: Diagram,
  nodeBounds: By<NodeId, Rect>,
  endOffsets?: By<EndId, number>,
): Map<EndId, SideEndPlacement> {
  const placements = new Map<EndId, SideEndPlacement>();
  const endsByNodeSide = new Map<string, End[]>();

  for (const rel of diagram.relations) {
    for (const end of [rel.from, rel.to]) {
      if (!('node' in end.at)) continue;
      const key = `${end.at.node}::${end.at.side}`;
      const list = endsByNodeSide.get(key) ?? [];
      list.push(end);
      endsByNodeSide.set(key, list);
    }
  }

  for (const [key, ends] of endsByNodeSide.entries()) {
    const sepIdx = key.indexOf('::');
    const nodeId = key.slice(0, sepIdx) as NodeId;
    const side = key.slice(sepIdx + 2) as Side;
    const rect = nodeBounds[nodeId];
    const sideLen = rect ? (side === 'left' || side === 'right' ? rect.height : rect.width) : 100;
    const usableReserve = Math.min(CORNER_RESERVE, Math.max(4, sideLen * 0.14));
    const minFraction = Math.min(0.45, usableReserve / Math.max(1, sideLen));

    const sorted = [...ends].sort((a, b) =>
      a.order !== b.order ? a.order - b.order : a.id.localeCompare(b.id),
    );
    const total = sorted.length;
    sorted.forEach((end, index) => {
      const override = endOffsets?.[end.id];
      const raw = (index + 1) / (total + 1);
      const baseFraction = minFraction + raw * (1 - 2 * minFraction);
      const fraction =
        typeof override === 'number' && Number.isFinite(override)
          ? Math.min(1 - minFraction, Math.max(minFraction, override))
          : baseFraction;
      placements.set(end.id, { nodeId, side, fraction });
    });
  }

  return placements;
}

/**
 * Allocates ordered endpoint positions along node sides with safe corner reserves,
 * and maps boundary/vertex anchors directly.
 */
export function allocateDiagramEndPoints(
  diagram: Diagram,
  nodeBounds: By<NodeId, Rect>,
  anchors: By<BoundaryId | VertexId, Point>,
  endOffsets?: By<EndId, number>,
): Map<EndId, Point> {
  const points = new Map<EndId, Point>();

  for (const rel of diagram.relations) {
    for (const end of [rel.from, rel.to]) {
      if ('boundary' in end.at) {
        const anchor = anchors[end.at.boundary];
        if (anchor) points.set(end.id, anchor);
      } else if ('vertex' in end.at) {
        const anchor = anchors[end.at.vertex];
        if (anchor) points.set(end.id, anchor);
      }
    }
  }

  const sideFractions = computeNodeSideFractions(diagram, nodeBounds, endOffsets);
  for (const [endId, placement] of sideFractions.entries()) {
    const rect = nodeBounds[placement.nodeId];
    if (!rect) continue;
    points.set(endId, pointOnSide(rect, placement.side, placement.fraction));
  }

  return points;
}

/**
 * Computes normalized (0..1) handle positions per node and side so React Flow handles align with router ports.
 */
export function computeSideHandleFractions(
  diagram: Diagram,
  nodeBounds: By<NodeId, Rect>,
  endOffsets?: By<EndId, number>,
): Map<EndId, number> {
  const fractions = new Map<EndId, number>();
  const sideFractions = computeNodeSideFractions(diagram, nodeBounds, endOffsets);
  for (const [endId, placement] of sideFractions.entries()) {
    fractions.set(endId, placement.fraction);
  }
  return fractions;
}

function pointOnSide(rect: Rect, side: Side, fraction: number): Point {
  switch (side) {
    case 'left':
      return { x: rect.x, y: rect.y + rect.height * fraction };
    case 'right':
      return { x: rect.x + rect.width, y: rect.y + rect.height * fraction };
    case 'top':
      return { x: rect.x + rect.width * fraction, y: rect.y };
    case 'bottom':
      return { x: rect.x + rect.width * fraction, y: rect.y + rect.height };
  }
}

function sideNormalOffset(point: Point, side: Side | null, step: number): Point {
  switch (side) {
    case 'left':
      return { x: point.x - step, y: point.y };
    case 'right':
      return { x: point.x + step, y: point.y };
    case 'top':
      return { x: point.x, y: point.y - step };
    case 'bottom':
      return { x: point.x, y: point.y + step };
    case null:
      return point;
  }
}

function segmentIntersectsRect(a: Point, b: Point, rect: Rect, inset = 2): boolean {
  const minX = Math.min(a.x, b.x);
  const maxX = Math.max(a.x, b.x);
  const minY = Math.min(a.y, b.y);
  const maxY = Math.max(a.y, b.y);

  const rx1 = rect.x + inset;
  const ry1 = rect.y + inset;
  const rx2 = rect.x + rect.width - inset;
  const ry2 = rect.y + rect.height - inset;

  return maxX > rx1 && minX < rx2 && maxY > ry1 && minY < ry2;
}

function polylineAvoidsObstacles(pts: readonly Point[], obstacles: readonly Rect[]): boolean {
  for (let i = 0; i < pts.length - 1; i += 1) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    for (const obs of obstacles) {
      if (segmentIntersectsRect(a, b, obs)) {
        return false;
      }
    }
  }
  return true;
}

export function simplifyOrthogonal(points: readonly Point[]): Point[] {
  const out: Point[] = [];
  for (const pt of points) {
    const rounded = { x: Math.round(pt.x), y: Math.round(pt.y) };
    const prev = out[out.length - 1];
    if (prev && Math.abs(prev.x - rounded.x) < 0.5 && Math.abs(prev.y - rounded.y) < 0.5) {
      continue;
    }
    out.push(rounded);
    while (out.length >= 3) {
      const a = out[out.length - 3]!;
      const b = out[out.length - 2]!;
      const c = out[out.length - 1]!;
      const collinearX = Math.abs(a.x - b.x) < 0.5 && Math.abs(b.x - c.x) < 0.5;
      const collinearY = Math.abs(a.y - b.y) < 0.5 && Math.abs(b.y - c.y) < 0.5;
      if (collinearX || collinearY) {
        out.splice(out.length - 2, 1);
      } else {
        break;
      }
    }
  }
  return out;
}

function dedupeSortedCoords(values: number[]): number[] {
  const sorted = [...values].map((v) => Math.round(v)).sort((a, b) => a - b);
  const out: number[] = [];
  for (const v of sorted) {
    if (out.length === 0 || Math.abs(v - out[out.length - 1]!) >= 2) {
      out.push(v);
    }
  }
  return out;
}

function findNearestCoordIndex(sorted: readonly number[], value: number): number {
  let bestIdx = 0;
  let bestDist = Infinity;
  const rounded = Math.round(value);
  for (let i = 0; i < sorted.length; i += 1) {
    const d = Math.abs(sorted[i]! - rounded);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  return bestIdx;
}

interface SegmentInterval {
  readonly isHorizontal: boolean;
  readonly fixed: number;
  readonly min: number;
  readonly max: number;
}

function intervalPenalty(
  a: Point,
  b: Point,
  usedSegments: readonly SegmentInterval[],
): number {
  const isHorizontal = Math.abs(a.y - b.y) < 0.5;
  const fixed = isHorizontal ? a.y : a.x;
  const min = isHorizontal ? Math.min(a.x, b.x) : Math.min(a.y, b.y);
  const max = isHorizontal ? Math.max(a.x, b.x) : Math.max(a.y, b.y);

  let overlapCost = 0;
  for (const seg of usedSegments) {
    if (seg.isHorizontal !== isHorizontal) continue;
    if (Math.abs(seg.fixed - fixed) < 6) {
      const ov = Math.min(max, seg.max) - Math.max(min, seg.min);
      if (ov > 2) {
        overlapCost += 80;
      }
    }
  }
  return overlapCost;
}

function findOrthogonalVisibilityPath(
  pStart: Point,
  pEnd: Point,
  obstacles: readonly Rect[],
  margin: number,
  laneOffset: number,
  feedbackGap: number,
  usedSegments: readonly SegmentInterval[],
): Point[] | null {
  let minX = Math.min(pStart.x, pEnd.x) - feedbackGap;
  let maxX = Math.max(pStart.x, pEnd.x) + feedbackGap;
  let minY = Math.min(pStart.y, pEnd.y) - feedbackGap;
  let maxY = Math.max(pStart.y, pEnd.y) + feedbackGap;

  const rawXs: number[] = [pStart.x, pEnd.x, Math.round((pStart.x + pEnd.x) / 2)];
  const rawYs: number[] = [pStart.y, pEnd.y, Math.round((pStart.y + pEnd.y) / 2)];

  for (const r of obstacles) {
    const lx = r.x - margin - laneOffset;
    const rx = r.x + r.width + margin + laneOffset;
    const ty = r.y - margin - laneOffset;
    const by = r.y + r.height + margin + laneOffset;
    rawXs.push(lx, rx);
    rawYs.push(ty, by);
    if (lx < minX) minX = lx;
    if (rx > maxX) maxX = rx;
    if (ty < minY) minY = ty;
    if (by > maxY) maxY = by;
  }

  rawXs.push(minX - 18 - laneOffset, maxX + 18 + laneOffset);
  rawYs.push(minY - 18 - laneOffset, maxY + 18 + laneOffset);

  const xs = dedupeSortedCoords(rawXs);
  const ys = dedupeSortedCoords(rawYs);

  const startIx = findNearestCoordIndex(xs, pStart.x);
  const startIy = findNearestCoordIndex(ys, pStart.y);
  const goalIx = findNearestCoordIndex(xs, pEnd.x);
  const goalIy = findNearestCoordIndex(ys, pEnd.y);

  const W = xs.length;
  const H = ys.length;
  // Dir: 0 = H, 1 = V
  const totalStates = W * H * 2;
  const dist = new Float64Array(totalStates).fill(Infinity);
  const prevState = new Int32Array(totalStates).fill(-1);
  const closed = new Uint8Array(totalStates);

  const stateId = (ix: number, iy: number, dir: number) => (iy * W + ix) * 2 + dir;

  interface QueueEntry {
    readonly state: number;
    readonly ix: number;
    readonly iy: number;
    readonly dir: number;
    readonly g: number;
    readonly f: number;
  }

  const startPt = { x: xs[startIx]!, y: ys[startIy]! };
  const goalPt = { x: xs[goalIx]!, y: ys[goalIy]! };
  const h = (ix: number, iy: number) =>
    Math.abs(xs[ix]! - goalPt.x) + Math.abs(ys[iy]! - goalPt.y);

  const open: QueueEntry[] = [];
  for (const dir of [0, 1]) {
    const s = stateId(startIx, startIy, dir);
    dist[s] = 0;
    open.push({ state: s, ix: startIx, iy: startIy, dir, g: 0, f: h(startIx, startIy) });
  }

  const dirs: ReadonlyArray<[number, number, number]> = [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 1],
    [0, -1, 1],
  ];

  let reachedState = -1;

  while (open.length > 0) {
    let bestPos = 0;
    for (let i = 1; i < open.length; i += 1) {
      if (open[i]!.f < open[bestPos]!.f) bestPos = i;
    }
    const cur = open.splice(bestPos, 1)[0]!;
    if (closed[cur.state]) continue;
    closed[cur.state] = 1;

    if (cur.ix === goalIx && cur.iy === goalIy) {
      reachedState = cur.state;
      break;
    }

    const curPt: Point = { x: xs[cur.ix]!, y: ys[cur.iy]! };

    for (const [dx, dy, nextDir] of dirs) {
      const nx = cur.ix + dx;
      const ny = cur.iy + dy;
      if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
      const nextPt: Point = { x: xs[nx]!, y: ys[ny]! };

      if (!polylineAvoidsObstacles([curPt, nextPt], obstacles)) continue;

      const stepLen = Math.abs(nextPt.x - curPt.x) + Math.abs(nextPt.y - curPt.y);
      const bendCost = nextDir !== cur.dir ? 55 : 0;
      const shareCost = intervalPenalty(curPt, nextPt, usedSegments);
      const nextG = cur.g + stepLen + bendCost + shareCost;
      const nextState = stateId(nx, ny, nextDir);

      if (nextG < dist[nextState]!) {
        dist[nextState] = nextG;
        prevState[nextState] = cur.state;
        open.push({
          state: nextState,
          ix: nx,
          iy: ny,
          dir: nextDir,
          g: nextG,
          f: nextG + h(nx, ny),
        });
      }
    }
  }

  if (reachedState === -1) return null;

  const gridPoints: Point[] = [];
  let cursor = reachedState;
  while (cursor !== -1) {
    const dirRem = cursor % 2;
    const cellIdx = (cursor - dirRem) / 2;
    const ix = cellIdx % W;
    const iy = (cellIdx - ix) / W;
    gridPoints.push({ x: xs[ix]!, y: ys[iy]! });
    cursor = prevState[cursor]!;
  }
  gridPoints.reverse();

  // Snap endpoints accurately if rounded grid coordinates drifted by <= 1px
  if (gridPoints.length > 0 && (Math.abs(startPt.x - pStart.x) > 0 || Math.abs(startPt.y - pStart.y) > 0)) {
    const first = gridPoints[0]!;
    gridPoints.unshift({ x: pStart.x, y: pStart.y });
    if (Math.abs(first.x - pStart.x) > 0.5 && Math.abs(first.y - pStart.y) > 0.5) {
      gridPoints.splice(1, 0, { x: pStart.x, y: first.y });
    }
  }
  if (gridPoints.length > 0) {
    const last = gridPoints[gridPoints.length - 1]!;
    if (Math.abs(last.x - pEnd.x) > 0.5 && Math.abs(last.y - pEnd.y) > 0.5) {
      gridPoints.push({ x: last.x, y: pEnd.y });
    }
    gridPoints.push({ x: pEnd.x, y: pEnd.y });
  }

  return simplifyOrthogonal(gridPoints);
}

/**
 * Computes deterministic orthogonal visibility polylines for all relations without mutating node bounds.
 */
export function routeDiagramOrthogonal(
  job: Job,
  diagram: Diagram,
  nodeBounds: By<NodeId, Rect>,
  anchors: By<BoundaryId | VertexId, Point>,
  manualWaypoints: By<RelationId, readonly Point[]>,
  clearance = DEFAULT_LAYOUT_SETTINGS.obstacleMargin,
  pageBounds?: Rect,
  showFrame?: boolean,
  endOffsets?: By<EndId, number>,
): JobReply<RoutePaths, GeometryError> {
  const endPoints = allocateDiagramEndPoints(diagram, nodeBounds, anchors, endOffsets);
  const obstacles = diagram.nodes
    .map((node) => nodeBounds[node.id])
    .filter((r): r is Rect => Boolean(r));
  const routes: RoutePaths = {};
  const usedSegments: SegmentInterval[] = [];

  const hasKitFrame = Boolean(pageBounds && showFrame !== false);
  const frameWorkTop = pageBounds ? pageBounds.y + KIT_HEADER_HEIGHT + 8 : -Infinity;
  const frameWorkBottom = pageBounds
    ? pageBounds.y + pageBounds.height - KIT_FOOTER_HEIGHT - 12
    : Infinity;

  let maxBottom = 540;
  let minTop = 100;
  for (const r of obstacles) {
    if (r.y + r.height + clearance > maxBottom) maxBottom = r.y + r.height + clearance;
    if (r.y - clearance < minTop) minTop = r.y - clearance;
  }

  diagram.relations.forEach((rel, relIndex) => {
    const fromPt = endPoints.get(rel.from.id);
    const toPt = endPoints.get(rel.to.id);
    if (!fromPt || !toPt) {
      routes[rel.id] = err<GeometryFault>({ code: 'unroutable', subjects: [rel.id] });
      return;
    }

    const fromSide = 'node' in rel.from.at ? rel.from.at.side : null;
    const toSide = 'node' in rel.to.at ? rel.to.at.side : null;
    const fromRect = 'node' in rel.from.at ? nodeBounds[rel.from.at.node] : undefined;
    const toRect = 'node' in rel.to.at ? nodeBounds[rel.to.at.node] : undefined;
    const allowedStubRects = [fromRect, toRect].filter((r): r is Rect => Boolean(r));

    const stubLen = Math.max(18, clearance);
    const pStart = sideNormalOffset(fromPt, fromSide, stubLen);
    const pEnd = sideNormalOffset(toPt, toSide, stubLen);

    // 1. Honor valid manual orthogonal waypoints if supplied
    const manual = manualWaypoints[rel.id];
    if (manual && manual.length > 0) {
      const candidateManual = buildOrthogonalThroughWaypoints(fromPt, pStart, manual, pEnd, toPt);
      if (isPolylineOrthogonalAndClear(candidateManual, obstacles, allowedStubRects)) {
        routes[rel.id] = ok(candidateManual);
        recordUsedSegments(candidateManual, usedSegments);
        return;
      }
    }

    // 2. Fast L / Z orthogonal candidates when completely unobstructed
    const midX = Math.round((pStart.x + pEnd.x) / 2);
    const midY = Math.round((pStart.y + pEnd.y) / 2);
    const laneOffset = (relIndex % 5) * 8;
    const fastCandidates: Point[][] = [
      [fromPt, pStart, { x: pEnd.x, y: pStart.y }, pEnd, toPt],
      [fromPt, pStart, { x: pStart.x, y: pEnd.y }, pEnd, toPt],
      [fromPt, pStart, { x: midX, y: pStart.y }, { x: midX, y: pEnd.y }, pEnd, toPt],
      [fromPt, pStart, { x: pStart.x, y: midY }, { x: pEnd.x, y: midY }, pEnd, toPt],
    ];

    for (const cand of fastCandidates) {
      const inner = cand.slice(1, cand.length - 1);
      if (polylineAvoidsObstacles(inner, obstacles)) {
        const simplified = simplifyOrthogonal(cand);
        if (isPolylineOrthogonalAndClear(simplified, obstacles, allowedStubRects)) {
          routes[rel.id] = ok(simplified);
          recordUsedSegments(simplified, usedSegments);
          return;
        }
      }
    }

    // 3. Full orthogonal visibility-grid A* pathfinding around obstacles with feedback lanes
    const astarInner = findOrthogonalVisibilityPath(
      pStart,
      pEnd,
      obstacles,
      14,
      laneOffset,
      DEFAULT_LAYOUT_SETTINGS.feedbackLaneGap,
      usedSegments,
    );

    if (astarInner) {
      const full = simplifyOrthogonal([fromPt, ...astarInner, toPt]);
      if (isPolylineOrthogonalAndClear(full, obstacles, allowedStubRects)) {
        routes[rel.id] = ok(full);
        recordUsedSegments(full, usedSegments);
        return;
      }
    }

    // 4. Exterior lane deterministic guarantee (under or above diagram corridor, clamped inside KIT frame)
    const laneStep = (relIndex % 3) * 6;
    const bottomLaneY = hasKitFrame
      ? Math.min(frameWorkBottom - laneStep, maxBottom + laneOffset)
      : maxBottom + laneOffset;
    const topLaneY = hasKitFrame
      ? Math.max(frameWorkTop + laneStep, minTop - 16 - laneOffset)
      : minTop - 16 - laneOffset;

    const exteriorBottom = simplifyOrthogonal([
      fromPt,
      pStart,
      { x: pStart.x, y: bottomLaneY },
      { x: pEnd.x, y: bottomLaneY },
      pEnd,
      toPt,
    ]);
    if (isPolylineOrthogonalAndClear(exteriorBottom, obstacles, allowedStubRects)) {
      routes[rel.id] = ok(exteriorBottom);
      recordUsedSegments(exteriorBottom, usedSegments);
      return;
    }

    const exteriorTop = simplifyOrthogonal([
      fromPt,
      pStart,
      { x: pStart.x, y: topLaneY },
      { x: pEnd.x, y: topLaneY },
      pEnd,
      toPt,
    ]);
    if (isPolylineOrthogonalAndClear(exteriorTop, obstacles, allowedStubRects)) {
      routes[rel.id] = ok(exteriorTop);
      recordUsedSegments(exteriorTop, usedSegments);
      return;
    }

    routes[rel.id] = err<GeometryFault>({ code: 'unroutable', subjects: [rel.id] });
  });

  return { job, result: ok(routes) };
}

function buildOrthogonalThroughWaypoints(
  fromPt: Point,
  pStart: Point,
  waypoints: readonly Point[],
  pEnd: Point,
  toPt: Point,
): Point[] {
  const out: Point[] = [fromPt, pStart];
  const chain = [...waypoints, pEnd];
  for (const target of chain) {
    const prev = out[out.length - 1]!;
    if (Math.abs(prev.x - target.x) >= 0.5 && Math.abs(prev.y - target.y) >= 0.5) {
      out.push({ x: target.x, y: prev.y });
    }
    out.push(target);
  }
  out.push(toPt);
  return simplifyOrthogonal(out);
}

function recordUsedSegments(pts: readonly Point[], out: SegmentInterval[]): void {
  for (let i = 1; i < pts.length - 2; i += 1) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    const isHorizontal = Math.abs(a.y - b.y) < 0.5;
    out.push({
      isHorizontal,
      fixed: isHorizontal ? a.y : a.x,
      min: isHorizontal ? Math.min(a.x, b.x) : Math.min(a.y, b.y),
      max: isHorizontal ? Math.max(a.x, b.x) : Math.max(a.y, b.y),
    });
  }
}

/**
 * Picks a clear segment midpoint for edge labels, avoiding obstacle intersections and previously placed labels.
 */
export function findBestLabelPosition(
  pts: readonly Point[],
  obstacles: readonly Rect[],
  placedLabelBoxes: readonly Rect[] = [],
): { readonly anchor: Point; readonly segPoint: Point; readonly bounds: Rect } {
  if (pts.length < 2) {
    const p = pts[0] ?? { x: 0, y: 0 };
    return {
      anchor: p,
      segPoint: p,
      bounds: { x: p.x - 48, y: p.y - 12, width: 96, height: 18 },
    };
  }

  let bestScore = -Infinity;
  let bestAnchor: Point = { x: Math.round(pts[0]!.x), y: Math.round(pts[0]!.y) };
  let bestSegPoint: Point = bestAnchor;
  let bestBox: Rect = { x: bestAnchor.x - 48, y: bestAnchor.y - 12, width: 96, height: 18 };

  const shifts = [0, -18, 18, -32, 32] as const;

  for (let i = 0; i < pts.length - 1; i += 1) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const isHoriz = Math.abs(a.y - b.y) < 0.5;
    const mid = { x: Math.round((a.x + b.x) / 2), y: Math.round((a.y + b.y) / 2) };
    const baseAnchor = isHoriz
      ? { x: mid.x, y: mid.y - 12 }
      : { x: mid.x + 12, y: mid.y - 4 };

    for (const shift of shifts) {
      const candidateAnchor = isHoriz
        ? { x: baseAnchor.x, y: baseAnchor.y + shift }
        : { x: baseAnchor.x + shift, y: baseAnchor.y };
      const approxLabelBox: Rect = {
        x: candidateAnchor.x - 48,
        y: candidateAnchor.y - 12,
        width: 96,
        height: 18,
      };
      const obstacleHits = obstacles.filter((obs) => rectsOverlap(approxLabelBox, obs, 6)).length;
      const labelHits = placedLabelBoxes.filter((box) =>
        rectsOverlap(approxLabelBox, box, 4),
      ).length;
      const score =
        len +
        (isHoriz ? 44 : 0) -
        obstacleHits * 240 -
        labelHits * 200 -
        Math.abs(shift) * 0.5;

      if (score > bestScore) {
        bestScore = score;
        bestAnchor = candidateAnchor;
        bestSegPoint = mid;
        bestBox = approxLabelBox;
      }
    }
  }

  return {
    segPoint: bestSegPoint,
    anchor: bestAnchor,
    bounds: bestBox,
  };
}
