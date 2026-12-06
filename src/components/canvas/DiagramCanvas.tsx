'use client';

import '@xyflow/react/dist/style.css';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BaseEdge,
  ConnectionMode,
  Controls,
  EdgeLabelRenderer,
  Handle,
  NodeResizer,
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
  computeMinSizeForPorts,
  computeSideHandleFractions,
  findBestLabelPosition,
  rectsOverlap,
} from '@/core/layout/bounds';
import {
  DEFAULT_MODEL_DISPLAY_OPTIONS,
  type ModelDisplayOptions,
  type TunnelDialogTarget,
  type ZoomRequest,
} from '@/components/workbench/bpwin/types';
import {
  KIT_DEFAULT_PAGE,
  KIT_FOOTER_HEIGHT,
  KIT_FOOTER_NODE_WIDTH,
  KIT_FOOTER_NUMBER_WIDTH,
  KIT_HEADER_CONTEXT_WIDTH,
  KIT_HEADER_HEIGHT,
  KIT_HEADER_READER_WIDTH,
  KIT_HEADER_STATUS_WIDTH,
  KIT_HEADER_USED_WIDTH,
  KIT_WORK_BOTTOM_PAD,
  KIT_WORK_TOP,
} from '@/core/layout/kit-frame';
import { defaultNodeSize, snapToGrid } from '@/core/layout/placement';
import { isSynchronousJunction, junctionSymbolText } from '@/core/generators/scene';
import {
  deriveDisplayCodes,
  type Boundary,
  type BoundaryId,
  type Decomposition,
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
  type RelationId,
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
  readonly readOnly: boolean;
  readonly showConnectHints: boolean;
  readonly showShadow: boolean;
  readonly showLeafCorner: boolean;
  readonly minWidth: number;
  readonly minHeight: number;
  readonly onResizeCommit: (nodeId: NodeId, nextBounds: Rect) => void;
}

interface CaseBoundaryData extends Record<string, unknown> {
  readonly boundary: Boundary;
  readonly icomCode: string;
  readonly label: string;
  readonly showArrowName: boolean;
  readonly showTunnel: boolean;
  readonly isUnresolved: boolean;
  readonly isSelected: boolean;
  readonly onRenameBoundary: (boundaryId: BoundaryId) => void;
}

interface CaseVertexData extends Record<string, unknown> {
  readonly vertexId: VertexId;
  readonly kind: 'branch' | 'join';
  readonly isSelected: boolean;
}

interface CaseEdgeData extends Record<string, unknown> {
  readonly relationId: RelationId;
  readonly fromEndId: EndId;
  readonly toEndId: EndId;
  readonly fromOrder: number;
  readonly toOrder: number;
  readonly label: string;
  readonly points: readonly Point[];
  readonly manualWaypoints: readonly Point[];
  readonly labelAnchor: Point;
  readonly dashed: boolean;
  readonly showArrowhead: boolean;
  readonly doubleArrowhead: boolean;
  readonly tunnelFrom: Side | null;
  readonly tunnelTo: Side | null;
  readonly isUnroutable: boolean;
  readonly hasError: boolean;
  readonly hasWarning: boolean;
  readonly isSelected: boolean;
  readonly readOnly: boolean;
  readonly onSelectEdge: (entityId: EntityId) => void;
  readonly onInlineRenameEdge: (relationId: RelationId) => void;
  readonly onCommitLabelAt: (relationId: RelationId, point: Point) => void;
  readonly onCommitWaypoints: (relationId: RelationId, waypoints: readonly Point[]) => void;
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
          <div
            style={{
              height: `${KIT_HEADER_HEIGHT}px`,
              gridTemplateColumns: `${KIT_HEADER_USED_WIDTH}px 1fr ${KIT_HEADER_STATUS_WIDTH}px ${KIT_HEADER_READER_WIDTH}px ${KIT_HEADER_CONTEXT_WIDTH}px`,
            }}
            className="grid shrink-0 border-b-[1.5px] border-slate-900 bg-[#FAF8F1] text-[10px] leading-tight text-slate-900"
          >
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
              <div className="flex items-center gap-1 font-mono text-[9px] tracking-wider text-slate-600">
                <span>{isEn ? 'NOTES:' : 'ПРИМ.:'}</span>
                {Array.from({ length: 10 }, (_, i) => i + 1).map((num) => {
                  const active = frame?.notes?.includes(String(num)) ?? false;
                  return (
                    <span
                      key={num}
                      className={
                        active
                          ? 'inline-flex h-3.5 min-w-3.5 items-center justify-center rounded-full border border-slate-900 bg-slate-900 px-0.5 text-[8.5px] font-bold text-white'
                          : ''
                      }
                    >
                      {num}
                    </span>
                  );
                })}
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
                {purpose.trim() && <div>{isEn ? 'PURPOSE: ' : 'Цель: '}{purpose}</div>}
                {viewpoint.trim() && <div>{isEn ? 'VIEWPOINT: ' : 'Точка зрения: '}{viewpoint}</div>}
              </div>
            )}
          </div>

          {/* Classic BPwin 3-Column KIT Footer */}
          <div
            style={{
              height: `${KIT_FOOTER_HEIGHT}px`,
              gridTemplateColumns: `${KIT_FOOTER_NODE_WIDTH}px 1fr ${KIT_FOOTER_NUMBER_WIDTH}px`,
            }}
            className="grid shrink-0 border-t-[1.5px] border-slate-900 bg-[#FAF8F1] text-slate-900"
          >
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
    readOnly,
    showConnectHints,
    minWidth,
    minHeight,
    onResizeCommit,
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

  const sideHint = (side: Side): string => {
    if (domainNode.kind !== 'activity') return '';
    return side === 'left' ? 'I' : side === 'top' ? 'C' : side === 'right' ? 'O' : 'M';
  };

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
      {showConnectHints && domainNode.kind === 'activity' && (
        <>
          <span className="pointer-events-none absolute top-1/2 -left-4 -translate-y-1/2 font-mono text-[9px] font-bold text-[#2563EB]">
            {sideHint('left')}
          </span>
          <span className="pointer-events-none -top-4 left-1/2 -translate-x-1/2 absolute font-mono text-[9px] font-bold text-[#2563EB]">
            {sideHint('top')}
          </span>
          <span className="pointer-events-none top-1/2 -right-4 -translate-y-1/2 absolute font-mono text-[9px] font-bold text-[#2563EB]">
            {sideHint('right')}
          </span>
          <span className="pointer-events-none -bottom-4 left-1/2 -translate-x-1/2 absolute font-mono text-[9px] font-bold text-[#2563EB]">
            {sideHint('bottom')}
          </span>
        </>
      )}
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

  const renderResizer = () =>
    domainNode.kind !== 'junction' ? (
      <NodeResizer
        isVisible={isSelected && !readOnly}
        minWidth={minWidth}
        minHeight={minHeight}
        color="#2563EB"
        handleClassName="!h-2 !w-2 !rounded-[2px] !border-[#2563EB] !bg-white"
        onResizeEnd={(_evt, params) => {
          onResizeCommit(domainNode.id, {
            x: Math.round(params.x),
            y: Math.round(params.y),
            width: Math.round(params.width),
            height: Math.round(params.height),
          });
        }}
      />
    ) : null;

  if (domainNode.kind === 'junction') {
    return (
      <div
        data-testid={`canvas-node-${domainNode.id}`}
        className={`group relative flex h-full w-full items-center justify-center rounded-[2px] border-[1.6px] bg-white ${data.showShadow ? 'shadow-[3px_3px_0_#CBD5E1]' : ''} ${outlineColor} ${ringClass}`}
      >
        {renderHandles()}
        <JunctionGlyph op={domainNode.op} />
        {code && (
          <span className="pointer-events-none absolute -bottom-4 -right-5 font-mono text-[11px] font-bold text-slate-900">
            {code}
          </span>
        )}
      </div>
    );
  }

  if (domainNode.kind === 'store') {
    return (
      <div
        data-testid={`canvas-node-${domainNode.id}`}
        className={`group relative flex h-full w-full items-stretch border-y-[1.6px] border-l-[1.6px] border-r-0 bg-white ${data.showShadow ? 'shadow-[3px_3px_0_#CBD5E1]' : ''} ${outlineColor} ${ringClass}`}
      >
        {renderResizer()}
        {renderHandles()}
        {isDuplicateActor && <div className="w-1 shrink-0 border-r border-slate-700" />}
        <div className="flex w-7 shrink-0 items-center justify-center border-r border-slate-800 font-mono text-[11px] font-semibold text-slate-900">
          {code}
        </div>
        <div className="flex flex-1 items-center justify-center gap-1 overflow-hidden px-2.5 py-1 text-center">
          <span className="break-words text-xs font-medium leading-snug text-slate-900">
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
        className={`group relative flex h-full w-full flex-col justify-center overflow-hidden border-t-[3.5px] border-l-[3.5px] border-r border-b bg-white px-2.5 py-2 ${data.showShadow ? 'shadow-[2px_2px_0_#CBD5E1]' : ''} ${
          hasError
            ? 'border-red-600'
            : hasWarning
              ? 'border-amber-500'
              : isSelected
                ? 'border-[#2563EB]'
                : 'border-slate-900'
        } ${ringClass}`}
      >
        {renderResizer()}
        {renderHandles()}
        <span className="absolute top-1 left-1.5 font-mono text-[10px] font-semibold text-slate-700">
          {code}
        </span>
        <span className="break-words text-center text-xs font-medium leading-snug text-slate-900">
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
        className={`group relative flex h-full w-full flex-col overflow-hidden rounded-[12px] border-[1.6px] bg-white ${data.showShadow ? 'shadow-[3px_3px_0_#CBD5E1]' : ''} ${outlineColor} ${ringClass}`}
      >
        {renderResizer()}
        {renderHandles()}
        <div className="flex h-4 shrink-0 items-center justify-between border-b border-slate-800 px-2">
          <span className="font-mono text-[9.5px] text-slate-500">
            {isDecomposed ? '▼' : ''}
          </span>
          <span className="font-mono text-[10px] font-semibold text-slate-900">{code}</span>
        </div>
        <div className="flex flex-1 items-center justify-center overflow-hidden px-2.5 py-1 text-center">
          <span className="break-words text-xs font-medium leading-snug text-slate-900">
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
        className={`group relative flex h-full w-full flex-col justify-between overflow-hidden rounded-[1px] border-[1.6px] bg-white ${data.showShadow ? 'shadow-[3px_3px_0_#CBD5E1]' : ''} ${outlineColor} ${ringClass}`}
      >
        {renderResizer()}
        {renderHandles()}
        <div className="flex flex-1 items-center justify-center overflow-hidden px-2.5 py-1 text-center">
          <span className="break-words text-xs font-medium leading-snug text-slate-900">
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
        className={`group relative flex h-full w-full flex-col justify-between overflow-hidden rounded-[1px] border-[1.6px] bg-white ${data.showShadow ? 'shadow-[2px_2px_0_#CBD5E1]' : ''} ${outlineColor} ${ringClass}`}
      >
        {renderResizer()}
        {renderHandles()}
        <div className="flex flex-1 items-center border-l-4 border-double border-slate-900 px-2.5 py-1">
          <span className="break-words text-xs font-medium leading-snug text-slate-900">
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
      className={`group relative flex h-full w-full items-center justify-center rounded-[1px] border-[1.6px] bg-white px-3 py-2 text-center text-slate-900 transition ${data.showShadow ? 'shadow-[4px_4px_0_#CBD5E1]' : ''} ${outlineColor} ${ringClass}`}
    >
      {renderResizer()}
      {renderHandles()}

      {!isDecomposed && data.showLeafCorner && (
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

      <span className="break-words text-xs font-medium leading-snug">{label}</span>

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

// Clean BPwin margin ICOM anchor (e.g. I1, (I1), [I1]) with subtle stream caption
const CaseBoundaryRenderer = memo(function CaseBoundaryRenderer({
  data,
}: NodeProps<ProjectedBoundaryNode>) {
  const { boundary, icomCode, label, showArrowName, showTunnel, isUnresolved, isSelected, onRenameBoundary } = data;
  const codeText = icomCode || (boundary.side[0]?.toUpperCase() ?? '?');
  const captionPos =
    boundary.side === 'left'
      ? 'top-1/2 left-9 -translate-y-1/2'
      : boundary.side === 'right'
        ? 'top-1/2 right-9 -translate-y-1/2 text-right'
        : boundary.side === 'top'
          ? 'top-6 left-1/2 -translate-x-1/2 text-center'
          : 'bottom-6 left-1/2 -translate-x-1/2 text-center';

  return (
    <div
      data-testid={`canvas-boundary-${boundary.id}`}
      title={`${codeText}: ${label}`}
      onDoubleClick={(event) => {
        event.stopPropagation();
        onRenameBoundary(boundary.id);
      }}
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
        data-testid={`canvas-port-${boundary.id}-boundary`}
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
      {showTunnel && boundary.tunnelAbove ? `(${codeText})` : isUnresolved ? `[${codeText}]` : codeText}
      {showArrowName && label && (
        <span
          className={`pointer-events-none absolute max-w-[110px] truncate rounded bg-[#FAF8F1]/85 px-1 font-sans text-[9.5px] font-normal text-slate-600 ${captionPos}`}
        >
          {label}
        </span>
      )}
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
        data-testid={`canvas-port-${data.vertexId}-vertex`}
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
  const reactFlow = useReactFlow();
  const [dragLabelPos, setDragLabelPos] = useState<Point | null>(null);
  const [dragWaypoint, setDragWaypoint] = useState<{ index: number; pt: Point } | null>(null);

  const points = useMemo(
    () =>
      data && data.points.length >= 2
        ? data.points
        : [
            { x: sourceX, y: sourceY },
            { x: targetX, y: targetY },
          ],
    [data, sourceX, sourceY, targetX, targetY],
  );

  const pathD = pointsToRoundedSvg(points, 6);
  const baseLabelAnchor = data?.labelAnchor ?? {
    x: (sourceX + targetX) / 2,
    y: (sourceY + targetY) / 2 - 10,
  };
  const labelAnchor = dragLabelPos ?? baseLabelAnchor;

  const strokeColor = data?.hasError || data?.isUnroutable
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

  const editableWaypoints: readonly Point[] = useMemo(() => {
    if (!data?.isSelected || data.readOnly) return [];
    if (data.manualWaypoints.length > 0) return data.manualWaypoints;
    if (points.length >= 3) {
      const midIdx = Math.floor(points.length / 2);
      const a = points[midIdx - 1]!;
      const b = points[midIdx]!;
      return [{ x: Math.round((a.x + b.x) / 2), y: Math.round((a.y + b.y) / 2) }];
    }
    return [{ x: Math.round((sourceX + targetX) / 2), y: Math.round((sourceY + targetY) / 2) }];
  }, [data?.isSelected, data?.manualWaypoints, data?.readOnly, points, sourceX, sourceY, targetX, targetY]);

  return (
    <>
      <BaseEdge
        id={id}
        path={pathD}
        style={{
          stroke: strokeColor,
          strokeWidth: data?.isSelected || data?.hasError ? 2 : 1.4,
          strokeDasharray: data?.dashed || data?.isUnroutable ? '6 4' : undefined,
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
            onClick={(event) => {
              event.stopPropagation();
              data.onSelectEdge(id as EntityId);
            }}
            onDoubleClick={(event) => {
              event.stopPropagation();
              if (!data.readOnly) data.onInlineRenameEdge(data.relationId);
            }}
            onPointerDown={(downEvent) => {
              if (!data.isSelected || data.readOnly || downEvent.button !== 0) return;
              downEvent.stopPropagation();
              const startX = downEvent.clientX;
              const startY = downEvent.clientY;
              const zoom = Math.max(0.15, reactFlow.getZoom());
              let moved = false;
              let latest = baseLabelAnchor;
              const onMove = (moveEvt: PointerEvent) => {
                const dx = (moveEvt.clientX - startX) / zoom;
                const dy = (moveEvt.clientY - startY) / zoom;
                if (Math.hypot(dx, dy) > 3) moved = true;
                if (moved) {
                  latest = {
                    x: Math.round(baseLabelAnchor.x + dx),
                    y: Math.round(baseLabelAnchor.y + dy),
                  };
                  setDragLabelPos(latest);
                }
              };
              const onUp = () => {
                window.removeEventListener('pointermove', onMove);
                window.removeEventListener('pointerup', onUp);
                setDragLabelPos(null);
                if (moved) {
                  data.onCommitLabelAt(data.relationId, latest);
                }
              };
              window.addEventListener('pointermove', onMove);
              window.addEventListener('pointerup', onUp);
            }}
            className={`pointer-events-auto absolute max-w-[180px] whitespace-normal rounded px-1 py-0 text-center text-[10.5px] leading-tight ${
              data.isSelected && !data.readOnly ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
            } ${
              data.hasError || data.isUnroutable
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
      {data?.isSelected && !data.readOnly && (
        <EdgeLabelRenderer>
          {editableWaypoints.map((wp, wpIdx) => {
            const pos = dragWaypoint && dragWaypoint.index === wpIdx ? dragWaypoint.pt : wp;
            return (
              <button
                key={`${id}-wp-${wpIdx}`}
                type="button"
                aria-label="Перетащить точку изгиба стрелки"
                title="Перетащите для изменения маршрута"
                data-testid={`canvas-waypoint-${id}-${wpIdx}`}
                style={{
                  transform: `translate(-50%, -50%) translate(${Math.round(pos.x)}px, ${Math.round(pos.y)}px)`,
                }}
                onPointerDown={(downEvent) => {
                  downEvent.stopPropagation();
                  let latest = wp;
                  const onMove = (moveEvt: PointerEvent) => {
                    const flowPt = reactFlow.screenToFlowPosition({
                      x: moveEvt.clientX,
                      y: moveEvt.clientY,
                    });
                    latest = {
                      x: snapToGrid(Math.round(flowPt.x), 12),
                      y: snapToGrid(Math.round(flowPt.y), 12),
                    };
                    setDragWaypoint({ index: wpIdx, pt: latest });
                  };
                  const onUp = () => {
                    window.removeEventListener('pointermove', onMove);
                    window.removeEventListener('pointerup', onUp);
                    setDragWaypoint(null);
                    const nextList = [...editableWaypoints];
                    nextList[wpIdx] = latest;
                    data.onCommitWaypoints(data.relationId, nextList);
                  };
                  window.addEventListener('pointermove', onMove);
                  window.addEventListener('pointerup', onUp);
                }}
                className="pointer-events-auto absolute h-3 w-3 cursor-move rounded-full border-[1.5px] border-white bg-[#2563EB] shadow hover:scale-125"
              />
            );
          })}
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

export interface InlineRenameTarget {
  readonly kind: 'node' | 'relation' | 'boundary';
  readonly id: EntityId;
  readonly initialText: string;
  readonly flowAnchor: Point;
}

export interface CanvasContextMenuState {
  readonly x: number;
  readonly y: number;
  readonly flowPoint: Point;
  readonly target:
    | { readonly kind: 'pane' }
    | { readonly kind: 'node'; readonly node: DomainNode }
    | { readonly kind: 'edge'; readonly relationId: RelationId }
    | { readonly kind: 'boundary'; readonly boundaryId: BoundaryId };
}

export interface DiagramCanvasProps {
  readonly document: ProjectDocument;
  readonly activeDiagram: Diagram;
  readonly routes: RoutePaths | undefined;
  readonly diagnostics: readonly Diagnostic[];
  readonly selectedEntityId: EntityId | null;
  readonly selectedEntityIds: readonly EntityId[];
  readonly activeTool: CanvasTool;
  readonly readOnly: boolean;
  readonly focusRequest: { diagramId: DiagramId; subject: EntityId } | null;
  readonly onSelectEntity: (entityId: EntityId | null) => void;
  readonly onSelectEntities: (entityIds: readonly EntityId[]) => void;
  readonly onCommitNodeMove: (nodeId: NodeId, nextBounds: Rect) => void;
  readonly onCommitNodesMove: (bounds: Record<NodeId, Rect>) => void;
  readonly onCommitAnchorMove: (anchorId: BoundaryId | VertexId, point: Point) => void;
  readonly onOverlapRevert: () => void;
  readonly onOpenDiagram: (diagramId: DiagramId) => void;
  readonly onPlaceToolAt: (point: Point) => void;
  readonly onPermissiveConnect: (source: Endpoint, target: Endpoint) => void;
  readonly onReconnectEnd: (endId: EndId, nextAt: Endpoint, order: number) => void;
  readonly onCommitEdgeWaypoints: (relationId: RelationId, waypoints: readonly Point[]) => void;
  readonly onCommitEdgeLabelAt: (relationId: RelationId, labelAt: Point | null) => void;
  readonly onInlineRename: (
    target: { readonly kind: 'node' | 'relation' | 'boundary'; readonly id: EntityId },
    nextName: string,
  ) => void;
  readonly onTogglePinNode: (nodeId: NodeId, pinned: boolean) => void;
  readonly onDeleteSelectionIds: (entityIds: readonly EntityId[]) => void;
  readonly onDecomposeNode: (node: DomainNode, policy: Decomposition['policy']) => void;
  readonly onCreateBoundaryAt: (point: Point) => void;
  readonly onAutoLayout?: (() => void) | undefined;
  readonly onSetTunnelEnd: (endId: EndId, tunnelBelow: boolean) => void;
  readonly onSetTunnelBoundary: (boundaryId: BoundaryId, tunnelAbove: boolean) => void;
  readonly displayOptions?: ModelDisplayOptions | undefined;
  readonly zoomRequest?: ZoomRequest | null | undefined;
  readonly onZoomChange?: ((percent: number) => void) | undefined;
  readonly onOpenObjectProperties?: ((entityId: EntityId) => void) | undefined;
  readonly onOpenDecomposeWizard?: ((node: DomainNode) => void) | undefined;
  readonly onOpenTunnelDialog?: ((target: TunnelDialogTarget) => void) | undefined;
  readonly onCopySelection?: (() => void) | undefined;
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

function findNearbyNonOverlappingRect(
  candidate: Rect,
  otherRects: readonly Rect[],
): Rect | null {
  const clamped: Rect = {
    ...candidate,
    x: Math.max(44, candidate.x),
    y: Math.max(KIT_WORK_TOP, candidate.y),
  };
  if (!otherRects.some((r) => rectsOverlap(clamped, r, 6))) {
    return clamped;
  }
  const step = 12;
  for (let radius = 1; radius <= 4; radius += 1) {
    for (let dx = -radius; dx <= radius; dx += 1) {
      for (let dy = -radius; dy <= radius; dy += 1) {
        if (Math.abs(dx) !== radius && Math.abs(dy) !== radius) continue;
        const shifted: Rect = {
          ...clamped,
          x: Math.max(44, clamped.x + dx * step),
          y: Math.max(KIT_WORK_TOP, clamped.y + dy * step),
        };
        if (!otherRects.some((r) => rectsOverlap(shifted, r, 6))) {
          return shifted;
        }
      }
    }
  }
  return null;
}

function InnerDiagramCanvas({
  document,
  activeDiagram,
  routes,
  diagnostics,
  selectedEntityId,
  selectedEntityIds,
  activeTool,
  readOnly,
  focusRequest,
  onSelectEntity,
  onSelectEntities,
  onCommitNodeMove,
  onCommitNodesMove,
  onCommitAnchorMove,
  onOverlapRevert,
  onOpenDiagram,
  onPlaceToolAt,
  onPermissiveConnect,
  onReconnectEnd,
  onCommitEdgeWaypoints,
  onCommitEdgeLabelAt,
  onInlineRename,
  onTogglePinNode,
  onDeleteSelectionIds,
  onDecomposeNode,
  onCreateBoundaryAt,
  onAutoLayout,
  onSetTunnelEnd,
  onSetTunnelBoundary,
  displayOptions,
  zoomRequest,
  onZoomChange,
  onOpenObjectProperties,
  onOpenDecomposeWizard,
  onOpenTunnelDialog,
  onCopySelection,
}: DiagramCanvasProps) {
  const disp = displayOptions ?? DEFAULT_MODEL_DISPLAY_OPTIONS;
  const reactFlow = useReactFlow();
  const clearConnectionStart = useOptionsStore((state) => state.updateConnectionClickStart);
  const fittedDiagram = useRef<DiagramId | null>(null);
  const handledFocus = useRef<DiagramCanvasProps['focusRequest']>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [inlineRename, setInlineRename] = useState<InlineRenameTarget | null>(null);
  const [inlineDraft, setInlineDraft] = useState('');
  const [contextMenu, setContextMenu] = useState<CanvasContextMenuState | null>(null);

  const model = document.models[0];
  const page = document.presentation.pages[activeDiagram.id];
  const showFrame = page?.showFrame ?? true;

  const selectedSet = useMemo(() => {
    const set = new Set<EntityId>(selectedEntityIds);
    if (selectedEntityId) set.add(selectedEntityId);
    return set;
  }, [selectedEntityId, selectedEntityIds]);

  const startInlineRename = useCallback((target: InlineRenameTarget) => {
    if (readOnly) return;
    setContextMenu(null);
    setInlineRename(target);
    setInlineDraft(target.initialText);
  }, [readOnly]);

  const commitInlineRename = useCallback(() => {
    if (!inlineRename) return;
    const trimmed = inlineDraft.trim();
    if (trimmed && trimmed !== inlineRename.initialText) {
      onInlineRename({ kind: inlineRename.kind, id: inlineRename.id }, trimmed);
    }
    setInlineRename(null);
  }, [inlineDraft, inlineRename, onInlineRename]);

  const handleResizeNodeCommit = useCallback(
    (nodeId: NodeId, nextBounds: Rect) => {
      const clamped: Rect = {
        ...nextBounds,
        x: Math.max(44, nextBounds.x),
        y: Math.max(KIT_WORK_TOP, nextBounds.y),
      };
      const otherRects = activeDiagram.nodes
        .filter((n) => n.id !== nodeId)
        .map((n) => document.presentation.nodes[n.id]?.bounds)
        .filter((r): r is Rect => Boolean(r));
      if (otherRects.some((r) => rectsOverlap(clamped, r, 4))) {
        onOverlapRevert();
        return;
      }
      onCommitNodeMove(nodeId, clamped);
    },
    [activeDiagram.nodes, document.presentation.nodes, onCommitNodeMove, onOverlapRevert],
  );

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

    const basePageBounds = page?.bounds ?? KIT_DEFAULT_PAGE;
    let maxW = basePageBounds.width;
    let maxH = basePageBounds.height;

    const nodeBoundsMap: Record<NodeId, Rect> = {};
    for (const n of activeDiagram.nodes) {
      const pres = document.presentation.nodes[n.id];
      const b = pres?.bounds ?? { x: 140, y: 140, width: 186, height: 92 };
      nodeBoundsMap[n.id] = b;
      if (b.x + b.width + 80 > maxW) maxW = b.x + b.width + 80;
      if (b.y + b.height + KIT_WORK_BOTTOM_PAD + 14 > maxH) {
        maxH = b.y + b.height + KIT_WORK_BOTTOM_PAD + 14;
      }
    }

    const handleFractions = computeSideHandleFractions(
      activeDiagram,
      nodeBoundsMap,
      document.presentation.endOffsets,
    );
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

      const baseMin = defaultNodeSize(node.kind);
      const minSize = computeMinSizeForPorts(activeDiagram, node.id, {
        width: Math.min(baseMin.width, 128),
        height: Math.min(baseMin.height, 56),
      });

      const rawCode = codes?.nodeCodes.get(node.id) ?? '';
      const visibleCode =
        node.kind === 'store'
          ? disp.showStoreNumbers
            ? rawCode
            : ''
          : node.kind === 'external'
            ? disp.showExternalNumbers
              ? rawCode
              : ''
            : disp.showActivityNumbers
              ? rawCode
              : '';

      projectedNodes.push({
        id: node.id,
        type: 'caseNode',
        ariaLabel: label,
        position: { x: bounds.x, y: bounds.y },
        width: bounds.width,
        height: bounds.height,
        selected: selectedSet.has(node.id),
        zIndex: 10,
        data: {
          domainNode: node,
          label,
          code: visibleCode,
          isDecomposed: decomposedByNode.has(node.id),
          isDuplicateActor: codes?.duplicateActorNodes.has(node.id) ?? false,
          isPinned: pres?.pinned ?? false,
          targetLabel,
          ports: portsByNode.get(node.id) ?? [],
          hasError: diagErrors.has(node.id),
          hasWarning: diagWarnings.has(node.id),
          isSelected: selectedSet.has(node.id),
          readOnly,
          showConnectHints: activeTool === 'connect' && !readOnly,
          showShadow: disp.showShadows,
          showLeafCorner: disp.showLeafCorners,
          minWidth: minSize.width,
          minHeight: minSize.height,
          onResizeCommit: handleResizeNodeCommit,
        },
      });
    }

    for (const boundary of activeDiagram.boundaries) {
      const pt = document.presentation.anchors[boundary.id] ?? { x: 36, y: 160 };
      const bLabel = conceptNames.get(boundary.concept) ?? '';
      projectedNodes.push({
        id: boundary.id,
        type: 'caseBoundary',
        position: { x: pt.x - 16, y: pt.y - 12 },
        width: 32,
        height: 24,
        selected: selectedSet.has(boundary.id),
        zIndex: 12,
        data: {
          boundary,
          icomCode: disp.showIcomCodes ? (codes?.icomLabels.get(boundary.id) ?? '') : '',
          label: bLabel,
          showArrowName: disp.showArrowNames,
          showTunnel: disp.showTunnels,
          isUnresolved: unresolvedBoundaries.has(boundary.id) || diagWarnings.has(boundary.id),
          isSelected: selectedSet.has(boundary.id),
          onRenameBoundary: (bId) => {
            startInlineRename({
              kind: 'boundary',
              id: bId,
              initialText: bLabel,
              flowAnchor: pt,
            });
          },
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
          selected: selectedSet.has(v.id),
          zIndex: 12,
          data: {
            vertexId: v.id,
            kind: v.kind,
            isSelected: selectedSet.has(v.id),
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
    const placedLabelBoxes: Rect[] = [];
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
      const isUnroutable = Boolean(routeEntry && !routeEntry.ok);
      const pts = routeEntry && routeEntry.ok ? routeEntry.value : [];
      const relPres = document.presentation.relations[rel.id];
      const bestLabel = findBestLabelPosition(pts, obstacleRects, placedLabelBoxes);
      const labelAnchor = relPres?.labelAt ?? bestLabel.anchor;
      placedLabelBoxes.push({
        x: labelAnchor.x - 48,
        y: labelAnchor.y - 12,
        width: 96,
        height: 18,
      });
      const label = disp.showArrowNames
        ? rel.kind === 'segment' || rel.kind === 'dataFlow'
          ? (conceptNames.get(rel.concept) ?? '')
          : rel.label
        : '';

      projectedEdges.push({
        id: rel.id,
        type: 'caseEdge',
        source,
        sourceHandle: portHandleForEnd.get(rel.from.id) ?? 'right',
        target,
        targetHandle: portHandleForEnd.get(rel.to.id) ?? 'left',
        selected: selectedSet.has(rel.id),
        zIndex: 5,
        data: {
          relationId: rel.id,
          fromEndId: rel.from.id,
          toEndId: rel.to.id,
          fromOrder: rel.from.order,
          toOrder: rel.to.order,
          label,
          points: pts,
          manualWaypoints: relPres?.waypoints ?? [],
          labelAnchor,
          dashed: rel.kind === 'relational',
          showArrowhead: rel.kind !== 'relational',
          doubleArrowhead: rel.kind === 'objectFlow',
          tunnelFrom:
            disp.showTunnels && rel.from.tunnelBelow && 'node' in rel.from.at
              ? rel.from.at.side
              : null,
          tunnelTo:
            disp.showTunnels && rel.to.tunnelBelow && 'node' in rel.to.at ? rel.to.at.side : null,
          isUnroutable,
          hasError: diagErrors.has(rel.id),
          hasWarning: diagWarnings.has(rel.id),
          isSelected: selectedSet.has(rel.id),
          readOnly,
          onSelectEdge: onSelectEntity,
          onInlineRenameEdge: (relId) => {
            startInlineRename({
              kind: 'relation',
              id: relId,
              initialText: label,
              flowAnchor: labelAnchor,
            });
          },
          onCommitLabelAt: onCommitEdgeLabelAt,
          onCommitWaypoints: onCommitEdgeWaypoints,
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
    activeTool,
    diagnostics,
    disp,
    document.meta.title,
    document.presentation,
    document.revision,
    handleResizeNodeCommit,
    model,
    onCommitEdgeLabelAt,
    onCommitEdgeWaypoints,
    onSelectEntity,
    page,
    readOnly,
    routes,
    selectedSet,
    showFrame,
    startInlineRename,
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

  const handledZoomSeq = useRef<number>(0);
  useEffect(() => {
    if (!zoomRequest || zoomRequest.seq === handledZoomSeq.current || !reactFlow.viewportInitialized) {
      return;
    }
    handledZoomSeq.current = zoomRequest.seq;
    if (zoomRequest.kind === 'fitBorder' || zoomRequest.kind === 'fitSheet') {
      void reactFlow.fitBounds({ x: 0, y: 0, width: sheetWidth, height: sheetHeight }, { padding: 0.06, duration: 150 });
    } else if (zoomRequest.kind === 'fitDiagram') {
      void reactFlow.fitView({ padding: 0.14, duration: 150 });
    } else if (zoomRequest.kind === 'percent') {
      const z = Math.max(0.15, Math.min(2.5, zoomRequest.percent / 100));
      void reactFlow.zoomTo(z, { duration: 150 });
      onZoomChange?.(Math.round(z * 100));
    }
  }, [onZoomChange, reactFlow, sheetHeight, sheetWidth, zoomRequest]);

  useEffect(() => {
    clearConnectionStart(null);
  }, [activeDiagram.id, activeTool, clearConnectionStart, readOnly]);

  useEffect(() => {
    if (!contextMenu) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setContextMenu(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [contextMenu]);

  const commitSingleNodeDrop = useCallback(
    (dragged: ProjectedCaseNode) => {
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
      const otherRects = activeDiagram.nodes
        .filter((other) => other.id !== dragged.id)
        .map((other) => document.presentation.nodes[other.id]?.bounds)
        .filter((r): r is Rect => Boolean(r));

      const placed = findNearbyNonOverlappingRect(candidate, otherRects);
      if (!placed) {
        onOverlapRevert();
        reactFlow.setNodes((curNodes) =>
          curNodes.map((n) =>
            n.id === dragged.id ? { ...n, position: { x: prevBounds.x, y: prevBounds.y } } : n,
          ),
        );
        return;
      }
      onCommitNodeMove(dragged.id as NodeId, placed);
    },
    [activeDiagram.nodes, document.presentation.nodes, onCommitNodeMove, onOverlapRevert, reactFlow],
  );

  const handleNodeDragStop = useCallback(
    (_event: unknown, dragged: ProjectedCanvasNode) => {
      if (dragged.type === 'caseSheet') return;
      if (dragged.type === 'caseBoundary') {
        const b = dragged.data.boundary;
        const pageBounds = document.presentation.pages[activeDiagram.id]?.bounds ?? KIT_DEFAULT_PAGE;
        const rawX = Math.round(dragged.position.x + 16);
        const rawY = Math.round(dragged.position.y + 12);
        const clamped: Point =
          b.side === 'left'
            ? { x: 24, y: Math.max(KIT_WORK_TOP + 10, Math.min(pageBounds.height - KIT_WORK_BOTTOM_PAD - 10, rawY)) }
            : b.side === 'right'
              ? { x: pageBounds.width - 24, y: Math.max(KIT_WORK_TOP + 10, Math.min(pageBounds.height - KIT_WORK_BOTTOM_PAD - 10, rawY)) }
              : b.side === 'top'
                ? { x: Math.max(48, Math.min(pageBounds.width - 48, rawX)), y: KIT_WORK_TOP + 12 }
                : { x: Math.max(48, Math.min(pageBounds.width - 48, rawX)), y: pageBounds.height - KIT_WORK_BOTTOM_PAD };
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
      commitSingleNodeDrop(dragged);
    },
    [
      activeDiagram.id,
      commitSingleNodeDrop,
      document.presentation.pages,
      onCommitAnchorMove,
    ],
  );

  const handleSelectionDragStop = useCallback(
    (_event: unknown, draggedNodes: ProjectedCanvasNode[]) => {
      const movedCaseNodes = draggedNodes.filter(
        (n): n is ProjectedCaseNode => n.type === 'caseNode',
      );
      if (movedCaseNodes.length <= 1) return;

      const movedIds = new Set(movedCaseNodes.map((n) => n.id));
      const stationaryRects = activeDiagram.nodes
        .filter((n) => !movedIds.has(n.id))
        .map((n) => document.presentation.nodes[n.id]?.bounds)
        .filter((r): r is Rect => Boolean(r));

      const nextMap: Record<NodeId, Rect> = {};
      const accumulated = [...stationaryRects];
      for (const n of movedCaseNodes) {
        const prev = document.presentation.nodes[n.id as NodeId]?.bounds;
        if (!prev) continue;
        const cand: Rect = {
          x: Math.round(n.position.x),
          y: Math.round(n.position.y),
          width: prev.width,
          height: prev.height,
        };
        const placed = findNearbyNonOverlappingRect(cand, accumulated);
        if (!placed) {
          onOverlapRevert();
          return;
        }
        nextMap[n.id as NodeId] = placed;
        accumulated.push(placed);
      }
      onCommitNodesMove(nextMap);
    },
    [activeDiagram.nodes, document.presentation.nodes, onCommitNodesMove, onOverlapRevert],
  );

  const handleNodeDoubleClick = useCallback(
    (_event: unknown, node: ProjectedCanvasNode) => {
      if (node.type !== 'caseNode' || !model) return;
      const dec = model.decompositions.find((d) => d.parentNode === node.id);
      if (dec) {
        onOpenDiagram(dec.child);
        return;
      }
      if (!readOnly && node.data.domainNode.kind !== 'junction') {
        const bounds = document.presentation.nodes[node.id as NodeId]?.bounds;
        startInlineRename({
          kind: 'node',
          id: node.id as EntityId,
          initialText: node.data.label,
          flowAnchor: bounds
            ? { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }
            : { x: node.position.x + 90, y: node.position.y + 40 },
        });
      }
    },
    [document.presentation.nodes, model, onOpenDiagram, readOnly, startInlineRename],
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

  const handleReconnect = useCallback(
    (oldEdge: ProjectedEdge, newConnection: Connection) => {
      if (readOnly || !oldEdge.data) return;
      const sourceChanged =
        newConnection.source &&
        (newConnection.source !== oldEdge.source ||
          (newConnection.sourceHandle ?? null) !== (oldEdge.sourceHandle ?? null));
      const targetChanged =
        newConnection.target &&
        (newConnection.target !== oldEdge.target ||
          (newConnection.targetHandle ?? null) !== (oldEdge.targetHandle ?? null));

      if (sourceChanged && newConnection.source) {
        const nextAt = parseEndpointFromHandle(
          newConnection.source,
          newConnection.sourceHandle,
          activeDiagram,
        );
        onReconnectEnd(oldEdge.data.fromEndId, nextAt, oldEdge.data.fromOrder);
      } else if (targetChanged && newConnection.target) {
        const nextAt = parseEndpointFromHandle(
          newConnection.target,
          newConnection.targetHandle,
          activeDiagram,
        );
        onReconnectEnd(oldEdge.data.toEndId, nextAt, oldEdge.data.toOrder);
      }
    },
    [activeDiagram, onReconnectEnd, readOnly],
  );

  const handlePaneClick = useCallback(
    (event: React.MouseEvent) => {
      setContextMenu(null);
      if (inlineRename) {
        commitInlineRename();
        return;
      }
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
    [activeTool, commitInlineRename, inlineRename, onPlaceToolAt, onSelectEntity, reactFlow, readOnly],
  );

  const openMenuAt = useCallback(
    (
      event: MouseEvent | React.MouseEvent,
      target: CanvasContextMenuState['target'],
    ) => {
      event.preventDefault();
      event.stopPropagation();
      const box = containerRef.current?.getBoundingClientRect();
      const x = box ? Math.min(box.width - 210, Math.max(8, event.clientX - box.left)) : event.clientX;
      const y = box ? Math.min(box.height - 220, Math.max(8, event.clientY - box.top)) : event.clientY;
      const flowPt = reactFlow.screenToFlowPosition({ x: event.clientX, y: event.clientY });
      setContextMenu({
        x,
        y,
        flowPoint: { x: Math.round(flowPt.x), y: Math.round(flowPt.y) },
        target,
      });
    },
    [reactFlow],
  );

  const inlineScreenPos = useMemo(() => {
    if (!inlineRename) return null;
    const vp = reactFlow.getViewport();
    return {
      x: inlineRename.flowAnchor.x * vp.zoom + vp.x,
      y: inlineRename.flowAnchor.y * vp.zoom + vp.y,
    };
  }, [inlineRename, reactFlow]);

  const menuTarget = contextMenu?.target;
  const contextRelation =
    menuTarget?.kind === 'edge'
      ? activeDiagram.relations.find((r) => r.id === menuTarget.relationId)
      : undefined;
  const contextBoundary =
    menuTarget?.kind === 'boundary'
      ? activeDiagram.boundaries.find((b) => b.id === menuTarget.boundaryId)
      : undefined;
  const contextNodeDec =
    menuTarget?.kind === 'node'
      ? model?.decompositions.find((d) => d.parentNode === menuTarget.node.id)
      : undefined;

  return (
    <div
      ref={containerRef}
      data-testid="canvas-root"
      data-tool={activeTool}
      className="workbench-canvas relative h-full w-full"
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        edgeTypes={EDGE_TYPES}
        connectionMode={ConnectionMode.Loose}
        connectOnClick={activeTool === 'connect' && !readOnly}
        nodesConnectable={!readOnly}
        nodesDraggable={!readOnly && activeTool === 'select'}
        edgesReconnectable={!readOnly}
        multiSelectionKeyCode="Shift"
        zoomOnDoubleClick={false}
        deleteKeyCode={null}
        snapToGrid
        snapGrid={[12, 12]}
        minZoom={0.15}
        maxZoom={2.5}
        isValidConnection={() => true}
        onNodeClick={(_evt, node) => {
          setContextMenu(null);
          if (node.type === 'caseBoundary' && activeTool === 'tunnel' && !readOnly && onOpenTunnelDialog) {
            onSelectEntity(node.id as EntityId);
            onOpenTunnelDialog({ kind: 'boundary', boundaryId: node.data.boundary.id });
            return;
          }
          if (node.type !== 'caseSheet') onSelectEntity(node.id as EntityId);
        }}
        onNodeDoubleClick={handleNodeDoubleClick}
        onEdgeClick={(_evt, edge) => {
          setContextMenu(null);
          onSelectEntity(edge.id as EntityId);
          if (activeTool === 'tunnel' && !readOnly && onOpenTunnelDialog && edge.data) {
            const rel = activeDiagram.relations.find((r) => r.id === edge.data!.relationId);
            const nodeEnd =
              rel && 'node' in rel.to.at
                ? rel.to
                : rel && 'node' in rel.from.at
                  ? rel.from
                  : undefined;
            if (nodeEnd && rel) {
              onOpenTunnelDialog({ kind: 'end', endId: nodeEnd.id, relationId: rel.id });
            }
          }
        }}
        onMoveEnd={(_evt, vp) => {
          onZoomChange?.(Math.round(vp.zoom * 100));
        }}
        onSelectionChange={({ nodes: selNodes, edges: selEdges }) => {
          const ids = [
            ...selNodes.filter((n) => n.type !== 'caseSheet').map((n) => n.id as EntityId),
            ...selEdges.map((e) => e.id as EntityId),
          ];
          if (ids.length > 1) {
            onSelectEntities(ids);
          }
        }}
        onNodeContextMenu={(evt, node) => {
          if (node.type === 'caseSheet') {
            openMenuAt(evt, { kind: 'pane' });
          } else if (node.type === 'caseNode') {
            onSelectEntity(node.id as EntityId);
            openMenuAt(evt, { kind: 'node', node: node.data.domainNode });
          } else if (node.type === 'caseBoundary') {
            onSelectEntity(node.id as EntityId);
            openMenuAt(evt, { kind: 'boundary', boundaryId: node.data.boundary.id });
          }
        }}
        onEdgeContextMenu={(evt, edge) => {
          onSelectEntity(edge.id as EntityId);
          openMenuAt(evt, { kind: 'edge', relationId: edge.id as RelationId });
        }}
        onPaneContextMenu={(evt) => openMenuAt(evt, { kind: 'pane' })}
        onPaneClick={handlePaneClick}
        onNodeDragStop={handleNodeDragStop}
        onSelectionDragStop={handleSelectionDragStop}
        onConnect={handleConnect}
        onReconnect={handleReconnect}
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

      {inlineRename && inlineScreenPos && (
        <input
          autoFocus
          data-testid="canvas-inline-rename"
          aria-label="Переименовать элемент"
          value={inlineDraft}
          onChange={(e) => setInlineDraft(e.target.value)}
          onBlur={commitInlineRename}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
            if (e.key === 'Escape') {
              e.stopPropagation();
              setInlineRename(null);
            } else if (e.key === 'Enter') {
              e.preventDefault();
              commitInlineRename();
            }
          }}
          style={{
            left: `${Math.round(inlineScreenPos.x)}px`,
            top: `${Math.round(inlineScreenPos.y)}px`,
            transform: 'translate(-50%, -50%)',
          }}
          className="absolute z-30 w-44 rounded border-2 border-[#2563EB] bg-white px-2 py-1 text-center text-xs font-medium text-slate-900 shadow-md focus:outline-none"
        />
      )}

      {contextMenu && (
        <div
          role="menu"
          data-testid="canvas-context-menu"
          style={{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }}
          className="absolute z-40 min-w-[196px] rounded-lg border border-slate-200 bg-white p-1 text-xs text-slate-800 shadow-lg"
        >
          {contextMenu.target.kind === 'node' && (() => {
            const targetNode = contextMenu.target.node;
            const isPinned = document.presentation.nodes[targetNode.id]?.pinned ?? false;
            const bounds = document.presentation.nodes[targetNode.id]?.bounds;
            return (
              <>
                {targetNode.kind !== 'junction' && !readOnly && (
                  <button
                    type="button"
                    role="menuitem"
                    className="workbench-file-action min-h-8 py-1 text-xs"
                    onClick={() => {
                      startInlineRename({
                        kind: 'node',
                        id: targetNode.id,
                        initialText: formatNodeLabel(
                          targetNode,
                          new Map((model?.dictionary ?? []).map((c) => [c.id, c.name])),
                        ),
                        flowAnchor: bounds
                          ? { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }
                          : contextMenu.flowPoint,
                      });
                    }}
                  >
                    Переименовать
                  </button>
                )}
                {onOpenObjectProperties && targetNode.kind !== 'junction' && (
                  <button
                    type="button"
                    role="menuitem"
                    className="workbench-file-action min-h-8 py-1 text-xs"
                    onClick={() => {
                      setContextMenu(null);
                      onOpenObjectProperties(targetNode.id);
                    }}
                  >
                    Свойства…
                  </button>
                )}
                {onCopySelection && targetNode.kind !== 'junction' && (
                  <button
                    type="button"
                    role="menuitem"
                    className="workbench-file-action min-h-8 py-1 text-xs"
                    onClick={() => {
                      setContextMenu(null);
                      onCopySelection();
                    }}
                  >
                    {WORKBENCH_COPY_RU.bpwin.menus.copy}
                  </button>
                )}
                {!contextNodeDec &&
                  !readOnly &&
                  onOpenDecomposeWizard &&
                  (targetNode.kind === 'activity' || targetNode.kind === 'process' || targetNode.kind === 'uow') && (
                    <button
                      type="button"
                      role="menuitem"
                      className="workbench-file-action min-h-8 py-1 text-xs font-medium text-[#1e3a5f]"
                      onClick={() => {
                        setContextMenu(null);
                        onOpenDecomposeWizard(targetNode);
                      }}
                    >
                      {WORKBENCH_COPY_RU.bpwin.menus.decomposeWizard}
                    </button>
                  )}
                {contextNodeDec ? (
                  <button
                    type="button"
                    role="menuitem"
                    className="workbench-file-action min-h-8 py-1 text-xs font-medium text-[#1D4ED8]"
                    onClick={() => {
                      setContextMenu(null);
                      onOpenDiagram(contextNodeDec.child);
                    }}
                  >
                    {WORKBENCH_COPY_RU.inspector.openChildDiagram}
                  </button>
                ) : !readOnly && (targetNode.kind === 'activity' || targetNode.kind === 'process' || targetNode.kind === 'uow') ? (
                  <>
                    {targetNode.kind === 'activity' && (
                      <>
                        <button type="button" role="menuitem" className="workbench-file-action min-h-8 py-1 text-xs"
                          onClick={() => { setContextMenu(null); onDecomposeNode(targetNode, 'icom'); }}>
                          Декомпозировать в IDEF0
                        </button>
                        <button type="button" role="menuitem" className="workbench-file-action min-h-8 py-1 text-xs"
                          onClick={() => { setContextMenu(null); onDecomposeNode(targetNode, 'toDfd'); }}>
                          Декомпозировать в DFD
                        </button>
                        <button type="button" role="menuitem" className="workbench-file-action min-h-8 py-1 text-xs"
                          onClick={() => { setContextMenu(null); onDecomposeNode(targetNode, 'toIdef3'); }}>
                          Декомпозировать в IDEF3
                        </button>
                      </>
                    )}
                    {targetNode.kind === 'process' && (
                      <button type="button" role="menuitem" className="workbench-file-action min-h-8 py-1 text-xs"
                        onClick={() => { setContextMenu(null); onDecomposeNode(targetNode, 'balance'); }}>
                        Декомпозировать процесс (DFD)
                      </button>
                    )}
                    {targetNode.kind === 'uow' && (
                      <button type="button" role="menuitem" className="workbench-file-action min-h-8 py-1 text-xs"
                        onClick={() => { setContextMenu(null); onDecomposeNode(targetNode, 'scenario'); }}>
                        Вложенный сценарий (IDEF3)
                      </button>
                    )}
                  </>
                ) : null}
                {!readOnly && (
                  <>
                    <button
                      type="button"
                      role="menuitem"
                      className="workbench-file-action min-h-8 py-1 text-xs"
                      onClick={() => {
                        setContextMenu(null);
                        onTogglePinNode(targetNode.id, !isPinned);
                      }}
                    >
                      {isPinned ? 'Открепить позицию' : 'Зафиксировать позицию'}
                    </button>
                    <hr className="my-1 border-slate-200" />
                    <button
                      type="button"
                      role="menuitem"
                      className="workbench-file-action min-h-8 py-1 text-xs text-red-700"
                      onClick={() => {
                        setContextMenu(null);
                        onDeleteSelectionIds([targetNode.id]);
                      }}
                    >
                      {WORKBENCH_COPY_RU.inspector.deleteSelected}
                    </button>
                  </>
                )}
              </>
            );
          })()}

          {contextMenu.target.kind === 'edge' && contextRelation && (
            <>
              {!readOnly && (
                <>
                  {onOpenObjectProperties && (
                    <button
                      type="button"
                      role="menuitem"
                      className="workbench-file-action min-h-8 py-1 text-xs"
                      onClick={() => {
                        setContextMenu(null);
                        onOpenObjectProperties(contextRelation.id);
                      }}
                    >
                      Свойства…
                    </button>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    className="workbench-file-action min-h-8 py-1 text-xs"
                    onClick={() => {
                      const conceptName =
                        contextRelation.kind === 'segment' || contextRelation.kind === 'dataFlow'
                          ? (model?.dictionary.find((c) => c.id === contextRelation.concept)?.name ?? '')
                          : contextRelation.label;
                      startInlineRename({
                        kind: 'relation',
                        id: contextRelation.id,
                        initialText: conceptName,
                        flowAnchor: contextMenu.flowPoint,
                      });
                    }}
                  >
                    Переименовать связь
                  </button>
                  {'node' in contextRelation.from.at && (
                    <button
                      type="button"
                      role="menuitem"
                      className="workbench-file-action min-h-8 py-1 text-xs"
                      onClick={() => {
                        setContextMenu(null);
                        onSetTunnelEnd(contextRelation.from.id, !contextRelation.from.tunnelBelow);
                      }}
                    >
                      {contextRelation.from.tunnelBelow ? 'Снять туннель (начало)' : 'Туннель снизу (начало)'}
                    </button>
                  )}
                  {'node' in contextRelation.to.at && (
                    <button
                      type="button"
                      role="menuitem"
                      className="workbench-file-action min-h-8 py-1 text-xs"
                      onClick={() => {
                        setContextMenu(null);
                        onSetTunnelEnd(contextRelation.to.id, !contextRelation.to.tunnelBelow);
                      }}
                    >
                      {contextRelation.to.tunnelBelow ? 'Снять туннель (остриё)' : 'Туннель снизу (остриё)'}
                    </button>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    className="workbench-file-action min-h-8 py-1 text-xs"
                    onClick={() => {
                      setContextMenu(null);
                      onCommitEdgeWaypoints(contextRelation.id, []);
                      onCommitEdgeLabelAt(contextRelation.id, null);
                    }}
                  >
                    Сбросить ручной маршрут
                  </button>
                  <hr className="my-1 border-slate-200" />
                  <button
                    type="button"
                    role="menuitem"
                    className="workbench-file-action min-h-8 py-1 text-xs text-red-700"
                    onClick={() => {
                      setContextMenu(null);
                      onDeleteSelectionIds([contextRelation.id]);
                    }}
                  >
                    {WORKBENCH_COPY_RU.inspector.deleteSelected}
                  </button>
                </>
              )}
            </>
          )}

          {contextMenu.target.kind === 'boundary' && contextBoundary && !readOnly && (
            <>
              <button
                type="button"
                role="menuitem"
                className="workbench-file-action min-h-8 py-1 text-xs"
                onClick={() => {
                  const bName = model?.dictionary.find((c) => c.id === contextBoundary.concept)?.name ?? '';
                  startInlineRename({
                    kind: 'boundary',
                    id: contextBoundary.id,
                    initialText: bName,
                    flowAnchor: contextMenu.flowPoint,
                  });
                }}
              >
                Переименовать границу
              </button>
              <button
                type="button"
                role="menuitem"
                className="workbench-file-action min-h-8 py-1 text-xs"
                onClick={() => {
                  setContextMenu(null);
                  onSetTunnelBoundary(contextBoundary.id, !contextBoundary.tunnelAbove);
                }}
              >
                {contextBoundary.tunnelAbove ? 'Снять туннель сверху' : 'Туннель сверху'}
              </button>
              <hr className="my-1 border-slate-200" />
              <button
                type="button"
                role="menuitem"
                className="workbench-file-action min-h-8 py-1 text-xs text-red-700"
                onClick={() => {
                  setContextMenu(null);
                  onDeleteSelectionIds([contextBoundary.id]);
                }}
              >
                {WORKBENCH_COPY_RU.inspector.deleteSelected}
              </button>
            </>
          )}

          {contextMenu.target.kind === 'pane' && (
            <>
              {!readOnly && activeDiagram.notation !== 'IDEF3' && (
                <button
                  type="button"
                  role="menuitem"
                  className="workbench-file-action min-h-8 py-1 text-xs"
                  onClick={() => {
                    const pt = contextMenu.flowPoint;
                    setContextMenu(null);
                    onCreateBoundaryAt(pt);
                  }}
                >
                  {WORKBENCH_COPY_RU.toolbar.addBoundary}
                </button>
              )}
              {!readOnly && onAutoLayout && (
                <button
                  type="button"
                  role="menuitem"
                  className="workbench-file-action min-h-8 py-1 text-xs"
                  onClick={() => {
                    setContextMenu(null);
                    onAutoLayout();
                  }}
                >
                  {WORKBENCH_COPY_RU.toolbar.autoLayout}
                </button>
              )}
              <button
                type="button"
                role="menuitem"
                className="workbench-file-action min-h-8 py-1 text-xs"
                onClick={() => {
                  setContextMenu(null);
                  void reactFlow.fitBounds(
                    { x: 0, y: 0, width: sheetWidth, height: sheetHeight },
                    { padding: 0.08 },
                  );
                }}
              >
                {WORKBENCH_COPY_RU.toolbar.fit}
              </button>
            </>
          )}
        </div>
      )}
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
