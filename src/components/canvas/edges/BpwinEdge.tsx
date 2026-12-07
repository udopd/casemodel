'use client';

import { memo, useRef } from 'react';
import { BaseEdge, EdgeLabelRenderer, type Edge, type EdgeProps } from '@xyflow/react';
import {
  closestPointOnPolyline,
  computeSquigglePath,
  polylineMidpoint,
  polylineToSvgPathWithHops,
  type CrossingHop,
} from '../../../core/layout/router';
import type { Point } from '../../../core/schema/common/primitives';
import type { DiagramId, RelationId } from '../../../core/schema/common/ids';
import { useWorkbenchRuntime } from '../../bpwin/WorkbenchContext';

export interface BpwinEdgeData extends Record<string, unknown> {
  diagramId: DiagramId;
  relationId: RelationId;
  relationKind:
    | 'segment'
    | 'dataFlow'
    | 'precedence'
    | 'relational'
    | 'objectFlow'
    | 'stateTransition'
    | 'orgLink';
  label: string;
  routedPoints?: Point[];
  crossingHops?: CrossingHop[];
  showCrossingHops?: boolean;
  labelAt?: Point;
  showSquiggle?: boolean;
  squiggleEnabledGlobally?: boolean;
  tunnelFrom?: boolean;
  tunnelTo?: boolean;
  arrowHead?: 'single' | 'double';
  hasError?: boolean;
  hasWarning?: boolean;
  stroke?: string;
  lineWidth?: number;
}

export type BpwinFlowEdge = Edge<BpwinEdgeData, 'bpwinEdge'>;

function buildArrowheadD(tip: Point, prev: Point, size = 9, offsetBack = 0): string {
  const dx = tip.x - prev.x;
  const dy = tip.y - prev.y;
  const len = Math.hypot(dx, dy);
  if (len < 0.01) return '';
  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;
  const tx = tip.x - ux * offsetBack;
  const ty = tip.y - uy * offsetBack;
  const bx = tx - ux * size;
  const by = ty - uy * size;
  const half = size * 0.48;
  return `M ${tx} ${ty} L ${bx + px * half} ${by + py * half} L ${bx - px * half} ${by - py * half} Z`;
}

export const BpwinEdgeView = memo(function BpwinEdgeView({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  data,
  selected,
}: EdgeProps<BpwinFlowEdge>) {
  const { store } = useWorkbenchRuntime();
  const dragStartRef = useRef<{ mx: number; my: number; lx: number; ly: number } | null>(null);
  const segDragRef = useRef<{
    segIdx: number;
    isHoriz: boolean;
    startClient: number;
    pts: Point[];
  } | null>(null);

  const pts: Point[] =
    data?.routedPoints && data.routedPoints.length >= 2
      ? data.routedPoints
      : [
          { x: sourceX, y: sourceY },
          { x: (sourceX + targetX) / 2, y: sourceY },
          { x: (sourceX + targetX) / 2, y: targetY },
          { x: targetX, y: targetY },
        ];

  const hops = data?.showCrossingHops ? data.crossingHops ?? [] : [];
  const pathD = polylineToSvgPathWithHops(pts, hops);

  const stroke = data?.hasError
    ? '#DC2626'
    : data?.hasWarning
      ? '#D97706'
      : selected
        ? '#0A246A'
        : data?.stroke ?? '#111827';
  const strokeWidth = selected ? (data?.lineWidth ?? 1.5) + 0.8 : (data?.lineWidth ?? 1.5);
  const isDashed = data?.relationKind === 'relational';

  const tip = pts[pts.length - 1]!;
  const prev = pts[pts.length - 2]!;
  const start = pts[0]!;
  const startNext = pts[1]!;

  const head1 =
    data?.relationKind !== 'relational' && data?.relationKind !== 'orgLink'
      ? buildArrowheadD(tip, prev, 9, 0)
      : '';
  const head2 = data?.relationKind === 'objectFlow' ? buildArrowheadD(tip, prev, 9, 8) : '';
  const backHead =
    data?.relationKind === 'dataFlow' && data.arrowHead === 'double'
      ? buildArrowheadD(start, startNext, 9, 0)
      : '';

  const mid = polylineMidpoint(pts);
  const labelPos = data?.labelAt ?? { x: mid.x, y: mid.y - 16 };
  const anchorOnLine = closestPointOnPolyline(pts, labelPos);
  const showSquiggle =
    Boolean(data?.showSquiggle) && (data?.squiggleEnabledGlobally ?? true);
  const squiggleD = showSquiggle ? computeSquigglePath(anchorOnLine, labelPos) : '';

  const handleLabelPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!data) return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragStartRef.current = {
      mx: e.clientX,
      my: e.clientY,
      lx: labelPos.x,
      ly: labelPos.y,
    };
  };

  const handleLabelPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current || !data) return;
    const startDrag = dragStartRef.current;
    dragStartRef.current = null;
    const zoom = store.getState().zoomPercent / 100;
    const dx = (e.clientX - startDrag.mx) / zoom;
    const dy = (e.clientY - startDrag.my) / zoom;
    if (Math.hypot(dx, dy) < 4) return;
    store.getState().dispatchCommand({
      kind: 'updateRelation',
      diagram: data.diagramId,
      relation: data.relationId,
      patch: {
        labelAt: {
          x: Math.round(startDrag.lx + dx),
          y: Math.round(startDrag.ly + dy),
        },
        showSquiggle: true,
      },
    });
  };

  // Interactive segment drag handles for selected edges (interior segments 1 .. pts.length-3)
  const interiorSegments: {
    segIdx: number;
    mx: number;
    my: number;
    isHoriz: boolean;
  }[] = [];
  if (selected && pts.length >= 4) {
    for (let i = 1; i < pts.length - 2; i += 1) {
      const p1 = pts[i]!;
      const p2 = pts[i + 1]!;
      const isHoriz = Math.abs(p1.y - p2.y) < 1;
      const isVert = Math.abs(p1.x - p2.x) < 1;
      if ((isHoriz || isVert) && Math.hypot(p2.x - p1.x, p2.y - p1.y) >= 16) {
        interiorSegments.push({
          segIdx: i,
          mx: Math.round((p1.x + p2.x) / 2),
          my: Math.round((p1.y + p2.y) / 2),
          isHoriz,
        });
      }
    }
  }

  return (
    <>
      <BaseEdge
        id={id}
        path={pathD}
        style={{
          stroke,
          strokeWidth,
          strokeDasharray: isDashed ? '6 4' : undefined,
          fill: 'none',
        }}
      />
      {head1 && <path d={head1} fill={stroke} stroke={stroke} strokeWidth={0.8} />}
      {head2 && <path d={head2} fill={stroke} stroke={stroke} strokeWidth={0.8} />}
      {backHead && <path d={backHead} fill={stroke} stroke={stroke} strokeWidth={0.8} />}
      {squiggleD && (
        <path
          d={squiggleD}
          fill="none"
          stroke="#475569"
          strokeWidth={1}
          pointerEvents="none"
        />
      )}
      {data?.tunnelFrom && (
        <text
          x={start.x}
          y={start.y - 6}
          textAnchor="middle"
          fontSize={12}
          fontWeight={700}
          fill={stroke}
        >
          ( )
        </text>
      )}
      {data?.tunnelTo && (
        <text
          x={tip.x}
          y={tip.y - 6}
          textAnchor="middle"
          fontSize={12}
          fontWeight={700}
          fill={stroke}
        >
          ( )
        </text>
      )}

      {/* Draggable orthogonal CAD segment handles when selected */}
      {interiorSegments.map((seg) => (
        <rect
          key={`seg-${seg.segIdx}`}
          x={seg.mx - 5}
          y={seg.my - 5}
          width={10}
          height={10}
          fill="#2563EB"
          stroke="#FFFFFF"
          strokeWidth={1.2}
          style={{ cursor: seg.isHoriz ? 'ns-resize' : 'ew-resize', pointerEvents: 'all' }}
          onPointerDown={(ev) => {
            ev.stopPropagation();
            (ev.currentTarget as SVGRectElement).setPointerCapture(ev.pointerId);
            segDragRef.current = {
              segIdx: seg.segIdx,
              isHoriz: seg.isHoriz,
              startClient: seg.isHoriz ? ev.clientY : ev.clientX,
              pts: pts.map((p) => ({ ...p })),
            };
          }}
          onPointerUp={(ev) => {
            if (!segDragRef.current || !data) return;
            const sd = segDragRef.current;
            segDragRef.current = null;
            const zoom = store.getState().zoomPercent / 100;
            const delta = Math.round(
              ((sd.isHoriz ? ev.clientY : ev.clientX) - sd.startClient) / zoom,
            );
            if (Math.abs(delta) < 3) return;
            const nextPts = sd.pts.map((p) => ({ ...p }));
            const pA = nextPts[sd.segIdx]!;
            const pB = nextPts[sd.segIdx + 1]!;
            if (sd.isHoriz) {
              pA.y += delta;
              pB.y += delta;
            } else {
              pA.x += delta;
              pB.x += delta;
            }
            const waypoints = nextPts.slice(1, -1);
            store.getState().dispatchCommand({
              kind: 'updateRelation',
              diagram: data.diagramId,
              relation: data.relationId,
              patch: { waypoints },
            });
          }}
        />
      ))}

      {data?.label && (
        <EdgeLabelRenderer>
          <div
            onPointerDown={handleLabelPointerDown}
            onPointerUp={handleLabelPointerUp}
            onDoubleClick={(e) => {
              e.stopPropagation();
              store.getState().setActiveDialog({
                kind: 'relationProps',
                diagramId: data.diagramId,
                relationId: data.relationId,
              });
            }}
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelPos.x}px, ${labelPos.y}px)`,
              pointerEvents: 'all',
            }}
            className={`px-1 py-0.5 text-[11px] rounded-[2px] border cursor-move select-none whitespace-nowrap ${
              selected
                ? 'bg-blue-50 border-blue-700 text-blue-950 font-semibold'
                : data.hasError
                  ? 'bg-red-50 border-red-400 text-red-900'
                  : 'bg-white/95 border-slate-300 text-slate-900'
            }`}
          >
            {data.label}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
});
