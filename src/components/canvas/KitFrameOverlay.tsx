'use client';

import { useViewport } from '@xyflow/react';
import {
  KIT_DIAGRAM_RECT,
  KIT_FOOTER_HEIGHT,
  KIT_HEADER_HEIGHT,
  KIT_PAGE_HEIGHT,
  KIT_PAGE_WIDTH,
  KIT_SIDE_MARGIN,
} from '../../core/layout/kit-frame';
import type { Side } from '../../core/schema/common/primitives';
import type { Diagram } from '../../core/schema/process/diagram';
import type { PagePresentation } from '../../core/schema/presentation';

import { useWorkbenchSelector } from '../bpwin/WorkbenchContext';

function field(x: number, baseline: number, width: number, value: string, size = 15, centered = false) {
  return (
    <svg x={x} y={baseline - size} width={width} height={size + 5} overflow="hidden">
      <title>{value}</title>
      <text x={centered ? width / 2 : 0} y={size} fontSize={size} textAnchor={centered ? 'middle' : 'start'}>
        {value}
      </text>
    </svg>
  );
}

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
  const model = useWorkbenchSelector((s) => s.doc.models[0]);
  const placements = useWorkbenchSelector((s) => s.doc.presentation.nodes);
  if (page && !page.showFrame) return null;

  const isEn = (page?.frameTemplate ?? 'kit-ru') === 'kit-en';
  const f = page?.frame;
  const x = KIT_SIDE_MARGIN;
  const y = 12;
  const w = KIT_PAGE_WIDTH - KIT_SIDE_MARGIN * 2;
  const h = KIT_PAGE_HEIGHT - 24;
  const footerTop = KIT_PAGE_HEIGHT - KIT_FOOTER_HEIGHT;
  const c1 = x + Math.round(w * 0.09);
  const c2 = x + Math.round(w * 0.5);
  const c3 = x + Math.round(w * 0.67);
  const c4 = x + Math.round(w * 0.9);
  const f1 = x + Math.round(w * 0.19);
  const f2 = x + Math.round(w * 0.74);
  const row = (KIT_HEADER_HEIGHT - y) / 4;
  const statuses = [
    ['WORKING', 'РАБОЧИЙ'],
    ['DRAFT', 'ЧЕРНОВИК'],
    ['RECOMMENDED', 'РЕКОМЕНДОВАНО'],
    ['PUBLICATION', 'ПУБЛИКАЦИЯ'],
  ] as const;
  const parentNode = model.decompositions.find((link) => link.child === diagram.id)?.parentNode;
  const parent = parentNode && model.diagrams.find((d) => d.nodes.some((n) => n.id === parentNode));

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
          : Math.min(
              Math.max(lx, KIT_DIAGRAM_RECT.x + 40),
              KIT_DIAGRAM_RECT.x + KIT_DIAGRAM_RECT.width - 40,
            );
    const clampedY =
      side === 'top'
        ? KIT_DIAGRAM_RECT.y
        : side === 'bottom'
          ? KIT_DIAGRAM_RECT.y + KIT_DIAGRAM_RECT.height
          : Math.min(
              Math.max(ly, KIT_DIAGRAM_RECT.y + 40),
              KIT_DIAGRAM_RECT.y + KIT_DIAGRAM_RECT.height - 40,
            );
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
          fill="var(--canvas-paper)"
          stroke="black"
          vectorEffect="non-scaling-stroke"
        />
        <path
          d={[
            ...[KIT_HEADER_HEIGHT, footerTop].map((top) => `M${x} ${top}h${w}`),
            ...[c1, c2, c3, c4, c2 + row].map((left) => `M${left} ${y}V${KIT_HEADER_HEIGHT}`),
            ...[1, 2, 3].map((i) => `M${c2} ${y + row * i}H${c3}`),
            `M${c1} ${y + row * 2.6}H${c2}`,
            ...[f1, f2].map((left) => `M${left} ${footerTop}V${y + h}`),
            `M${x + w - 85} ${y + h}v-14h85`,
          ].join(' ')}
          stroke="black"
          vectorEffect="non-scaling-stroke"
          fill="none"
        />
        <g fontFamily="Arial, sans-serif" fontSize={12} fill="black">
          <text x={x + 4} y={y + 15}>
            {isEn ? 'USED AT:' : 'ПРИМЕНЕНИЕ:'}
          </text>
          {field(x + 4, y + 38, c1 - x - 8, f?.usedAt ?? '')}
          <text x={c1 + 5} y={y + 18}>
            {isEn ? 'AUTHOR:' : 'АВТОР:'}
          </text>
          <text x={c1 + 5} y={y + 41}>
            {isEn ? 'PROJECT:' : 'ПРОЕКТ:'}
          </text>
          {field(c1 + 76, y + 18, c2 - c1 - 242, f?.author || modelAuthor)}
          {field(c1 + 76, y + 41, c2 - c1 - 242, f?.project || modelTitle)}
          <text x={c2 - 160} y={y + 18}>
            {isEn ? 'DATE:' : 'ДАТА:'}
          </text>
          <text x={c2 - 160} y={y + 41}>
            {isEn ? 'REV:' : 'РЕД.:'}
          </text>
          {field(c2 - 109, y + 18, 105, f?.date || updatedAt.slice(0, 10))}
          {field(c2 - 109, y + 41, 105, f?.rev || String(revision))}
          <text x={c1 + 5} y={y + 74}>
            {isEn ? 'NOTES:' : 'ПРИМЕЧАНИЯ:'}
          </text>
          {statuses.map(([status, translated], i) => (
            <g key={status}>
              {(f?.status ?? 'WORKING') === status && (
                <rect x={c2 + 4} y={y + i * row + 4} width={row - 8} height={row - 8} />
              )}
              <text x={c2 + row + 5} y={y + i * row + 15}>
                {isEn ? status : translated}
              </text>
            </g>
          ))}
          <text x={c3 + 5} y={y + 15}>
            {isEn ? 'READER' : 'ЧИТАТЕЛЬ'}
          </text>
          <text x={c4 - 68} y={y + 15}>
            {isEn ? 'DATE' : 'ДАТА'}
          </text>
          <text x={c4 + 5} y={y + 15}>
            {isEn ? 'CONTEXT:' : 'КОНТЕКСТ:'}
          </text>
          {diagram.id === model.root && (
            <text x={(c4 + x + w) / 2} y={y + 54} textAnchor="middle" fontSize={19}>
              TOP
            </text>
          )}
          {parent && (
            <svg
              x={c4 + 4}
              y={y + 20}
              width={x + w - c4 - 8}
              height={KIT_HEADER_HEIGHT - y - 24}
              viewBox={`${KIT_DIAGRAM_RECT.x} ${KIT_DIAGRAM_RECT.y} ${KIT_DIAGRAM_RECT.width} ${KIT_DIAGRAM_RECT.height}`}
            >
              {parent.nodes.map((node) => {
                const bounds = placements[node.id]?.bounds;
                return (
                  bounds && (
                    <rect
                      key={node.id}
                      x={bounds.x}
                      y={bounds.y}
                      width={bounds.width}
                      height={bounds.height}
                      fill={node.id === parentNode ? 'black' : 'none'}
                      stroke="black"
                      vectorEffect="non-scaling-stroke"
                    />
                  )
                );
              })}
            </svg>
          )}
          <text x={x + 5} y={footerTop + 16}>
            {isEn ? 'NODE:' : 'УЗЕЛ:'}
          </text>
          <text x={f1 + 5} y={footerTop + 16}>
            {isEn ? 'TITLE:' : 'НАЗВАНИЕ:'}
          </text>
          <text x={f2 + 5} y={footerTop + 16}>
            {isEn ? 'NUMBER:' : 'НОМЕР:'}
          </text>
          {field(x + 8, footerTop + 53, f1 - x - 16, f?.nodeCode || diagCode, 22, true)}
          {field(f1 + 8, footerTop + 53, f2 - f1 - 16, diagram.title || f?.title || '', 21, true)}
          {field(f2 + 8, footerTop + 46, x + w - f2 - 16, f?.number ?? diagCode, 22)}
          {Array.from({ length: 10 }, (_, i) => {
            const number = i + 1;
            const checked = f?.notes.find((note) => note.number === number)?.checked ?? false;
            return (
              <g
                key={number}
                transform={`translate(${c1 + 110 + i * 35} ${y + 57})`}
                role="checkbox"
                aria-checked={checked}
                aria-label={(isEn ? 'Note ' : 'Примечание ') + number}
                tabIndex={0}
                className="pointer-events-auto"
                style={{ cursor: 'pointer' }}
                onClick={(event) => {
                  event.stopPropagation();
                  onToggleNote(number);
                }}
                onKeyDown={(event) => {
                  if (event.key !== ' ' && event.key !== 'Enter') return;
                  event.preventDefault();
                  event.stopPropagation();
                  onToggleNote(number);
                }}
              >
                <rect width={28} height={25} fill="transparent" />
                {checked && <circle cx={14} cy={12.5} r={11} fill="none" stroke="black" />}
                <text x={14} y={17} textAnchor="middle" fontSize={15}>
                  {number}
                </text>
              </g>
            );
          })}
        </g>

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
