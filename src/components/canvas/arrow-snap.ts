import { KIT_DIAGRAM_RECT } from '../../core/layout/kit-frame';
import type { RoutePaths } from '../../core/ports/geometry';
import type { BoundaryId, NodeId, RelationId, VertexId } from '../../core/schema/common/ids';
import type { Locale, Point, Side } from '../../core/schema/common/primitives';
import type { Diagram } from '../../core/schema/process/diagram';
import type { ProjectDocument } from '../../core/schema/project';

export type SnapTarget =
  | {
      kind: 'nodeSide';
      nodeId: NodeId;
      side: Side;
      point: Point;
      offset: number;
      label: string;
      roleLabel: string;
      edgeLine: [Point, Point];
    }
  | {
      kind: 'boundary';
      boundaryId: BoundaryId;
      side: Side;
      point: Point;
      label: string;
    }
  | {
      kind: 'vertex';
      vertexId: VertexId;
      point: Point;
      label: string;
    }
  | {
      kind: 'segment';
      relationId: RelationId;
      point: Point;
      label: string;
    }
  | {
      kind: 'border';
      side: Side;
      point: Point;
      label: string;
      edgeLine: [Point, Point];
    };

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

function projectToSegment(p: Point, a: Point, b: Point): { point: Point; dist: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 0.0001) {
    return { point: { x: Math.round(a.x), y: Math.round(a.y) }, dist: Math.hypot(p.x - a.x, p.y - a.y) };
  }
  const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq, 0, 1);
  const px = a.x + t * dx;
  const py = a.y + t * dy;
  return {
    point: { x: Math.round(px), y: Math.round(py) },
    dist: Math.hypot(p.x - px, p.y - py),
  };
}

function icomRoleLabel(
  side: Side,
  notation: Diagram['notation'],
  phase: 'start' | 'end',
  locale: Locale,
): string {
  const isRu = locale === 'ru';
  if (notation === 'IDEF0' || notation === 'FEO') {
    if (side === 'left') return isRu ? 'Вход (I)' : 'Input (I)';
    if (side === 'top') return isRu ? 'Управление (C)' : 'Control (C)';
    if (side === 'right') return isRu ? 'Выход (O)' : 'Output (O)';
    return phase === 'end'
      ? isRu
        ? 'Механизм (M)'
        : 'Mechanism (M)'
      : isRu
        ? 'Механизм / Вызов'
        : 'Mechanism / Call';
  }
  return phase === 'start' ? (isRu ? 'Начало' : 'Source') : isRu ? 'Конец' : 'Target';
}

function borderRoleLabel(side: Side, notation: Diagram['notation'], locale: Locale): string {
  const isRu = locale === 'ru';
  if (notation === 'DFD') {
    if (side === 'left') return isRu ? 'Граница (слева)' : 'Left Border';
    if (side === 'top') return isRu ? 'Граница (сверху)' : 'Top Border';
    if (side === 'right') return isRu ? 'Граница (справа)' : 'Right Border';
    return isRu ? 'Граница (снизу)' : 'Bottom Border';
  }
  if (side === 'left') return isRu ? 'Граница входа (I)' : '{ Input Border }';
  if (side === 'top') return isRu ? 'Граница управления (C)' : '{ Control Border }';
  if (side === 'right') return isRu ? 'Граница выхода (O)' : '{ Output Border }';
  return isRu ? 'Граница механизма (M)' : '{ Mechanism Border }';
}

export function findArrowSnapTarget(params: {
  flowPoint: Point;
  diagram: Diagram;
  doc: ProjectDocument;
  routes: RoutePaths;
  phase: 'start' | 'end';
  locale: Locale;
  conceptNames: Map<string, string>;
}): SnapTarget | null {
  const { flowPoint, diagram, doc, routes, phase, locale, conceptNames } = params;

  // 1. Existing Boundary anchor or Branch/Join vertex within 20px
  let bestAnchor: { target: SnapTarget; dist: number } | null = null;
  for (const b of diagram.boundaries) {
    const pt = doc.presentation.anchors[b.id];
    if (!pt) continue;
    const dist = Math.hypot(flowPoint.x - pt.x, flowPoint.y - pt.y);
    if (dist <= 20 && (!bestAnchor || dist < bestAnchor.dist)) {
      const cname = conceptNames.get(b.concept) ?? '';
      bestAnchor = {
        dist,
        target: {
          kind: 'boundary',
          boundaryId: b.id,
          side: b.side,
          point: { x: Math.round(pt.x), y: Math.round(pt.y) },
          label: cname || borderRoleLabel(b.side, diagram.notation, locale),
        },
      };
    }
  }
  for (const net of diagram.networks) {
    for (const v of net.vertices) {
      const pt = doc.presentation.anchors[v.id];
      if (!pt) continue;
      const dist = Math.hypot(flowPoint.x - pt.x, flowPoint.y - pt.y);
      if (dist <= 20 && (!bestAnchor || dist < bestAnchor.dist)) {
        bestAnchor = {
          dist,
          target: {
            kind: 'vertex',
            vertexId: v.id,
            point: { x: Math.round(pt.x), y: Math.round(pt.y) },
            label: v.kind === 'branch' ? (locale === 'ru' ? 'Ветвление' : 'Branch') : locale === 'ru' ? 'Слияние' : 'Join',
          },
        };
      }
    }
  }
  if (bestAnchor) return bestAnchor.target;

  // 2. Nearest side of any connectable node (inside bounds or within 28px padding outside)
  let bestNode: { target: SnapTarget; dist: number } | null = null;
  for (const n of diagram.nodes) {
    if (n.kind === 'note') continue;
    const b = doc.presentation.nodes[n.id]?.bounds;
    if (!b) continue;
    const pad = 28;
    if (
      flowPoint.x < b.x - pad ||
      flowPoint.x > b.x + b.width + pad ||
      flowPoint.y < b.y - pad ||
      flowPoint.y > b.y + b.height + pad
    ) {
      continue;
    }

    const inside =
      flowPoint.x >= b.x &&
      flowPoint.x <= b.x + b.width &&
      flowPoint.y >= b.y &&
      flowPoint.y <= b.y + b.height;

    const sideDists: { side: Side; d: number }[] = [
      { side: 'left', d: Math.abs(flowPoint.x - b.x) },
      { side: 'right', d: Math.abs(flowPoint.x - (b.x + b.width)) },
      { side: 'top', d: Math.abs(flowPoint.y - b.y) },
      { side: 'bottom', d: Math.abs(flowPoint.y - (b.y + b.height)) },
    ];
    sideDists.sort((a, z) => a.d - z.d);
    const chosen = sideDists[0]!;
    if (!inside && chosen.d > pad) continue;

    const side = chosen.side;
    const marginX = Math.min(12, Math.max(4, Math.floor(b.width * 0.12)));
    const marginY = Math.min(12, Math.max(4, Math.floor(b.height * 0.12)));
    let sx = b.x;
    let sy = b.y;
    let offset = 0.5;
    let edgeLine: [Point, Point];

    if (side === 'left' || side === 'right') {
      sx = side === 'left' ? b.x : b.x + b.width;
      sy = clamp(Math.round(flowPoint.y), b.y + marginY, b.y + b.height - marginY);
      offset = clamp((sy - b.y) / Math.max(1, b.height), 0.1, 0.9);
      edgeLine = [
        { x: sx, y: b.y },
        { x: sx, y: b.y + b.height },
      ];
    } else {
      sy = side === 'top' ? b.y : b.y + b.height;
      sx = clamp(Math.round(flowPoint.x), b.x + marginX, b.x + b.width - marginX);
      offset = clamp((sx - b.x) / Math.max(1, b.width), 0.1, 0.9);
      edgeLine = [
        { x: b.x, y: sy },
        { x: b.x + b.width, y: sy },
      ];
    }

    const nodeTitle =
      'name' in n
        ? n.name
        : 'concept' in n
          ? conceptNames.get(n.concept) ?? ''
          : n.kind;
    const roleLabel = icomRoleLabel(side, diagram.notation, phase, locale);

    if (!bestNode || chosen.d < bestNode.dist) {
      bestNode = {
        dist: chosen.d,
        target: {
          kind: 'nodeSide',
          nodeId: n.id,
          side,
          point: { x: sx, y: sy },
          offset: Number(offset.toFixed(3)),
          label: nodeTitle ? `${roleLabel} · ${nodeTitle}` : roleLabel,
          roleLabel,
          edgeLine,
        },
      };
    }
  }
  if (bestNode) return bestNode.target;

  // 3. Existing IDEF0/FEO arrow segment for Branch / Join (within 14px perpendicular distance)
  if (diagram.notation === 'IDEF0' || diagram.notation === 'FEO') {
    let bestSeg: { target: SnapTarget; dist: number } | null = null;
    for (const rel of diagram.relations) {
      if (rel.kind !== 'segment') continue;
      const route = routes[rel.id];
      if (!route || !route.ok || route.value.length < 2) continue;
      const pts = route.value;
      for (let i = 0; i < pts.length - 1; i += 1) {
        const a = pts[i]!;
        const b = pts[i + 1]!;
        const proj = projectToSegment(flowPoint, a, b);
        if (proj.dist <= 14) {
          // Avoid snapping too close to endpoint boxes/boundaries so endpoints win naturally
          const dStart = Math.hypot(proj.point.x - pts[0]!.x, proj.point.y - pts[0]!.y);
          const dEnd = Math.hypot(proj.point.x - pts[pts.length - 1]!.x, proj.point.y - pts[pts.length - 1]!.y);
          if (dStart < 14 || dEnd < 14) continue;
          if (!bestSeg || proj.dist < bestSeg.dist) {
            bestSeg = {
              dist: proj.dist,
              target: {
                kind: 'segment',
                relationId: rel.id,
                point: proj.point,
                label:
                  phase === 'start'
                    ? locale === 'ru'
                      ? 'Ветвление от стрелки (Branch)'
                      : 'Branch from Arrow'
                    : locale === 'ru'
                      ? 'Слияние со стрелкой (Join)'
                      : 'Join onto Arrow',
              },
            };
          }
        }
      }
    }
    if (bestSeg) return bestSeg.target;
  }

  // 4. KIT Diagram Frame borders (IDEF0 / FEO / DFD)
  if (diagram.notation === 'IDEF0' || diagram.notation === 'FEO' || diagram.notation === 'DFD') {
    const r = KIT_DIAGRAM_RECT;
    const snapZone = 60;
    const candidates: { side: Side; d: number }[] = [];

    if (flowPoint.x <= r.x + snapZone) candidates.push({ side: 'left', d: Math.abs(flowPoint.x - r.x) });
    if (flowPoint.x >= r.x + r.width - snapZone) candidates.push({ side: 'right', d: Math.abs(flowPoint.x - (r.x + r.width)) });
    if (flowPoint.y <= r.y + snapZone) candidates.push({ side: 'top', d: Math.abs(flowPoint.y - r.y) });
    if (flowPoint.y >= r.y + r.height - snapZone) candidates.push({ side: 'bottom', d: Math.abs(flowPoint.y - (r.y + r.height)) });

    if (candidates.length > 0) {
      candidates.sort((a, z) => a.d - z.d);
      const side = candidates[0]!.side;
      const sx =
        side === 'left'
          ? r.x
          : side === 'right'
            ? r.x + r.width
            : clamp(Math.round(flowPoint.x), r.x + 28, r.x + r.width - 28);
      const sy =
        side === 'top'
          ? r.y
          : side === 'bottom'
            ? r.y + r.height
            : clamp(Math.round(flowPoint.y), r.y + 28, r.y + r.height - 28);
      const edgeLine: [Point, Point] =
        side === 'left'
          ? [
              { x: r.x, y: r.y },
              { x: r.x, y: r.y + r.height },
            ]
          : side === 'right'
            ? [
                { x: r.x + r.width, y: r.y },
                { x: r.x + r.width, y: r.y + r.height },
              ]
            : side === 'top'
              ? [
                  { x: r.x, y: r.y },
                  { x: r.x + r.width, y: r.y },
                ]
              : [
                  { x: r.x, y: r.y + r.height },
                  { x: r.x + r.width, y: r.y + r.height },
                ];

      return {
        kind: 'border',
        side,
        point: { x: sx, y: sy },
        label: borderRoleLabel(side, diagram.notation, locale),
        edgeLine,
      };
    }
  }

  return null;
}

export function buildRubberBandPoints(
  start: SnapTarget,
  cursor: Point,
  endSnap: SnapTarget | null,
): Point[] {
  const p1 = start.point;
  const p2 = endSnap ? endSnap.point : cursor;
  if (Math.abs(p1.x - p2.x) < 2 && Math.abs(p1.y - p2.y) < 2) {
    return [p1, p2];
  }

  const startHoriz =
    (start.kind === 'nodeSide' && (start.side === 'left' || start.side === 'right')) ||
    (start.kind === 'border' && (start.side === 'left' || start.side === 'right')) ||
    (start.kind === 'boundary' && (start.side === 'left' || start.side === 'right'));

  const startVert =
    (start.kind === 'nodeSide' && (start.side === 'top' || start.side === 'bottom')) ||
    (start.kind === 'border' && (start.side === 'top' || start.side === 'bottom')) ||
    (start.kind === 'boundary' && (start.side === 'top' || start.side === 'bottom'));

  const endHoriz =
    endSnap &&
    ((endSnap.kind === 'nodeSide' && (endSnap.side === 'left' || endSnap.side === 'right')) ||
      (endSnap.kind === 'border' && (endSnap.side === 'left' || endSnap.side === 'right')) ||
      (endSnap.kind === 'boundary' && (endSnap.side === 'left' || endSnap.side === 'right')));

  const endVert =
    endSnap &&
    ((endSnap.kind === 'nodeSide' && (endSnap.side === 'top' || endSnap.side === 'bottom')) ||
      (endSnap.kind === 'border' && (endSnap.side === 'top' || endSnap.side === 'bottom')) ||
      (endSnap.kind === 'boundary' && (endSnap.side === 'top' || endSnap.side === 'bottom')));

  if (startHoriz && endHoriz) {
    const midX = Math.round((p1.x + p2.x) / 2);
    return [p1, { x: midX, y: p1.y }, { x: midX, y: p2.y }, p2];
  }
  if (startVert && endVert) {
    const midY = Math.round((p1.y + p2.y) / 2);
    return [p1, { x: p1.x, y: midY }, { x: p2.x, y: midY }, p2];
  }
  if (startVert && !startHoriz) {
    return [p1, { x: p1.x, y: p2.y }, p2];
  }
  return [p1, { x: p2.x, y: p1.y }, p2];
}
