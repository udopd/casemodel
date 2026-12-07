'use client';

import { useViewport } from '@xyflow/react';
import { KIT_PAGE_HEIGHT, KIT_PAGE_WIDTH } from '../../core/layout/kit-frame';
import type { Point } from '../../core/schema/common/primitives';
import { buildRubberBandPoints, type SnapTarget } from './arrow-snap';

interface ArrowDrawOverlayProps {
  active: boolean;
  cursorFlow: Point | null;
  hoverSnap: SnapTarget | null;
  pendingStart: SnapTarget | null;
}

export function ArrowDrawOverlay({
  active,
  cursorFlow,
  hoverSnap,
  pendingStart,
}: ArrowDrawOverlayProps) {
  const { x: vx, y: vy, zoom } = useViewport();
  if (!active || (!hoverSnap && !pendingStart)) return null;

  const endPoint = hoverSnap?.point ?? cursorFlow;
  const rubberPts =
    pendingStart && endPoint
      ? buildRubberBandPoints(pendingStart, endPoint, hoverSnap)
      : [];

  const pathD =
    rubberPts.length >= 2
      ? rubberPts.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${Math.round(pt.x)} ${Math.round(pt.y)}`).join(' ')
      : '';

  const hoverColor =
    hoverSnap?.kind === 'segment'
      ? '#D97706'
      : hoverSnap?.kind === 'vertex'
        ? '#D97706'
        : '#16A34A';

  // Compute arrowhead angle from the final rubber-band segment
  let arrowTransform = '';
  if (rubberPts.length >= 2) {
    const a = rubberPts[rubberPts.length - 2]!;
    const b = rubberPts[rubberPts.length - 1]!;
    const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
    arrowTransform = `translate(${Math.round(b.x)}, ${Math.round(b.y)}) rotate(${angle})`;
  }

  return (
    <div
      data-testid="arrow-draw-overlay"
      className="pointer-events-none absolute top-0 left-0 origin-top-left"
      style={{
        transform: `translate(${vx}px, ${vy}px) scale(${zoom})`,
        width: KIT_PAGE_WIDTH,
        height: KIT_PAGE_HEIGHT,
        zIndex: 25,
      }}
    >
      <svg
        width={KIT_PAGE_WIDTH}
        height={KIT_PAGE_HEIGHT}
        viewBox={`0 0 ${KIT_PAGE_WIDTH} ${KIT_PAGE_HEIGHT}`}
        overflow="visible"
      >
        {/* Highlighted edge rail on hovered box side or KIT frame border */}
        {hoverSnap && 'edgeLine' in hoverSnap && (
          <line
            x1={hoverSnap.edgeLine[0].x}
            y1={hoverSnap.edgeLine[0].y}
            x2={hoverSnap.edgeLine[1].x}
            y2={hoverSnap.edgeLine[1].y}
            stroke={hoverColor}
            strokeWidth={3.5}
            strokeLinecap="round"
            opacity={0.78}
          />
        )}

        {/* Orthogonal rubber-band preview line */}
        {pathD && (
          <>
            <path
              d={pathD}
              fill="none"
              stroke="#1D4ED8"
              strokeWidth={2}
              strokeDasharray="6 4"
            />
            {arrowTransform && (
              <polygon
                points="0,0 -10,-4.5 -10,4.5"
                fill="#1D4ED8"
                transform={arrowTransform}
              />
            )}
          </>
        )}

        {/* Pending start port square */}
        {pendingStart && (
          <rect
            x={pendingStart.point.x - 5}
            y={pendingStart.point.y - 5}
            width={10}
            height={10}
            fill="#1D4ED8"
            stroke="#FFFFFF"
            strokeWidth={1.5}
          />
        )}

        {/* Active hover snap target square & role badge */}
        {hoverSnap && (
          <g>
            <rect
              x={hoverSnap.point.x - 5}
              y={hoverSnap.point.y - 5}
              width={10}
              height={10}
              fill={hoverColor}
              stroke="#FFFFFF"
              strokeWidth={1.5}
            />
            {(() => {
              const tx = Math.min(KIT_PAGE_WIDTH - 190, Math.max(8, hoverSnap.point.x + 12));
              const ty = hoverSnap.point.y > KIT_PAGE_HEIGHT - 44 ? hoverSnap.point.y - 30 : hoverSnap.point.y + 10;
              const estW = Math.min(220, Math.max(92, hoverSnap.label.length * 7 + 16));
              return (
                <g transform={`translate(${tx}, ${ty})`}>
                  <rect
                    x={0}
                    y={0}
                    width={estW}
                    height={20}
                    rx={3}
                    fill="#111827"
                    opacity={0.88}
                  />
                  <text
                    x={8}
                    y={13.5}
                    fontSize={10.5}
                    fontWeight={600}
                    fill="#FFFFFF"
                  >
                    {hoverSnap.label.slice(0, 30)}
                  </text>
                </g>
              );
            })()}
          </g>
        )}
      </svg>
    </div>
  );
}
