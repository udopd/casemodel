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

function targetHighlight(target: Extract<SnapTarget, { kind: 'nodeSide' }>) {
  const [a, b] = target.edgeLine;
  const vertical = target.side === 'left' || target.side === 'right';
  const span = vertical ? b.y - a.y : b.x - a.x;
  const inset = Math.min(7, span / 5);
  const depth = span * 0.55;
  const sign = target.side === 'left' || target.side === 'top' ? 1 : -1;
  return vertical
    ? `${a.x + sign * inset},${a.y + inset} ${a.x + sign * inset},${b.y - inset} ${a.x + sign * depth},${target.point.y}`
    : `${a.x + inset},${a.y + sign * inset} ${b.x - inset},${a.y + sign * inset} ${target.point.x},${a.y + sign * depth}`;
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
        {pathD && (
          <>
            <path
              d={pathD}
              fill="none"
              stroke="#000"
              strokeWidth={1}
            />
            {arrowTransform && (
              <polygon
                points="0,0 -10,-4.5 -10,4.5"
                fill="#000"
                transform={arrowTransform}
              />
            )}
          </>
        )}

        {pendingStart && (
          <rect
            x={pendingStart.point.x - 2.5}
            y={pendingStart.point.y - 2.5}
            width={5}
            height={5}
            fill="#000"
          />
        )}

        {hoverSnap?.kind === 'nodeSide' ? (
          <polygon points={targetHighlight(hoverSnap)} fill="#020408" />
        ) : hoverSnap && (
          <rect x={hoverSnap.point.x - 3} y={hoverSnap.point.y - 3} width={6} height={6}
            fill="none" stroke="#000" vectorEffect="non-scaling-stroke" />
        )}
      </svg>
    </div>
  );
}
