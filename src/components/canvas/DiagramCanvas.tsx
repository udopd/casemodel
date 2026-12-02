'use client';

import '@xyflow/react/dist/style.css';
import { memo, useCallback, useEffect, useMemo, useRef } from 'react';
import {
  BaseEdge,
  ConnectionMode,
  Controls,
  EdgeLabelRenderer,
  Handle,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useOptionsStore,
  useReactFlow,
  useUpdateNodeInternals,
  type Connection,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import { AlertCircle, AlertTriangle, Lock } from 'lucide-react';
import { WORKBENCH_COPY_RU } from '@/i18n/ru';
import type { CanvasTool } from '@/store/workbench-store';
import {
  computeSideHandleFractions,
  findBestLabelPosition,
  rectsOverlap,
} from '@/core/layout/bounds';
import { isSynchronousJunction, junctionSymbolText } from '@/core/generators/scene';
import {
  deriveDisplayCodes,
  type Boundary,
  type BoundaryId,
  type Diagram,
  type DiagramId,
  type Diagnostic,
  type EndId,
  type Endpoint,
  type EntityId,
  type JunctionOp,
  type KitFields,
  type LifecycleStatus,
  type Node as DomainNode,
  type NodeId,
  type Point,
  type ProjectDocument,
  type Rect,
  type RoutePaths,
  type Side,
  type VertexId,
} from '@/core/schema';

interface DynamicPortHandle {
  readonly id: string;
  readonly side: Side;
  readonly fraction: number;
}

interface CaseSheetData extends Record<string, unknown> {
  readonly width: number;
  readonly height: number;
  readonly showFrame: boolean;
  readonly diagramCode: string;
  readonly diagramTitle: string;
  readonly projectTitle: string;
  readonly author: string;
  readonly revision: number;
  readonly purpose: string;
  readonly viewpoint: string;
  readonly isRoot: boolean;
  readonly frame: KitFields | undefined;
  readonly parentMiniContext: {
    readonly parentCode: string;
    readonly boxCount: number;
    readonly activeIndex: number;
  } | null;
}

interface CaseNodeData extends Record<string, unknown> {
  readonly domainNode: DomainNode;
  readonly label: string;
  readonly code: string;
  readonly isDecomposed: boolean;
  readonly isDuplicateActor: boolean;
  readonly isPinned: boolean;
  readonly targetLabel: string | null;
  readonly ports: readonly DynamicPortHandle[];
  readonly hasError: boolean;
  readonly hasWarning: boolean;
  readonly isSelected: boolean;
}

interface CaseBoundaryData extends Record<string, unknown> {
  readonly boundary: Boundary;
  readonly icomCode: string;
  readonly label: string;
  readonly isUnresolved: boolean;
  readonly isSelected: boolean;
}

interface CaseVertexData extends Record<string, unknown> {
  readonly vertexId: VertexId;
  readonly kind: 'branch' | 'join';
  readonly isSelected: boolean;
}

interface CaseEdgeData extends Record<string, unknown> {
  readonly label: string;
  readonly points: readonly Point[];
  readonly labelAnchor: Point;
  readonly dashed: boolean;
  readonly showArrowhead: boolean;
  readonly doubleArrowhead: boolean;
  readonly tunnelFrom: Side | null;
  readonly tunnelTo: Side | null;
  readonly hasError: boolean;
  readonly hasWarning: boolean;
  readonly isSelected: boolean;
}

type ProjectedSheetNode = Node<CaseSheetData, 'caseSheet'>;
type ProjectedCaseNode = Node<CaseNodeData, 'caseNode'>;
type ProjectedBoundaryNode = Node<CaseBoundaryData, 'caseBoundary'>;
type ProjectedVertexNode = Node<CaseVertexData, 'caseVertex'>;
type ProjectedCanvasNode =
  | ProjectedSheetNode
  | ProjectedCaseNode
  | ProjectedBoundaryNode
  | ProjectedVertexNode;
type ProjectedEdge = Edge<CaseEdgeData, 'caseEdge'>;

function sideToPosition(side: Side): Position {
  switch (side) {
    case 'left':
      return Position.Left;
    case 'top':
      return Position.Top;
    case 'right':
      return Position.Right;
    case 'bottom':
      return Position.Bottom;
  }
}

function parseEndpointFromHandle(
  nodeOrAnchorId: string,
  handleId: string | null | undefined,
  diagram: Diagram,
): Endpoint {
  if (nodeOrAnchorId.startsWith('bnd:') || diagram.boundaries.some((b) => b.id === nodeOrAnchorId)) {
    return { boundary: nodeOrAnchorId as BoundaryId };
  }
  if (diagram.networks.some((net) => net.vertices.some((v) => v.id === nodeOrAnchorId))) {
    return { vertex: nodeOrAnchorId as VertexId };
  }
  const rawSide = handleId?.startsWith('port:') ? handleId.split(':')[2] : handleId;
  const side: Side =
    rawSide === 'left' || rawSide === 'top' || rawSide === 'right' || rawSide === 'bottom'
      ? rawSide
      : 'right';
  return { node: nodeOrAnchorId as NodeId, side };
}

function pointsToRoundedSvg(points: readonly Point[], radius = 6): string {
  if (points.length === 0) return '';
  if (points.length === 2) {
    return `M ${Math.round(points[0]!.x)} ${Math.round(points[0]!.y)} L ${Math.round(points[1]!.x)} ${Math.round(points[1]!.y)}`;
  }
  const segs: string[] = [`M ${Math.round(points[0]!.x)} ${Math.round(points[0]!.y)}`];
  for (let i = 1; i < points.length - 1; i += 1) {
    const prev = points[i - 1]!;
    const curr = points[i]!;
    const next = points[i + 1]!;
    const l1 = Math.hypot(curr.x - prev.x, curr.y - prev.y);
    const l2 = Math.hypot(next.x - curr.x, next.y - curr.y);
    const r = Math.min(radius, l1 * 0.4, l2 * 0.4);
    if (r < 2) {
      segs.push(`L ${Math.round(curr.x)} ${Math.round(curr.y)}`);
    } else {
      const ax = curr.x - ((curr.x - prev.x) / l1) * r;
      const ay = curr.y - ((curr.y - prev.y) / l1) * r;
      const bx = curr.x + ((next.x - curr.x) / l2) * r;
      const by = curr.y + ((next.y - curr.y) / l2) * r;
      segs.push(
        `L ${Math.round(ax)} ${Math.round(ay)} Q ${Math.round(curr.x)} ${Math.round(curr.y)} ${Math.round(bx)} ${Math.round(by)}`,
      );
    }
  }
  const last = points[points.length - 1]!;
  segs.push(`L ${Math.round(last.x)} ${Math.round(last.y)}`);
  return segs.join(' ');
}

function buildArrowheadD(prev: Point, tip: Point, size = 7, pullBack = 0): string {
  const dx = tip.x - prev.x;
  const dy = tip.y - prev.y;
  const len = Math.hypot(dx, dy);
  if (len < 0.01) return '';
  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;
  const tx = tip.x - ux * pullBack;
  const ty = tip.y - uy * pullBack;
  const bx = tx - ux * size;
  const by = ty - uy * size;
  return `M ${tx} ${ty} L ${bx + px * size * 0.5} ${by + py * size * 0.5} L ${bx - px * size * 0.5} ${by - py * size * 0.5} Z`;
}

function buildTunnelArcsD(pt: Point, side: Side | null): [string, string] {
  const r = 7;
  if (side === 'left' || side === 'right' || side === null) {
    const cx = pt.x + (side === 'left' ? -6 : side === 'right' ? 6 : 0);
    const cy = pt.y;
    return [
      `M ${cx - 3} ${cy - r} Q ${cx - 8} ${cy} ${cx - 3} ${cy + r}`,
      `M ${cx + 3} ${cy - r} Q ${cx + 8} ${cy} ${cx + 3} ${cy + r}`,
    ];
  }
  const cx = pt.x;
  const cy = pt.y + (side === 'top' ? -6 : 6);
  return [
    `M ${cx - r} ${cy - 3} Q ${cx} ${cy - 8} ${cx + r} ${cy - 3}`,
    `M ${cx - r} ${cy + 3} Q ${cx} ${cy + 8} ${cx + r} ${cy + 3}`,
  ];
}

function handleStyleForPort(side: Side, fraction: number): React.CSSProperties {
  if (side === 'left' || side === 'right') {
    return { top: `${(fraction * 100).toFixed(2)}%` };
  }
  return { left: `${(fraction * 100).toFixed(2)}%` };
}

/**
 * Renders the BPwin sheet & KIT border inside React Flow's diagram coordinate space so
 * page frames, nodes, boundary lines, and exports stay 1:1 synchronized when zooming/panning.
 */
const CaseSheetRenderer = memo(function CaseSheetRenderer({ data }: NodeProps<ProjectedSheetNode>) {
  const {
    width,
    height,
    showFrame,
    diagramCode,
    diagramTitle,
    projectTitle,
    author,
    revision,
    purpose,
    viewpoint,
    isRoot,
    frame,
    parentMiniContext,
  } = data;
  const isEn = frame?.template === 'kit-en';
  const activeStatus = frame?.lifecycleStatus ?? 'working';

  const statusRows: Array<{ key: LifecycleStatus; label: string }> = isEn
    ? [
        { key: 'working', label: 'WORKING' },
        { key: 'draft', label: 'DRAFT' },
        { key: 'recommended', label: 'RECOMMENDED' },
        { key: 'publication', label: 'PUBLICATION' },
      ]
    : [
        { key: 'working', label: 'В РАБОТЕ' },
        { key: 'draft', label: 'ЧЕРНОВИК' },
        { key: 'recommended', label: 'РЕКОМЕНДОВАНА' },
        { key: 'publication', label: 'ПУБЛИКАЦИЯ' },
      ];

  return (
    <div
      style={{ width, height }}
      className="pointer-events-none relative select-none bg-[#FAF8F1] shadow-[0_6px_24px_rgba(15,23,42,0.14)]"
    >
      {showFrame && (
        <div
          data-testid="kit-frame-overlay"
          className="flex h-full w-full flex-col justify-between border-[1.5px] border-slate-900"
        >
          {/* Classic BPwin 5-Column KIT Header with 4-row lifecycle table */}
          <div className="grid h-[84px] shrink-0 grid-cols-[68px_1fr_118px_104px_104px] border-b-[1.5px] border-slate-900 bg-[#FAF8F1] text-[10px] leading-tight text-slate-900">
            <div className="flex flex-col border-r border-slate-800 px-1.5 py-1">
              <span className="text-[9px] font-semibold tracking-tight text-slate-600">
                {isEn ? 'USED AT:' : 'ИСПОЛЬЗ.:'}
              </span>
              <span className="mt-1 font-mono text-[10px]">{frame?.usedAt || ''}</span>
            </div>

            <div className="flex flex-col justify-between border-r border-slate-800 px-2 py-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className="truncate">
                  <span className="text-[9px] font-semibold text-slate-600">
                    {isEn ? 'AUTHOR: ' : 'АВТОР: '}
                  </span>
                  <span>{frame?.author || author}</span>
                </span>
                <span className="shrink-0 font-mono text-[10px]">
                  <span className="text-[9px] font-semibold text-slate-600">
                    {isEn ? 'DATE: ' : 'ДАТА: '}
                  </span>
                  {frame?.date || ''}
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="truncate font-medium">
                  <span className="text-[9px] font-semibold text-slate-600">
                    {isEn ? 'PROJECT: ' : 'ПРОЕКТ: '}
                  </span>
                  {projectTitle}
                </span>
                <span className="shrink-0 font-mono text-[10px]">
                  <span className="text-[9px] font-semibold text-slate-600">
                    {isEn ? 'REV: ' : 'РЕВ: '}
                  </span>
                  {frame?.revision || revision}
                </span>
              </div>
              <div className="font-mono text-[9px] tracking-wider text-slate-600">
                {isEn ? 'NOTES: 1 2 3 4 5 6 7 8 9 10' : 'ПРИМ.: 1 2 3 4 5 6 7 8 9 10'}
              </div>
            </div>

            {/* 4-row Working / Draft / Recommended / Publication grid */}
            <div className="grid grid-rows-4 border-r border-slate-800">
              {statusRows.map((row, idx) => (
                <div
                  key={row.key}
                  className={`flex items-center ${idx > 0 ? 'border-t border-slate-700' : ''}`}
                >
                  <span
                    className={`h-full w-4 shrink-0 border-r border-slate-700 ${
                      activeStatus === row.key ? 'bg-slate-900' : 'bg-transparent'
                    }`}
                  />
                  <span className="truncate px-1.5 text-[8.5px] font-medium tracking-tight">
                    {row.label}
                  </span>
                </div>
              ))}
            </div>

            {/* Reader / Date 4 signature lines */}
            <div className="grid grid-rows-4 border-r border-slate-800 text-[8.5px]">
              <div className="flex items-center justify-between px-1.5 text-slate-600">
                <span>{isEn ? 'READER' : 'ЧИТАТЕЛЬ'}</span>
                <span>{isEn ? 'DATE' : 'ДАТА'}</span>
              </div>
              <div className="border-t border-slate-700" />
              <div className="border-t border-slate-700" />
              <div className="border-t border-slate-700" />
            </div>

            {/* CONTEXT miniature staircase box */}
            <div className="flex flex-col justify-between px-1.5 py-1">
              <span className="text-[9px] font-semibold text-slate-600">
                {isEn ? 'CONTEXT:' : 'КОНТЕКСТ:'}
              </span>
              {!parentMiniContext ? (
                <div className="flex flex-1 items-center justify-center font-sans text-base font-medium tracking-wide text-slate-900">
                  {isEn ? 'TOP' : 'ВЕРХ'}
                </div>
              ) : (
                <div className="relative flex flex-1 items-end justify-between pb-0.5">
                  <span className="font-mono text-[9.5px] font-semibold text-slate-800">
                    {parentMiniContext.parentCode}
                  </span>
                  <div className="flex items-start gap-[2px] self-center">
                    {Array.from({ length: parentMiniContext.boxCount }).map((_, idx) => (
                      <span
                        key={idx}
                        style={{ marginTop: `${idx * 4}px` }}
                        className={`inline-block h-[7px] w-[11px] border border-slate-900 ${
                          idx === parentMiniContext.activeIndex ? 'bg-slate-900' : 'bg-white'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Center workspace + A-0 Purpose/Viewpoint notes */}
          <div className="relative flex-1">
            {isRoot && (purpose.trim() || viewpoint.trim()) && (
              <div className="absolute bottom-3 left-4 max-w-[680px] space-y-1 text-[11px] leading-snug text-slate-800">
                {purpose.trim() && <div>Цель: {purpose}</div>}
                {viewpoint.trim() && <div>Точка зрения: {viewpoint}</div>}
              </div>
            )}
          </div>

          {/* Classic BPwin 3-Column KIT Footer */}
          <div className="grid h-[46px] shrink-0 grid-cols-[150px_1fr_170px] border-t-[1.5px] border-slate-900 bg-[#FAF8F1] text-slate-900">
            <div className="flex flex-col justify-between border-r border-slate-800 px-2 py-1">
              <span className="text-[9px] font-semibold text-slate-600">
                {isEn ? 'NODE:' : 'УЗЕЛ:'}
              </span>
              <span className="self-center pb-0.5 font-mono text-sm font-semibold">
                {diagramCode}
              </span>
            </div>

            <div className="flex flex-col justify-between border-r border-slate-800 px-3 py-1">
              <span className="text-[9px] font-semibold text-slate-600">
                {isEn ? 'TITLE:' : 'ЗАГОЛОВОК:'}
              </span>
              <span className="truncate self-center pb-0.5 text-sm font-semibold">
                {frame?.title || diagramTitle}
              </span>
            </div>

            <div className="relative flex flex-col justify-between px-2 py-1">
              <span className="text-[9px] font-semibold text-slate-600">
                {isEn ? 'NUMBER:' : 'НОМЕР:'}
              </span>
              <span className="self-center pb-0.5 font-mono text-xs text-slate-800">
                {frame?.number || diagramCode}
              </span>
              <div className="absolute right-0 bottom-0 h-4 w-9 border-t border-l border-slate-800" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
});

function JunctionGlyph({ op }: { op: JunctionOp }) {
  const sync = isSynchronousJunction(op);
  return (
    <div className="flex items-center justify-center gap-0.5 font-mono text-base font-bold text-slate-900">
      <span className="flex gap-[2px]">
        <span className="inline-block h-6 w-[2px] bg-slate-900" />
        {sync && <span className="inline-block h-6 w-[2px] bg-slate-900" />}
      </span>
      <span className="pl-0.5">{junctionSymbolText(op)}</span>
    </div>
  );
}

const CaseNodeRenderer = memo(function CaseNodeRenderer({
  id,
  data,
}: NodeProps<ProjectedCaseNode>) {
  const updateNodeInternals = useUpdateNodeInternals();
  const {
    domainNode,
    label,
    code,
    isDecomposed,
    isDuplicateActor,
    isPinned,
    targetLabel,
    ports,
    hasError,
    hasWarning,
    isSelected,
  } = data;

  const portSig = ports.map((p) => `${p.id}@${p.fraction.toFixed(3)}`).join(',');
  useEffect(() => {
    updateNodeInternals(id);
  }, [id, portSig, updateNodeInternals]);

  const outlineColor = hasError
    ? 'border-red-600'
    : hasWarning
      ? 'border-amber-500'
      : isSelected
        ? 'border-[#2563EB]'
        : 'border-slate-900';

  const ringClass = isSelected ? 'ring-2 ring-[#2563EB]/30' : '';

  // Clean BPwin boxes: connection handles appear subtly on hover/drag so canvas matches BPwin print style
  const renderHandles = () => (
    <>
      {(['left', 'top', 'right', 'bottom'] as const).map((side) => (
        <Handle
          key={side}
          data-testid={`canvas-port-${domainNode.id}-${side}`}
          id={side}
          type="source"
          position={sideToPosition(side)}
          isConnectable
          className="!h-2 !w-2 !border-slate-600 !bg-white opacity-0 transition-opacity group-hover:opacity-100 hover:!border-[#2563EB] hover:!bg-[#2563EB]"
        />
      ))}
      {ports.map((port) => (
        <Handle
          key={port.id}
          id={port.id}
          type="source"
          position={sideToPosition(port.side)}
          isConnectable
          style={handleStyleForPort(port.side, port.fraction)}
          className="!h-1.5 !w-1.5 !border-slate-700 !bg-slate-800 opacity-0 group-hover:opacity-90"
        />
      ))}
    </>
  );

  if (domainNode.kind === 'junction') {
    return (
      <div
        data-testid={`canvas-node-${domainNode.id}`}
        className={`group relative flex h-full w-full items-center justify-center rounded-[2px] border-[1.6px] bg-white shadow-[3px_3px_0_#CBD5E1] ${outlineColor} ${ringClass}`}
      >
        {renderHandles()}
        <JunctionGlyph op={domainNode.op} />
        <span className="pointer-events-none absolute -bottom-4 -right-5 font-mono text-[11px] font-bold text-slate-900">
          {code}
        </span>
      </div>
    );
  }

  if (domainNode.kind === 'store') {
    return (
      <div
        data-testid={`canvas-node-${domainNode.id}`}
        className={`group relative flex h-full w-full items-stretch border-y-[1.6px] border-l-[1.6px] border-r-0 bg-white shadow-[3px_3px_0_#CBD5E1] ${outlineColor} ${ringClass}`}
      >
        {renderHandles()}
        {isDuplicateActor && <div className="w-1 shrink-0 border-r border-slate-700" />}
        <div className="flex w-7 shrink-0 items-center justify-center border-r border-slate-800 font-mono text-[11px] font-semibold text-slate-900">
          {code}
        </div>
        <div className="flex flex-1 items-center justify-center gap-1 px-2.5 py-1 text-center">
          <span className="line-clamp-3 text-xs font-medium leading-snug text-slate-900">
            {label}
          </span>
          {hasError && <AlertCircle className="h-3.5 w-3.5 shrink-0 text-red-600" aria-label="Ошибка нотации" />}
          {!hasError && hasWarning && <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" aria-label="Предупреждение нотации" />}
        </div>
      </div>
    );
  }

  if (domainNode.kind === 'external') {
    return (
      <div
        data-testid={`canvas-node-${domainNode.id}`}
        className={`group relative flex h-full w-full flex-col justify-center border-t-[3.5px] border-l-[3.5px] border-r border-b bg-white px-2.5 py-2 shadow-[2px_2px_0_#CBD5E1] ${
          hasError
            ? 'border-red-600'
            : hasWarning
              ? 'border-amber-500'
              : isSelected
                ? 'border-[#2563EB]'
                : 'border-slate-900'
        } ${ringClass}`}
      >
        {renderHandles()}
        <span className="absolute top-1 left-1.5 font-mono text-[10px] font-semibold text-slate-700">
          {code}
        </span>
        <span className="line-clamp-3 text-center text-xs font-medium leading-snug text-slate-900">
          {label}
        </span>
        {isDuplicateActor && (
          <svg width="12" height="12" viewBox="0 0 12 12" className="pointer-events-none absolute right-0 bottom-0" aria-hidden="true">
            <path d="M 0 12 L 12 0" stroke="#0F172A" strokeWidth="1.2" />
          </svg>
        )}
        {(hasError || hasWarning) && (
          <span className="absolute top-1 right-1">
            {hasError ? (
              <AlertCircle className="h-3.5 w-3.5 text-red-600" aria-label="Ошибка нотации" />
            ) : (
              <AlertTriangle className="h-3.5 w-3.5 text-amber-600" aria-label="Предупреждение нотации" />
            )}
          </span>
        )}
      </div>
    );
  }

  if (domainNode.kind === 'process') {
    return (
      <div
        data-testid={`canvas-node-${domainNode.id}`}
        className={`group relative flex h-full w-full flex-col overflow-hidden rounded-[12px] border-[1.6px] bg-white shadow-[3px_3px_0_#CBD5E1] ${outlineColor} ${ringClass}`}
      >
        {renderHandles()}
        <div className="flex h-4 shrink-0 items-center justify-between border-b border-slate-800 px-2">
          <span className="font-mono text-[9.5px] text-slate-500">
            {isDecomposed ? '▼' : ''}
          </span>
          <span className="font-mono text-[10px] font-semibold text-slate-900">{code}</span>
        </div>
        <div className="flex flex-1 items-center justify-center px-2.5 py-1 text-center">
          <span className="line-clamp-3 text-xs font-medium leading-snug text-slate-900">
            {label}
          </span>
        </div>
        {(hasError || hasWarning) && (
          <span className="absolute right-1 bottom-1">
            {hasError ? (
              <AlertCircle className="h-3.5 w-3.5 text-red-600" aria-label="Ошибка нотации" />
            ) : (
              <AlertTriangle className="h-3.5 w-3.5 text-amber-600" aria-label="Предупреждение нотации" />
            )}
          </span>
        )}
      </div>
    );
  }

  if (domainNode.kind === 'uow') {
    return (
      <div
        data-testid={`canvas-node-${domainNode.id}`}
        className={`group relative flex h-full w-full flex-col justify-between overflow-hidden rounded-[1px] border-[1.6px] bg-white shadow-[3px_3px_0_#CBD5E1] ${outlineColor} ${ringClass}`}
      >
        {renderHandles()}
        <div className="flex flex-1 items-center justify-center px-2.5 py-1 text-center">
          <span className="line-clamp-3 text-xs font-medium leading-snug text-slate-900">
            {label}
          </span>
        </div>
        <div className="flex h-5 shrink-0 items-center border-t border-slate-800 text-[10px]">
          <span className="flex h-full w-9 shrink-0 items-center justify-center border-r border-slate-800 font-mono font-semibold text-slate-900">
            {code}
          </span>
          <span className="truncate px-1.5 font-mono text-slate-600">
            {domainNode.context || (isDecomposed ? '↳ Сценарий' : '')}
          </span>
        </div>
        {(hasError || hasWarning) && (
          <span className="absolute top-1 right-1">
            {hasError ? (
              <AlertCircle className="h-3.5 w-3.5 text-red-600" aria-label="Ошибка нотации" />
            ) : (
              <AlertTriangle className="h-3.5 w-3.5 text-amber-600" aria-label="Предупреждение нотации" />
            )}
          </span>
        )}
      </div>
    );
  }

  if (domainNode.kind === 'referent') {
    return (
      <div
        data-testid={`canvas-node-${domainNode.id}`}
        className={`group relative flex h-full w-full flex-col justify-between rounded-[1px] border-[1.6px] bg-white shadow-[2px_2px_0_#CBD5E1] ${outlineColor} ${ringClass}`}
      >
        {renderHandles()}
        <div className="flex flex-1 items-center border-l-4 border-double border-slate-900 px-2.5 py-1">
          <span className="line-clamp-2 text-xs font-medium leading-snug text-slate-900">
            {label}
          </span>
        </div>
        <div className="flex h-4 items-center justify-between border-t border-slate-800 px-2 font-mono text-[10px] text-slate-700">
          <span className="truncate">{targetLabel ?? '[?]'}</span>
          <span>{code}</span>
        </div>
        {hasWarning && (
          <AlertTriangle className="absolute top-1 right-1 h-3.5 w-3.5 text-amber-600" aria-label="Неразрешённый референт" />
        )}
      </div>
    );
  }

  // Classic BPwin IDEF0 Activity Box: centered label, crisp shadow, top-left leaf tick, bottom-right code
  return (
    <div
      data-testid={`canvas-node-${domainNode.id}`}
      className={`group relative flex h-full w-full items-center justify-center rounded-[1px] border-[1.6px] bg-white px-3 py-2 text-center text-slate-900 shadow-[4px_4px_0_#CBD5E1] transition ${outlineColor} ${ringClass}`}
    >
      {renderHandles()}

      {!isDecomposed && (
        <svg
          width="13"
          height="13"
          viewBox="0 0 13 13"
          className="pointer-events-none absolute top-0 left-0"
          aria-hidden="true"
        >
          <path d="M 0 12 L 12 0" stroke="#0F172A" strokeWidth="1.2" fill="none" />
        </svg>
      )}

      <span className="line-clamp-3 text-xs font-medium leading-snug">{label}</span>

      <div className="pointer-events-none absolute top-1 right-1 flex items-center gap-0.5">
        {isPinned && <Lock className="h-3 w-3 text-slate-400" aria-label="Зафиксирован" />}
        {hasError && <AlertCircle className="h-3.5 w-3.5 text-red-600" aria-label="Ошибка нотации" />}
        {!hasError && hasWarning && <AlertTriangle className="h-3.5 w-3.5 text-amber-600" aria-label="Предупреждение нотации" />}
      </div>

      {isDecomposed && (
        <span
          title="Имеет дочернюю диаграмму (двойной клик для перехода)"
          className="pointer-events-none absolute bottom-1 left-1.5 font-mono text-[9.5px] font-semibold text-[#2563EB]"
        >
          ▼
        </span>
      )}
      <span className="pointer-events-none absolute right-2 bottom-1 font-mono text-[11px] font-semibold text-slate-900">
        {code}
      </span>
    </div>
  );
});

// Clean BPwin margin ICOM anchor (e.g. I1, (I1), [I1]) instead of boxy pill chrome
const CaseBoundaryRenderer = memo(function CaseBoundaryRenderer({
  data,
}: NodeProps<ProjectedBoundaryNode>) {
  const { boundary, icomCode, label, isUnresolved, isSelected } = data;
  const codeText = icomCode || boundary.side[0]?.toUpperCase() || '?';
  return (
    <div
      data-testid={`canvas-boundary-${boundary.id}`}
      title={`${codeText}: ${label}`}
      className={`group relative flex h-6 w-8 items-center justify-center rounded px-1 font-mono text-[11px] font-semibold transition ${
        isUnresolved
          ? 'bg-amber-100/90 text-amber-900 ring-1 ring-amber-500'
          : isSelected
            ? 'bg-blue-100 text-[#1D4ED8] ring-1 ring-[#2563EB]'
            : 'bg-[#FAF8F1]/80 text-slate-800 hover:bg-blue-50'
      }`}
    >
      <Handle
        id="boundary"
        type="source"
        position={sideToPosition(
          boundary.side === 'left'
            ? 'right'
            : boundary.side === 'right'
              ? 'left'
              : boundary.side === 'top'
                ? 'bottom'
                : 'top',
        )}
        isConnectable
        className="!h-2 !w-2 !border-slate-600 !bg-white opacity-0 group-hover:opacity-100"
      />
      {boundary.tunnelAbove ? `(${codeText})` : isUnresolved ? `[${codeText}]` : codeText}
    </div>
  );
});

const CaseVertexRenderer = memo(function CaseVertexRenderer({
  data,
}: NodeProps<ProjectedVertexNode>) {
  return (
    <div
      data-testid={`canvas-vertex-${data.vertexId}`}
      title={data.kind === 'branch' ? 'Точка ветвления' : 'Точка слияния'}
      className={`relative flex h-4 w-4 items-center justify-center rounded-full ${
        data.isSelected ? 'ring-2 ring-[#2563EB]/40' : ''
      }`}
    >
      <Handle
        id="vertex"
        type="source"
        position={Position.Right}
        isConnectable
        className="!h-2.5 !w-2.5 !border-slate-900 !bg-slate-900 opacity-0 hover:opacity-100"
      />
      <span
        className={`h-2 w-2 rounded-full ${
          data.isSelected ? 'bg-[#2563EB]' : 'bg-slate-900'
        }`}
      />
    </div>
  );
});

const CaseEdgeRenderer = memo(function CaseEdgeRenderer({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  data,
}: EdgeProps<ProjectedEdge>) {
  const points =
    data && data.points.length >= 2
      ? data.points
      : [
          { x: sourceX, y: sourceY },
          { x: targetX, y: targetY },
        ];

  const pathD = pointsToRoundedSvg(points, 6);
  const labelAnchor = data?.labelAnchor ?? {
    x: (sourceX + targetX) / 2,
    y: (sourceY + targetY) / 2 - 10,
  };

  const strokeColor = data?.hasError
    ? '#DC2626'
    : data?.hasWarning
      ? '#D97706'
      : data?.isSelected
        ? '#2563EB'
        : '#0F172A';

  const prevPt = points[points.length - 2] ?? { x: sourceX, y: sourceY };
  const tipPt = points[points.length - 1] ?? { x: targetX, y: targetY };
  const arrow1 = data?.showArrowhead !== false ? buildArrowheadD(prevPt, tipPt, 7, 0) : '';
  const arrow2 = data?.doubleArrowhead ? buildArrowheadD(prevPt, tipPt, 7, 7) : '';

  const tunnelStart = data?.tunnelFrom ? buildTunnelArcsD(points[0]!, data.tunnelFrom) : null;
  const tunnelEnd = data?.tunnelTo ? buildTunnelArcsD(tipPt, data.tunnelTo) : null;

  return (
    <>
      <BaseEdge
        id={id}
        path={pathD}
        style={{
          stroke: strokeColor,
          strokeWidth: data?.isSelected || data?.hasError ? 2 : 1.4,
          strokeDasharray: data?.dashed ? '6 4' : undefined,
        }}
      />
      {arrow1 && <path d={arrow1} fill={strokeColor} />}
      {arrow2 && <path d={arrow2} fill={strokeColor} />}
      {tunnelStart && (
        <>
          <path d={tunnelStart[0]} fill="none" stroke={strokeColor} strokeWidth={1.5} />
          <path d={tunnelStart[1]} fill="none" stroke={strokeColor} strokeWidth={1.5} />
        </>
      )}
      {tunnelEnd && (
        <>
          <path d={tunnelEnd[0]} fill="none" stroke={strokeColor} strokeWidth={1.5} />
          <path d={tunnelEnd[1]} fill="none" stroke={strokeColor} strokeWidth={1.5} />
        </>
      )}
      {data?.label && (
        <EdgeLabelRenderer>
          <div
            data-testid={`canvas-edge-label-${id}`}
            style={{
              transform: `translate(-50%, -50%) translate(${Math.round(labelAnchor.x)}px, ${Math.round(labelAnchor.y)}px)`,
            }}
            className={`pointer-events-auto absolute max-w-[165px] truncate rounded px-1 py-0 text-[10.5px] leading-tight ${
              data.hasError
                ? 'bg-red-50/95 text-red-800 ring-1 ring-red-300'
                : data.isSelected
                  ? 'bg-blue-50/95 font-medium text-[#1D4ED8] ring-1 ring-[#2563EB]'
                  : 'bg-[#FAF8F1]/90 text-slate-900'
            }`}
          >
            {data.label}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
});

const NODE_TYPES = {
  caseSheet: CaseSheetRenderer,
  caseNode: CaseNodeRenderer,
  caseBoundary: CaseBoundaryRenderer,
  caseVertex: CaseVertexRenderer,
};
const EDGE_TYPES = { caseEdge: CaseEdgeRenderer };

export interface DiagramCanvasProps {
  readonly document: ProjectDocument;
  readonly activeDiagram: Diagram;
  readonly routes: RoutePaths | undefined;
  readonly diagnostics: readonly Diagnostic[];
  readonly selectedEntityId: EntityId | null;
  readonly activeTool: CanvasTool;
  readonly readOnly: boolean;
  readonly focusRequest: { diagramId: DiagramId; subject: EntityId } | null;
  readonly onSelectEntity: (entityId: EntityId | null) => void;
  readonly onCommitNodeMove: (nodeId: NodeId, nextBounds: Rect) => void;
  readonly onCommitAnchorMove: (anchorId: BoundaryId | VertexId, point: Point) => void;
  readonly onOverlapRevert: () => void;
  readonly onOpenDiagram: (diagramId: DiagramId) => void;
  readonly onPlaceToolAt: (point: Point) => void;
  readonly onPermissiveConnect: (source: Endpoint, target: Endpoint) => void;
}

function formatNodeLabel(node: DomainNode, conceptNames: ReadonlyMap<string, string>): string {
  switch (node.kind) {
    case 'external':
    case 'store':
      return conceptNames.get(node.concept) ?? node.concept;
    case 'junction':
      return junctionSymbolText(node.op);
    case 'activity':
    case 'process':
    case 'uow':
    case 'referent':
      return node.name;
  }
}

function InnerDiagramCanvas({
  document,
  activeDiagram,
  routes,
  diagnostics,
  selectedEntityId,
  activeTool,
  readOnly,
  focusRequest,
  onSelectEntity,
  onCommitNodeMove,
  onCommitAnchorMove,
  onOverlapRevert,
  onOpenDiagram,
  onPlaceToolAt,
  onPermissiveConnect,
}: DiagramCanvasProps) {
  const reactFlow = useReactFlow();
  const clearConnectionStart = useOptionsStore((state) => state.updateConnectionClickStart);
  const fittedDiagram = useRef<DiagramId | null>(null);
  const handledFocus = useRef<DiagramCanvasProps['focusRequest']>(null);
  const model = document.models[0];
  const page = document.presentation.pages[activeDiagram.id];
  const showFrame = page?.showFrame ?? true;

  const { nodes, edges, sheetWidth, sheetHeight } = useMemo(() => {
    const codes = model ? deriveDisplayCodes(model) : null;
    const conceptNames = new Map((model?.dictionary ?? []).map((c) => [c.id, c.name]));
    const decomposedByNode = new Map(
      (model?.decompositions ?? []).map((d) => [d.parentNode, d.child]),
    );

    const parentDec = model?.decompositions.find((d) => d.child === activeDiagram.id);
    const parentDiagram = parentDec
      ? model?.diagrams.find((d) => d.nodes.some((n) => n.id === parentDec.parentNode))
      : undefined;

    const unresolvedBoundaries = new Set<string>();
    if (parentDec) {
      for (const b of parentDec.bindings) {
        if (b.state === 'pending' || b.state === 'orphan') {
          for (const t of b.targets) {
            if ('boundary' in t) unresolvedBoundaries.add(t.boundary);
          }
        }
      }
    }

    const diagErrors = new Set<string>();
    const diagWarnings = new Set<string>();
    for (const issue of diagnostics) {
      if (issue.diagramId !== activeDiagram.id) continue;
      if (issue.severity === 'error') diagErrors.add(issue.subject);
      else diagWarnings.add(issue.subject);
    }

    const basePageBounds = page?.bounds ?? { x: 0, y: 0, width: 1020, height: 640 };
    let maxW = basePageBounds.width;
    let maxH = basePageBounds.height;

    const nodeBoundsMap: Record<NodeId, Rect> = {};
    for (const n of activeDiagram.nodes) {
      const pres = document.presentation.nodes[n.id];
      const b = pres?.bounds ?? { x: 140, y: 140, width: 186, height: 92 };
      nodeBoundsMap[n.id] = b;
      if (b.x + b.width + 80 > maxW) maxW = b.x + b.width + 80;
      if (b.y + b.height + 76 > maxH) maxH = b.y + b.height + 76;
    }

    const handleFractions = computeSideHandleFractions(activeDiagram, nodeBoundsMap);
    const portsByNode = new Map<NodeId, DynamicPortHandle[]>();
    const ensurePorts = (id: NodeId) => {
      if (!portsByNode.has(id)) portsByNode.set(id, []);
      return portsByNode.get(id)!;
    };

    for (const rel of activeDiagram.relations) {
      for (const end of [rel.from, rel.to]) {
        if (!('node' in end.at)) continue;
        ensurePorts(end.at.node).push({
          id: `port:${end.id}:${end.at.side}`,
          side: end.at.side,
          fraction: handleFractions.get(end.id) ?? 0.5,
        });
      }
    }

    const diagramCode = codes?.diagramCodes.get(activeDiagram.id) ?? 'A-0';
    const miniContext =
      parentDiagram && parentDec
        ? {
            parentCode: codes?.diagramCodes.get(parentDiagram.id) ?? 'A0',
            boxCount: Math.min(6, parentDiagram.nodes.length),
            activeIndex: Math.max(
              0,
              parentDiagram.nodes.findIndex((n) => n.id === parentDec.parentNode),
            ),
          }
        : null;

    const projectedNodes: ProjectedCanvasNode[] = [
      {
        id: `sheet:${activeDiagram.id}`,
        type: 'caseSheet',
        position: { x: 0, y: 0 },
        width: maxW,
        height: maxH,
        draggable: false,
        selectable: false,
        focusable: false,
        connectable: false,
        zIndex: -10,
        style: { pointerEvents: 'none' },
        data: {
          width: maxW,
          height: maxH,
          showFrame,
          diagramCode,
          diagramTitle: activeDiagram.title,
          projectTitle: model?.title || document.meta.title,
          author: model?.author || '',
          revision: document.revision,
          purpose: model?.purpose || '',
          viewpoint: model?.viewpoint || '',
          isRoot: activeDiagram.id === model?.root,
          frame: page?.frame,
          parentMiniContext: miniContext,
        },
      },
    ];

    for (const node of activeDiagram.nodes) {
      const pres = document.presentation.nodes[node.id];
      const bounds = nodeBoundsMap[node.id] ?? { x: 140, y: 140, width: 186, height: 92 };
      const label = formatNodeLabel(node, conceptNames);
      let targetLabel: string | null = null;
      if (node.kind === 'referent') {
        if ('node' in node.target) {
          targetLabel = `→ ${codes?.nodeCodes.get(node.target.node) ?? node.target.node}`;
        } else if ('diagram' in node.target) {
          targetLabel = `→ ${codes?.diagramCodes.get(node.target.diagram) ?? node.target.diagram}`;
        } else {
          targetLabel = `[?] ${node.target.unresolved}`;
        }
      }

      projectedNodes.push({
        id: node.id,
        type: 'caseNode',
        ariaLabel: label,
        position: { x: bounds.x, y: bounds.y },
        width: bounds.width,
        height: bounds.height,
        selected: selectedEntityId === node.id,
        zIndex: 10,
        data: {
          domainNode: node,
          label,
          code: codes?.nodeCodes.get(node.id) ?? '',
          isDecomposed: decomposedByNode.has(node.id),
          isDuplicateActor: codes?.duplicateActorNodes.has(node.id) ?? false,
          isPinned: pres?.pinned ?? false,
          targetLabel,
          ports: portsByNode.get(node.id) ?? [],
          hasError: diagErrors.has(node.id),
          hasWarning: diagWarnings.has(node.id),
          isSelected: selectedEntityId === node.id,
        },
      });
    }

    for (const boundary of activeDiagram.boundaries) {
      const pt = document.presentation.anchors[boundary.id] ?? { x: 36, y: 160 };
      projectedNodes.push({
        id: boundary.id,
        type: 'caseBoundary',
        position: { x: pt.x - 16, y: pt.y - 12 },
        width: 32,
        height: 24,
        selected: selectedEntityId === boundary.id,
        zIndex: 12,
        data: {
          boundary,
          icomCode: codes?.icomLabels.get(boundary.id) ?? '',
          label: conceptNames.get(boundary.concept) ?? '',
          isUnresolved: unresolvedBoundaries.has(boundary.id) || diagWarnings.has(boundary.id),
          isSelected: selectedEntityId === boundary.id,
        },
      });
    }

    for (const net of activeDiagram.networks) {
      for (const v of net.vertices) {
        const pt = document.presentation.anchors[v.id] ?? { x: 300, y: 200 };
        projectedNodes.push({
          id: v.id,
          type: 'caseVertex',
          position: { x: pt.x - 8, y: pt.y - 8 },
          width: 16,
          height: 16,
          selected: selectedEntityId === v.id,
          zIndex: 12,
          data: {
            vertexId: v.id,
            kind: v.kind,
            isSelected: selectedEntityId === v.id,
          },
        });
      }
    }

    const portHandleForEnd = new Map<EndId, string>();
    for (const rel of activeDiagram.relations) {
      for (const end of [rel.from, rel.to]) {
        if ('node' in end.at) {
          portHandleForEnd.set(end.id, `port:${end.id}:${end.at.side}`);
        } else if ('boundary' in end.at) {
          portHandleForEnd.set(end.id, 'boundary');
        } else {
          portHandleForEnd.set(end.id, 'vertex');
        }
      }
    }

    const obstacleRects = Object.values(nodeBoundsMap);
    const projectedEdges: ProjectedEdge[] = [];

    for (const rel of activeDiagram.relations) {
      const source =
        'node' in rel.from.at
          ? rel.from.at.node
          : 'boundary' in rel.from.at
            ? rel.from.at.boundary
            : rel.from.at.vertex;
      const target =
        'node' in rel.to.at
          ? rel.to.at.node
          : 'boundary' in rel.to.at
            ? rel.to.at.boundary
            : rel.to.at.vertex;

      const routeEntry = routes?.[rel.id];
      const pts = routeEntry && routeEntry.ok ? routeEntry.value : [];
      const bestLabel = findBestLabelPosition(pts, obstacleRects);
      const label =
        rel.kind === 'segment' || rel.kind === 'dataFlow'
          ? (conceptNames.get(rel.concept) ?? '')
          : rel.label;

      projectedEdges.push({
        id: rel.id,
        type: 'caseEdge',
        source,
        sourceHandle: portHandleForEnd.get(rel.from.id) ?? 'right',
        target,
        targetHandle: portHandleForEnd.get(rel.to.id) ?? 'left',
        selected: selectedEntityId === rel.id,
        zIndex: 5,
        data: {
          label,
          points: pts,
          labelAnchor: bestLabel.anchor,
          dashed: rel.kind === 'relational',
          showArrowhead: rel.kind !== 'relational',
          doubleArrowhead: rel.kind === 'objectFlow',
          tunnelFrom:
            rel.from.tunnelBelow && 'node' in rel.from.at ? rel.from.at.side : null,
          tunnelTo:
            rel.to.tunnelBelow && 'node' in rel.to.at ? rel.to.at.side : null,
          hasError: diagErrors.has(rel.id),
          hasWarning: diagWarnings.has(rel.id),
          isSelected: selectedEntityId === rel.id,
        },
      });
    }

    return {
      nodes: projectedNodes,
      edges: projectedEdges,
      sheetWidth: maxW,
      sheetHeight: maxH,
    };
  }, [
    activeDiagram,
    diagnostics,
    document.meta.title,
    document.presentation,
    document.revision,
    model,
    page,
    routes,
    selectedEntityId,
    showFrame,
  ]);

  useEffect(() => {
    if (!reactFlow.viewportInitialized) return;
    const request = focusRequest?.diagramId === activeDiagram.id ? focusRequest : null;
    const shouldFocus = request && request !== handledFocus.current;
    if (!shouldFocus && fittedDiagram.current === activeDiagram.id) return;
    const frame = requestAnimationFrame(() => {
      fittedDiagram.current = activeDiagram.id;
      if (shouldFocus) {
        const node = nodes.find((item) => item.id === request.subject);
        const edge = edges.find((item) => item.id === request.subject);
        const center = node ? {
          x: node.position.x + (node.width ?? 0) / 2,
          y: node.position.y + (node.height ?? 0) / 2,
        } : edge?.data?.labelAnchor;
        if (center) {
          handledFocus.current = request;
          void reactFlow.setCenter(center.x, center.y, { zoom: Math.max(reactFlow.getZoom(), 0.9) });
          return;
        }
      }
      void reactFlow.fitBounds({ x: 0, y: 0, width: sheetWidth, height: sheetHeight }, { padding: 0.08 });
    });
    return () => cancelAnimationFrame(frame);
  }, [activeDiagram.id, edges, focusRequest, nodes, reactFlow, sheetWidth, sheetHeight]);

  useEffect(() => {
    clearConnectionStart(null);
  }, [activeDiagram.id, activeTool, clearConnectionStart, readOnly]);

  const handleNodeDragStop = useCallback(
    (_event: unknown, dragged: ProjectedCanvasNode) => {
      if (dragged.type === 'caseSheet') return;
      if (dragged.type === 'caseBoundary') {
        const b = dragged.data.boundary;
        const pageBounds = document.presentation.pages[activeDiagram.id]?.bounds ?? {
          x: 0,
          y: 0,
          width: 1020,
          height: 640,
        };
        const rawX = Math.round(dragged.position.x + 16);
        const rawY = Math.round(dragged.position.y + 12);
        const clamped: Point =
          b.side === 'left'
            ? { x: 24, y: Math.max(106, Math.min(pageBounds.height - 72, rawY)) }
            : b.side === 'right'
              ? { x: pageBounds.width - 24, y: Math.max(106, Math.min(pageBounds.height - 72, rawY)) }
              : b.side === 'top'
                ? { x: Math.max(48, Math.min(pageBounds.width - 48, rawX)), y: 108 }
                : { x: Math.max(48, Math.min(pageBounds.width - 48, rawX)), y: pageBounds.height - 68 };
        onCommitAnchorMove(b.id, clamped);
        return;
      }
      if (dragged.type === 'caseVertex') {
        onCommitAnchorMove(dragged.data.vertexId, {
          x: Math.round(dragged.position.x + 8),
          y: Math.round(dragged.position.y + 8),
        });
        return;
      }

      const prevBounds = document.presentation.nodes[dragged.id as NodeId]?.bounds ?? {
        x: dragged.position.x,
        y: dragged.position.y,
        width: 186,
        height: 92,
      };
      const candidate: Rect = {
        x: Math.round(dragged.position.x),
        y: Math.round(dragged.position.y),
        width: prevBounds.width,
        height: prevBounds.height,
      };

      const collides = activeDiagram.nodes.some((other) => {
        if (other.id === dragged.id) return false;
        const otherRect = document.presentation.nodes[other.id]?.bounds;
        return otherRect ? rectsOverlap(candidate, otherRect, 6) : false;
      });

      if (collides) {
        onOverlapRevert();
        reactFlow.setNodes((curNodes) =>
          curNodes.map((n) =>
            n.id === dragged.id ? { ...n, position: { x: prevBounds.x, y: prevBounds.y } } : n,
          ),
        );
        return;
      }
      onCommitNodeMove(dragged.id as NodeId, candidate);
    },
    [
      activeDiagram.id,
      activeDiagram.nodes,
      document.presentation.nodes,
      document.presentation.pages,
      onCommitAnchorMove,
      onCommitNodeMove,
      onOverlapRevert,
      reactFlow,
    ],
  );

  const handleNodeDoubleClick = useCallback(
    (_event: unknown, node: ProjectedCanvasNode) => {
      if (node.type !== 'caseNode' || !model) return;
      const dec = model.decompositions.find((d) => d.parentNode === node.id);
      if (dec) {
        onOpenDiagram(dec.child);
      }
    },
    [model, onOpenDiagram],
  );

  const handleConnect = useCallback(
    (connection: Connection) => {
      if (readOnly || !connection.source || !connection.target) return;
      const fromAt = parseEndpointFromHandle(
        connection.source,
        connection.sourceHandle,
        activeDiagram,
      );
      const toAt = parseEndpointFromHandle(
        connection.target,
        connection.targetHandle,
        activeDiagram,
      );
      onPermissiveConnect(fromAt, toAt);
    },
    [activeDiagram, onPermissiveConnect, readOnly],
  );

  const handlePaneClick = useCallback(
    (event: React.MouseEvent) => {
      if (!readOnly && activeTool !== 'select' && activeTool !== 'connect') {
        const flowPos = reactFlow.screenToFlowPosition({
          x: event.clientX,
          y: event.clientY,
        });
        onPlaceToolAt({ x: Math.round(flowPos.x), y: Math.round(flowPos.y) });
        return;
      }
      onSelectEntity(null);
    },
    [activeTool, onPlaceToolAt, onSelectEntity, reactFlow, readOnly],
  );

  return (
    <div data-testid="canvas-root" data-tool={activeTool} className="workbench-canvas relative h-full w-full">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        edgeTypes={EDGE_TYPES}
        connectionMode={ConnectionMode.Loose}
        connectOnClick={activeTool === 'connect' && !readOnly}
        nodesConnectable={!readOnly}
        nodesDraggable={!readOnly && activeTool === 'select'}
        zoomOnDoubleClick={false}
        deleteKeyCode={null}
        snapToGrid
        snapGrid={[12, 12]}
        minZoom={0.15}
        maxZoom={2.5}
        isValidConnection={() => true}
        onNodeClick={(_evt, node) => {
          if (node.type !== 'caseSheet') onSelectEntity(node.id as EntityId);
        }}
        onNodeDoubleClick={handleNodeDoubleClick}
        onEdgeClick={(_evt, edge) => onSelectEntity(edge.id as EntityId)}
        onPaneClick={handlePaneClick}
        onNodeDragStop={handleNodeDragStop}
        onConnect={handleConnect}
        ariaLabelConfig={{
          'controls.ariaLabel': 'Масштаб диаграммы',
          'controls.zoomIn.ariaLabel': WORKBENCH_COPY_RU.toolbar.zoomIn,
          'controls.zoomOut.ariaLabel': WORKBENCH_COPY_RU.toolbar.zoomOut,
          'controls.fitView.ariaLabel': WORKBENCH_COPY_RU.toolbar.fit,
          'node.a11yDescription.default': 'Нажмите Enter, чтобы выделить узел.',
          'node.a11yDescription.keyboardDisabled': 'Нажмите Enter, чтобы выделить узел.',
          'edge.a11yDescription.default': 'Нажмите Enter, чтобы выделить связь.',
        }}
      >
        <Controls position="bottom-right" showInteractive={false} />
      </ReactFlow>
    </div>
  );
}

export function DiagramCanvas(props: DiagramCanvasProps) {
  return (
    <ReactFlowProvider>
      <InnerDiagramCanvas {...props} />
    </ReactFlowProvider>
  );
}
