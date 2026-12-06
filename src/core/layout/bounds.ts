import { KIT_FOOTER_HEIGHT, KIT_HEADER_HEIGHT } from './kit-frame';
import { hasAnchoredRouteBatch, type RouteAnchor, type RouteObstacle, type RoutePaths, type RoutingReply, type RoutingRequest } from '@/core/ports/geometry';
import type { DiagramJob } from '@/core/ports/jobs';
import {
  err,
  ok,
  type BoundaryId,
  type By,
  type Diagram,
  type End,
  type EndId,
  type NodeId,
  type Point,
  type ProjectDocument,
  type Rect,
  type Side,
  type VertexId,
} from '@/core/schema';

export interface Size {
  readonly width: number;
  readonly height: number;
}

export const DEFAULT_ROUTING_SETTINGS = { clearance: 12, bendPenalty: 55, feedbackLaneGap: 34 };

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
  portSpacing = 20,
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

  for (const ends of endsByNodeSide.values()) {
    const at = ends[0]?.at;
    if (!at || !('node' in at)) continue;
    const { node: nodeId, side } = at;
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

function segmentIntersectsRect(a: Point, b: Point, rect: Rect, inset = 0): boolean {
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
    const rounded = pt;
    const prev = out[out.length - 1];
    if (prev && prev.x === rounded.x && prev.y === rounded.y) {
      continue;
    }
    out.push(rounded);
    while (out.length >= 3) {
      const a = out[out.length - 3]!;
      const b = out[out.length - 2]!;
      const c = out[out.length - 1]!;
      const collinearX = a.x === b.x && b.x === c.x && (b.y - a.y) * (c.y - b.y) >= 0;
      const collinearY = a.y === b.y && b.y === c.y && (b.x - a.x) * (c.x - b.x) >= 0;
      if (collinearX || collinearY) {
        out.splice(out.length - 2, 1);
      } else {
        break;
      }
    }
  }
  return out;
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
  bendPenalty: number,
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

  const xs = [...new Set(rawXs)].sort((a, b) => a - b);
  const ys = [...new Set(rawYs)].sort((a, b) => a - b);
  const startIx = xs.indexOf(pStart.x);
  const startIy = ys.indexOf(pStart.y);
  const goalIx = xs.indexOf(pEnd.x);
  const goalIy = ys.indexOf(pEnd.y);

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
      const bendCost = nextDir !== cur.dir ? bendPenalty : 0;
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

  return simplifyOrthogonal(gridPoints);
}

const inward: Record<Side, Side> = { left: 'right', right: 'left', top: 'bottom', bottom: 'top' };

export function diagramRoutingRequest(job: DiagramJob<'route'>, doc: ProjectDocument, diagram: Diagram): RoutingRequest {
  const fixedBounds = Object.fromEntries(diagram.nodes.flatMap(({ id }) => {
    const bounds = doc.presentation.nodes[id]?.bounds;
    return bounds ? [[id, bounds]] : [];
  })) as RoutingRequest['fixedBounds'];
  const points = allocateDiagramEndPoints(diagram, fixedBounds, doc.presentation.anchors, doc.presentation.endOffsets);
  const boundarySides = new Map(diagram.boundaries.map(boundary => [boundary.id, boundary.side]));
  const ends = diagram.relations.flatMap(relation => [relation.from, relation.to]);
  for (const [id, side] of boundarySides) {
    const point = doc.presentation.anchors[id];
    if (!point) continue;
    const group = ends.filter(({ at }) => 'boundary' in at && at.boundary === id)
      .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
    group.forEach((end, index) => {
      const offset = (index - (group.length - 1) / 2) * 12;
      points.set(end.id, side === 'left' || side === 'right'
        ? { x: point.x, y: point.y + offset } : { x: point.x + offset, y: point.y });
    });
  }
  const orderedAnchors: RouteAnchor[] = ends.flatMap(end => {
    const point = points.get(end.id);
    const outward = 'node' in end.at ? end.at.side
      : 'boundary' in end.at ? inward[boundarySides.get(end.at.boundary) ?? 'left'] : 'right';
    return point ? [{ id: end.id, at: end.at, order: end.order, point, outward }] : [];
  });
  const page = doc.presentation.pages[diagram.id];
  const obstacles: RouteObstacle[] = [];
  if (page && page.showFrame !== false) {
    const { x, y, width, height } = page.bounds;
    const header = Math.min(KIT_HEADER_HEIGHT, height / 4);
    const footer = Math.min(KIT_FOOTER_HEIGHT, height / 4);
    const terminalEnds = (side: Side) => ends.flatMap(({ id, at }) =>
      'boundary' in at && boundarySides.get(at.boundary) === side ? [id] : []);
    obstacles.push(
      { kind: 'frame', subject: diagram.id, bounds: { x, y, width, height: header }, terminalEnds: terminalEnds('top') },
      { kind: 'frame', subject: diagram.id, bounds: { x, y: y + height - footer, width, height: footer }, terminalEnds: terminalEnds('bottom') },
    );
  }
  return {
    job, fixedBounds, orderedAnchors, obstacles,
    endpointPairs: diagram.relations.map(relation => {
      const from = points.get(relation.from.id);
      const to = points.get(relation.to.id);
      const feedback = 'node' in relation.from.at && 'node' in relation.to.at
        && (relation.from.at.node === relation.to.at.node || Boolean(from && to && from.x >= to.x));
      return { relationId: relation.id, from: relation.from.id, to: relation.to.id, feedback };
    }),
    waypoints: Object.fromEntries(diagram.relations.map(relation =>
      [relation.id, doc.presentation.relations[relation.id]?.waypoints ?? []])),
    settings: DEFAULT_ROUTING_SETTINGS,
    seed: 42,
  };
}

function inflate(rect: Rect, margin: number): Rect {
  return { x: rect.x - margin, y: rect.y - margin, width: rect.width + 2 * margin, height: rect.height + 2 * margin };
}

function terminalStub(anchor: RouteAnchor, request: RoutingRequest): Point | null {
  const { point, at, outward } = anchor;
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
  const { clearance } = request.settings;
  const own = 'node' in at ? request.fixedBounds[at.node] : undefined;
  if ('node' in at && (!own || outward !== at.side)) return null;
  if (own && ((outward === 'left' && point.x !== own.x) || (outward === 'right' && point.x !== own.x + own.width)
    || (outward === 'top' && point.y !== own.y) || (outward === 'bottom' && point.y !== own.y + own.height)
    || point.x < own.x || point.x > own.x + own.width || point.y < own.y || point.y > own.y + own.height)) return null;
  let length = 'vertex' in at ? 0 : clearance;
  const forbidden = Object.entries(request.fixedBounds).flatMap(([id, rect]) =>
    rect && !('node' in at && at.node === id) ? [inflate(rect, clearance)] : []);
  for (const reservation of request.obstacles) {
    const rect = inflate(reservation.bounds, clearance);
    if (!reservation.terminalEnds.includes(anchor.id) || point.x < rect.x || point.x > rect.x + rect.width
      || point.y < rect.y || point.y > rect.y + rect.height) {
      forbidden.push(rect);
      continue;
    }
    const exit = { left: point.x - rect.x, right: rect.x + rect.width - point.x,
      top: point.y - rect.y, bottom: rect.y + rect.height - point.y };
    length = Math.max(length, exit[outward]);
  }
  const stub = sideNormalOffset(point, outward, length);
  return polylineAvoidsObstacles([point, stub], forbidden) ? stub : null;
}

export function routeDiagramOrthogonal(request: RoutingRequest): RoutingReply {
  const { job, endpointPairs, orderedAnchors, settings, seed } = request;
  const anchors = new Map(orderedAnchors.map(anchor => [anchor.id, anchor]));
  const failure = () => ({ job, result: err({ code: 'unroutable', subjects: [job.diagramId] }) } satisfies RoutingReply);
  if (anchors.size !== orderedAnchors.length || new Set(endpointPairs.map(pair => pair.relationId)).size !== endpointPairs.length
    || ![settings.clearance, settings.bendPenalty].every(value => Number.isFinite(value) && value >= 0)
    || !Number.isFinite(settings.feedbackLaneGap) || settings.feedbackLaneGap <= 0
    || !Number.isSafeInteger(seed) || seed < 0) return failure();
  const nodes = Object.values(request.fixedBounds).filter((rect): rect is Rect => rect !== undefined)
    .map(rect => inflate(rect, settings.clearance));
  const obstacles = [...nodes, ...request.obstacles.map(obstacle => inflate(obstacle.bounds, settings.clearance))];
  const routes = Object.create(null) as RoutePaths;
  const usedSegments: SegmentInterval[] = [];
  const sorted = [...endpointPairs].sort((a, b) => a.relationId.localeCompare(b.relationId));

  for (const [index, { relationId, from, to, feedback }] of sorted.entries()) {
    routes[relationId] = err({ code: 'unroutable', subjects: [relationId] });
    const start = anchors.get(from);
    const end = anchors.get(to);
    if (!start || !end || from === to) continue;
    const a = terminalStub(start, request);
    const b = terminalStub(end, request);
    if (!a || !b) continue;
    const laneOffset = ((index + seed % 5) % 5) * 8;
    const manual = Object.hasOwn(request.waypoints, relationId) ? request.waypoints[relationId] ?? [] : [];
    if (manual.some(point => !Number.isFinite(point.x) || !Number.isFinite(point.y))) continue;
    const gap = settings.feedbackLaneGap + laneOffset;
    const approach = manual.at(-1) ?? a;
    const below = (rects: readonly Rect[]) => Math.max(a.y, b.y, ...rects.map(rect => rect.y + rect.height)) + gap;
    const above = (rects: readonly Rect[]) => Math.min(a.y, b.y, ...rects.map(rect => rect.y)) - gap;
    const exterior = feedback ? [below(nodes), above(nodes), below(obstacles), above(obstacles)]
      .map(y => [{ x: approach.x, y }, { x: b.x, y }])
      .find(lane => polylineAvoidsObstacles(lane, obstacles)) : undefined;
    const stops = [a, ...manual, ...(exterior ?? []), b];
    const inner: Point[] = [a];
    let complete = true;
    for (let i = 1; i < stops.length; i += 1) {
      const p = stops[i - 1]!;
      const q = stops[i]!;
      const candidates = [[p, { x: q.x, y: p.y }, q], [p, { x: p.x, y: q.y }, q]];
      const path = candidates.find(candidate => polylineAvoidsObstacles(candidate, obstacles))
        ?? findOrthogonalVisibilityPath(p, q, obstacles, 0, laneOffset, settings.feedbackLaneGap, usedSegments, settings.bendPenalty);
      if (!path || !polylineAvoidsObstacles(path, obstacles)) {
        complete = false;
        break;
      }
      inner.push(...path.slice(1));
    }
    if (!complete) continue;
    const path = manual.length ? [start.point, ...inner, end.point].filter((pt, i, all) =>
      !i || pt.x !== all[i - 1]!.x || pt.y !== all[i - 1]!.y) : simplifyOrthogonal([start.point, ...inner, end.point]);
    if (path.length < 2) continue;
    routes[relationId] = ok(path);
    recordUsedSegments(path, usedSegments);
  }
  return hasAnchoredRouteBatch(request, routes) ? { job, result: ok(routes) } : failure();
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
 * Picks a clear segment midpoint for edge labels, avoiding obstacle intersections.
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
