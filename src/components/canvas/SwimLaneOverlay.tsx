'use client';

import { useViewport } from '@xyflow/react';
import { KIT_DIAGRAM_RECT, KIT_PAGE_HEIGHT, KIT_PAGE_WIDTH } from '../../core/layout/kit-frame';
import type { Role } from '../../core/schema/process/document';

interface SwimLaneOverlayProps {
  swimLaneRoleIds?: string[];
  roles?: Role[];
}

export function SwimLaneOverlay({ swimLaneRoleIds, roles }: SwimLaneOverlayProps) {
  const { x: vx, y: vy, zoom } = useViewport();
  if (!swimLaneRoleIds || swimLaneRoleIds.length === 0) return null;

  const roleMap = new Map((roles ?? []).map((r) => [r.id, r.name]));
  const count = swimLaneRoleIds.length;
  const laneH = KIT_DIAGRAM_RECT.height / count;

  return (
    <div
      data-testid="swim-lane-overlay"
      className="pointer-events-none absolute top-0 left-0 origin-top-left"
      style={{
        transform: `translate(${vx}px, ${vy}px) scale(${zoom})`,
        width: KIT_PAGE_WIDTH,
        height: KIT_PAGE_HEIGHT,
        zIndex: 1,
      }}
    >
      <svg
        width={KIT_PAGE_WIDTH}
        height={KIT_PAGE_HEIGHT}
        viewBox={`0 0 ${KIT_PAGE_WIDTH} ${KIT_PAGE_HEIGHT}`}
        className="block select-none"
      >
        {swimLaneRoleIds.map((rId, idx) => {
          const ly = Math.round(KIT_DIAGRAM_RECT.y + idx * laneH);
          const h = Math.round(laneH);
          const roleName = roleMap.get(rId) ?? rId;
          return (
            <g key={rId}>
              <rect
                x={KIT_DIAGRAM_RECT.x}
                y={ly}
                width={KIT_DIAGRAM_RECT.width}
                height={h}
                fill={idx % 2 === 0 ? 'rgba(241, 245, 249, 0.45)' : 'rgba(255, 255, 255, 0.25)'}
                stroke="#94A3B8"
                strokeWidth={1}
                strokeDasharray="6 4"
              />
              <rect
                x={KIT_DIAGRAM_RECT.x}
                y={ly}
                width={26}
                height={h}
                fill="#E2E8F0"
                stroke="#94A3B8"
                strokeWidth={1}
              />
              <text
                x={KIT_DIAGRAM_RECT.x + 17}
                y={ly + h / 2}
                textAnchor="middle"
                fontSize={11}
                fontWeight={600}
                fill="#1E293B"
                transform={`rotate(-90 ${KIT_DIAGRAM_RECT.x + 17} ${ly + h / 2})`}
              >
                {roleName}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
