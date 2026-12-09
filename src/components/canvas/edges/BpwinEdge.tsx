'use client';

import { memo, useRef, useState } from 'react';
import { BaseEdge, EdgeLabelRenderer, useReactFlow, type Edge, type EdgeProps } from '@xyflow/react';
import {
  closestPointOnPolyline,
  computeSquigglePath,
  polylineMidpoint,
  polylineToSvgPathWithHops,
  type CrossingHop,
} from '../../../core/layout/router';
import type { Point } from '../../../core/schema/common/primitives';
import type { DiagramId, RelationId } from '../../../core/schema/common/ids';
import { asEntityId } from '../../../core/schema/common/ids';
import { useWorkbenchRuntime } from '../../bpwin/WorkbenchContext';
import styles from '../canvas.module.css';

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
  const rf = useReactFlow();
  const [liveLabelPos, setLiveLabelPos] = useState<Point | null>(null);
  const [livePts, setLivePts] = useState<Point[] | null>(null);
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

  const activePts = livePts ?? pts;
  const hops = livePts ? [] : data?.showCrossingHops ? data.crossingHops ?? [] : [];
  const pathD = polylineToSvgPathWithHops(activePts, hops);

  const stroke = data?.hasError
    ? '#DC2626'
    : data?.hasWarning
      ? '#D97706'
      : data?.stroke ?? '#000000';
  const strokeWidth = data?.lineWidth ?? 1.5;
  const isDashed = data?.relationKind === 'relational';

  const tip = activePts[activePts.length - 1]!;
  const prev = activePts[activePts.length - 2]!;
  const start = activePts[0]!;
  const startNext = activePts[1]!;

  const head1 =
    data?.relationKind !== 'relational' && data?.relationKind !== 'orgLink'
      ? buildArrowheadD(tip, prev, 9, 0)
      : '';
  const head2 = data?.relationKind === 'objectFlow' ? buildArrowheadD(tip, prev, 9, 8) : '';
  const backHead =
    data?.relationKind === 'dataFlow' && data.arrowHead === 'double'
      ? buildArrowheadD(start, startNext, 9, 0)
      : '';

  const mid = polylineMidpoint(activePts);
  const labelPos = data?.labelAt ?? { x: mid.x, y: mid.y - 16 };
  const effectiveLabelPos = liveLabelPos ?? labelPos;
  const anchorOnLine = closestPointOnPolyline(activePts, effectiveLabelPos);
  const showSquiggle =
    (Boolean(data?.showSquiggle) || liveLabelPos !== null) && (data?.squiggleEnabledGlobally ?? true);
  const squiggleD = showSquiggle ? computeSquigglePath(anchorOnLine, effectiveLabelPos) : '';

  const handleLabelPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!data || e.button !== 0 || !e.isPrimary || store.getState().activeTool !== 'select') return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragStartRef.current = {
      mx: e.clientX,
      my: e.clientY,
      lx: labelPos.x,
      ly: labelPos.y,
    };
  };

  const handleLabelPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const startDrag = dragStartRef.current;
    if (!startDrag) return;
    const zoom = rf.getZoom() || 1;
    const dx = (e.clientX - startDrag.mx) / zoom;
    const dy = (e.clientY - startDrag.my) / zoom;
    if (Math.hypot(dx, dy) < 3 && liveLabelPos === null) return;
    setLiveLabelPos({
      x: Math.round(startDrag.lx + dx),
      y: Math.round(startDrag.ly + dy),
    });
  };

  const handleLabelPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current || !data) return;
    const startDrag = dragStartRef.current;
    dragStartRef.current = null;
    setLiveLabelPos(null);
    const zoom = rf.getZoom() || 1;
    const dx = (e.clientX - startDrag.mx) / zoom;
    const dy = (e.clientY - startDrag.my) / zoom;
    if (Math.hypot(dx, dy) < 4) {
      store.getState().setSelection(data.diagramId, [asEntityId(data.relationId)]);
      return;
    }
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

  const computeShiftedPts = (
    sd: NonNullable<typeof segDragRef.current>,
    delta: number,
  ): Point[] => {
    if (sd.segIdx === -1) {
      const p0 = sd.pts[0]!;
      const p1 = sd.pts[1]!;
      if (sd.isHoriz) {
        const xA = Math.round(p0.x + (p1.x - p0.x) * 0.25);
        const xB = Math.round(p0.x + (p1.x - p0.x) * 0.75);
        return [
          p0,
          { x: xA, y: p0.y },
          { x: xA, y: Math.round(p0.y + delta) },
          { x: xB, y: Math.round(p1.y + delta) },
          { x: xB, y: p1.y },
          p1,
        ];
      }
      const yA = Math.round(p0.y + (p1.y - p0.y) * 0.25);
      const yB = Math.round(p0.y + (p1.y - p0.y) * 0.75);
      return [
        p0,
        { x: p0.x, y: yA },
        { x: Math.round(p0.x + delta), y: yA },
        { x: Math.round(p1.x + delta), y: yB },
        { x: p1.x, y: yB },
        p1,
      ];
    }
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
    return nextPts;
  };

  // Interactive segment drag handles for selected edges
  const interiorSegments: {
    segIdx: number;
    mx: number;
    my: number;
    isHoriz: boolean;
  }[] = [];
  if (selected && activePts.length >= 4) {
    for (let i = 1; i < activePts.length - 2; i += 1) {
      const p1 = activePts[i]!;
      const p2 = activePts[i + 1]!;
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
  } else if (selected && activePts.length === 2) {
    const p1 = activePts[0]!;
    const p2 = activePts[1]!;
    const isHoriz = Math.abs(p1.y - p2.y) < 1;
    const isVert = Math.abs(p1.x - p2.x) < 1;
    if ((isHoriz || isVert) && Math.hypot(p2.x - p1.x, p2.y - p1.y) >= 60) {
      interiorSegments.push({
        segIdx: -1,
        mx: Math.round((p1.x + p2.x) / 2),
        my: Math.round((p1.y + p2.y) / 2),
        isHoriz,
      });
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
          stroke={stroke}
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
          data-testid={`edge-seg-handle-${data?.relationId ?? id}-${seg.segIdx}`}
          x={seg.mx - 3}
          y={seg.my - 3}
          width={6}
          height={6}
          fill={stroke}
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
          onPointerMove={(ev) => {
            const sd = segDragRef.current;
            if (!sd) return;
            const zoom = rf.getZoom() || 1;
            const delta = Math.round(
              ((sd.isHoriz ? ev.clientY : ev.clientX) - sd.startClient) / zoom,
            );
            setLivePts(computeShiftedPts(sd, delta));
          }}
          onPointerUp={(ev) => {
            if (!segDragRef.current || !data) return;
            const sd = segDragRef.current;
            segDragRef.current = null;
            setLivePts(null);
            const zoom = rf.getZoom() || 1;
            const delta = Math.round(
              ((sd.isHoriz ? ev.clientY : ev.clientX) - sd.startClient) / zoom,
            );
            if (Math.abs(delta) < 3) return;
            const nextPts = computeShiftedPts(sd, delta);
            const waypoints = nextPts.slice(1, -1);
            store.getState().dispatchCommand({
              kind: 'updateRelation',
              diagram: data.diagramId,
              relation: data.relationId,
              patch: { waypoints },
            });
          }}
          onLostPointerCapture={() => {
            segDragRef.current = null;
            setLivePts(null);
          }}
        />
      ))}

      {data?.label && (
        <EdgeLabelRenderer>
          <div
            data-canvas-relation={data.relationId}
            data-selected={Boolean(selected)}
            data-invalid={Boolean(data.hasError)}
            onPointerDown={handleLabelPointerDown}
            onPointerMove={handleLabelPointerMove}
            onPointerUp={handleLabelPointerUp}
            onLostPointerCapture={() => {
              dragStartRef.current = null;
              setLiveLabelPos(null);
            }}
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
              transform: `translate(-50%, -50%) translate(${effectiveLabelPos.x}px, ${effectiveLabelPos.y}px)`,
              pointerEvents: 'all',
              color: selected ? undefined : stroke,
            }}
            className={`${styles.arrowLabel} nodrag nopan`}
          >
            {data.label}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
});
