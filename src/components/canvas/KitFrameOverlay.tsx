'use client';

import { useViewport } from '@xyflow/react';
import {
  KIT_DIAGRAM_RECT,
  KIT_FOOTER_HEIGHT,
  KIT_HEADER_HEIGHT,
  KIT_MINI_CONTEXT_RECT,
  KIT_PAGE_HEIGHT,
  KIT_PAGE_WIDTH,
  KIT_SIDE_MARGIN,
} from '../../core/layout/kit-frame';
import type { Side } from '../../core/schema/common/primitives';
import type { Diagram } from '../../core/schema/process/diagram';
import type { PagePresentation } from '../../core/schema/presentation';

interface KitFrameOverlayProps {
  diagram: Diagram;
  diagCode: string;
  modelTitle: string;
  modelAuthor: string;
  updatedAt: string;
  revision: number;
  page?: PagePresentation;
  borderToolActive: boolean;
  arrowToolActive?: boolean;
  onBorderClick: (side: Side, x: number, y: number) => void;
  onToggleNote: (noteNum: number) => void;
}

export function KitFrameOverlay({
  diagram,
  diagCode,
  modelTitle,
  modelAuthor,
  updatedAt,
  revision,
  page,
  borderToolActive,
  arrowToolActive = false,
  onBorderClick,
  onToggleNote,
}: KitFrameOverlayProps) {
  const { x: vx, y: vy, zoom } = useViewport();
  if (page && !page.showFrame) return null;

  const isEn = (page?.frameTemplate ?? 'kit-ru') === 'kit-en';
  const f = page?.frame;
  const x = KIT_SIDE_MARGIN;
  const y = 12;
  const w = KIT_PAGE_WIDTH - KIT_SIDE_MARGIN * 2;
  const h = KIT_PAGE_HEIGHT - 24;
  const midHeaderY = y + 42;
  const footerTop = KIT_PAGE_HEIGHT - KIT_FOOTER_HEIGHT;

  const c1 = x + 150;
  const c2 = x + 360;
  const c3 = x + w - 260;
  const c4 = x + w - 130;

  const f1 = x + 150;
  const f2 = KIT_MINI_CONTEXT_RECT.x - 130;
  const f3 = KIT_MINI_CONTEXT_RECT.x - 12;

  const handleRailClick = (side: Side, ev: React.MouseEvent<SVGRectElement>) => {
    if (!borderToolActive) return;
    ev.stopPropagation();
    const svg = ev.currentTarget.ownerSVGElement;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const lx = Math.round((ev.clientX - rect.left) / zoom);
    const ly = Math.round((ev.clientY - rect.top) / zoom);
    const clampedX =
      side === 'left'
        ? KIT_DIAGRAM_RECT.x
        : side === 'right'
          ? KIT_DIAGRAM_RECT.x + KIT_DIAGRAM_RECT.width
          : Math.min(Math.max(lx, KIT_DIAGRAM_RECT.x + 40), KIT_DIAGRAM_RECT.x + KIT_DIAGRAM_RECT.width - 40);
    const clampedY =
      side === 'top'
        ? KIT_DIAGRAM_RECT.y
        : side === 'bottom'
          ? KIT_DIAGRAM_RECT.y + KIT_DIAGRAM_RECT.height
          : Math.min(Math.max(ly, KIT_DIAGRAM_RECT.y + 40), KIT_DIAGRAM_RECT.y + KIT_DIAGRAM_RECT.height - 40);
    onBorderClick(side, clampedX, clampedY);
  };

  return (
    <div
      className="pointer-events-none absolute top-0 left-0 origin-top-left"
      style={{
        transform: `translate(${vx}px, ${vy}px) scale(${zoom})`,
        width: KIT_PAGE_WIDTH,
        height: KIT_PAGE_HEIGHT,
        zIndex: 0,
      }}
    >
      <svg
        width={KIT_PAGE_WIDTH}
        height={KIT_PAGE_HEIGHT}
        viewBox={`0 0 ${KIT_PAGE_WIDTH} ${KIT_PAGE_HEIGHT}`}
        className="block select-none"
      >
        <rect
          x={x}
          y={y}
          width={w}
          height={h}
          fill="#FFFFFF"
          stroke="#1E293B"
          strokeWidth={1.5}
        />
        <path
          d={[
            `M ${x} ${KIT_HEADER_HEIGHT} L ${x + w} ${KIT_HEADER_HEIGHT}`,
            `M ${x} ${midHeaderY} L ${c3} ${midHeaderY}`,
            `M ${c1} ${y} L ${c1} ${KIT_HEADER_HEIGHT}`,
            `M ${c2} ${y} L ${c2} ${KIT_HEADER_HEIGHT}`,
            `M ${c3} ${y} L ${c3} ${KIT_HEADER_HEIGHT}`,
            `M ${c4} ${y} L ${c4} ${KIT_HEADER_HEIGHT}`,
            `M ${x} ${footerTop} L ${x + w} ${footerTop}`,
            `M ${f1} ${footerTop} L ${f1} ${y + h}`,
            `M ${f2} ${footerTop} L ${f2} ${y + h}`,
            `M ${f3} ${footerTop} L ${f3} ${y + h}`,
          ].join(' ')}
          stroke="#1E293B"
          strokeWidth={1}
          fill="none"
        />

        <g fontSize={9.5} fill="#475569">
          <text x={x + 6} y={y + 14}>{isEn ? 'USED AT:' : 'ИСПОЛЬЗУЕТСЯ В:'}</text>
          <text x={c1 + 6} y={y + 14}>{isEn ? 'AUTHOR:' : 'АВТОР:'}</text>
          <text x={c2 + 6} y={y + 14}>{isEn ? 'PROJECT:' : 'ПРОЕКТ:'}</text>
          <text x={x + 6} y={midHeaderY + 14}>{isEn ? 'DATE / REV:' : 'ДАТА / РЕВ.:'}</text>
          <text x={c1 + 6} y={midHeaderY + 14}>{isEn ? 'STATUS:' : 'СТАТУС:'}</text>
          <text x={c2 + 6} y={midHeaderY + 14}>{isEn ? 'NOTES:' : 'ПРИМЕЧАНИЯ:'}</text>
          <text x={c3 + 6} y={y + 16}>{isEn ? 'READER' : 'ЧИТАТЕЛЬ'}</text>
          <text x={c4 + 6} y={y + 16}>{isEn ? 'DATE' : 'ДАТА'}</text>
          <text x={x + 6} y={footerTop + 16}>{isEn ? 'NODE:' : 'УЗЕЛ:'}</text>
          <text x={f1 + 8} y={footerTop + 16}>{isEn ? 'TITLE:' : 'НАЗВАНИЕ:'}</text>
          <text x={f2 + 8} y={footerTop + 16}>{isEn ? 'NUMBER:' : 'НОМЕР:'}</text>
        </g>

        <g fontSize={11} fontWeight={600} fill="#0F172A">
          <text x={x + 6} y={y + 32}>{f?.usedAt || '-'}</text>
          <text x={c1 + 6} y={y + 32}>{f?.author || modelAuthor || '-'}</text>
          <text x={c2 + 6} y={y + 32}>{f?.project || modelTitle}</text>
          <text x={x + 6} y={midHeaderY + 32}>{`${f?.date || updatedAt.slice(0, 10)} / ${f?.rev || revision}`}</text>
          <text x={c1 + 6} y={midHeaderY + 32}>{f?.status || 'WORKING'}</text>
          <text x={x + 6} y={footerTop + 42} fontSize={14}>{f?.nodeCode || diagCode}</text>
          <text x={f1 + 8} y={footerTop + 42} fontSize={13}>{diagram.title || f?.title || ''}</text>
          <text x={f2 + 8} y={footerTop + 42} fontSize={13}>{f?.number || diagCode}</text>
        </g>

        {/* Interactive Notes 1..10 */}
        <g className="pointer-events-auto">
          {Array.from({ length: 10 }, (_, idx) => {
            const num = idx + 1;
            const nx = c2 + 8 + idx * 24;
            const ny = midHeaderY + 20;
            const checked = f?.notes[idx]?.checked ?? false;
            return (
              <g
                key={num}
                onClick={(ev) => {
                  ev.stopPropagation();
                  onToggleNote(num);
                }}
                style={{ cursor: 'pointer' }}
              >
                <rect
                  x={nx}
                  y={ny}
                  width={16}
                  height={14}
                  rx={1}
                  fill={checked ? '#1E293B' : '#FFFFFF'}
                  stroke="#475569"
                  strokeWidth={1}
                />
                <text
                  x={nx + 8}
                  y={ny + 10.5}
                  textAnchor="middle"
                  fontSize={9}
                  fill={checked ? '#FFFFFF' : '#0F172A'}
                >
                  {num}
                </text>
              </g>
            );
          })}
        </g>

        {/* Mini Context Box */}
        <rect
          x={KIT_MINI_CONTEXT_RECT.x}
          y={KIT_MINI_CONTEXT_RECT.y}
          width={KIT_MINI_CONTEXT_RECT.width}
          height={KIT_MINI_CONTEXT_RECT.height}
          fill="#F8FAFC"
          stroke="#64748B"
          strokeWidth={1}
        />
        {[0, 1, 2].map((i) => (
          <rect
            key={i}
            x={KIT_MINI_CONTEXT_RECT.x + 12 + i * 32}
            y={KIT_MINI_CONTEXT_RECT.y + 10 + i * 14}
            width={22}
            height={12}
            fill={i === 1 ? '#CBD5E1' : '#FFFFFF'}
            stroke="#334155"
            strokeWidth={1}
          />
        ))}

        {/* Subtle dashed frame hint when Arrow tool is active */}
        {arrowToolActive && !borderToolActive && (
          <rect
            x={KIT_DIAGRAM_RECT.x}
            y={KIT_DIAGRAM_RECT.y}
            width={KIT_DIAGRAM_RECT.width}
            height={KIT_DIAGRAM_RECT.height}
            fill="none"
            stroke="#3B82F6"
            strokeWidth={1.5}
            strokeDasharray="6 4"
            opacity={0.45}
          />
        )}

        {/* Border arrow drop rails when Border Arrow tool is active */}
        {borderToolActive && (
          <g className="pointer-events-auto">
            <rect
              data-testid="kit-border-left"
              x={KIT_DIAGRAM_RECT.x - 10}
              y={KIT_DIAGRAM_RECT.y}
              width={20}
              height={KIT_DIAGRAM_RECT.height}
              fill="rgba(37, 99, 235, 0.14)"
              stroke="#2563EB"
              strokeDasharray="4 3"
              style={{ cursor: 'crosshair' }}
              onClick={(ev) => handleRailClick('left', ev)}
            />
            <rect
              data-testid="kit-border-right"
              x={KIT_DIAGRAM_RECT.x + KIT_DIAGRAM_RECT.width - 10}
              y={KIT_DIAGRAM_RECT.y}
              width={20}
              height={KIT_DIAGRAM_RECT.height}
              fill="rgba(37, 99, 235, 0.14)"
              stroke="#2563EB"
              strokeDasharray="4 3"
              style={{ cursor: 'crosshair' }}
              onClick={(ev) => handleRailClick('right', ev)}
            />
            <rect
              data-testid="kit-border-top"
              x={KIT_DIAGRAM_RECT.x}
              y={KIT_DIAGRAM_RECT.y - 10}
              width={KIT_DIAGRAM_RECT.width}
              height={20}
              fill="rgba(37, 99, 235, 0.14)"
              stroke="#2563EB"
              strokeDasharray="4 3"
              style={{ cursor: 'crosshair' }}
              onClick={(ev) => handleRailClick('top', ev)}
            />
            <rect
              data-testid="kit-border-bottom"
              x={KIT_DIAGRAM_RECT.x}
              y={KIT_DIAGRAM_RECT.y + KIT_DIAGRAM_RECT.height - 10}
              width={KIT_DIAGRAM_RECT.width}
              height={20}
              fill="rgba(37, 99, 235, 0.14)"
              stroke="#2563EB"
              strokeDasharray="4 3"
              style={{ cursor: 'crosshair' }}
              onClick={(ev) => handleRailClick('bottom', ev)}
            />
          </g>
        )}
      </svg>
    </div>
  );
}
