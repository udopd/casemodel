'use client';

import { ArrowLeft, GitFork } from 'lucide-react';
import {
  deriveDisplayCodes,
  type Diagram,
  type DiagramId,
  type Notation,
  type ProcessModel,
} from '@/core/schema';
import { WORKBENCH_COPY_RU } from '@/i18n/ru';

export interface NodeTreeViewProps {
  readonly model: ProcessModel | undefined;
  readonly activeDiagramId: DiagramId;
  readonly onSelectDiagram: (diagramId: DiagramId) => void;
  readonly onClose: () => void;
}

interface TreeNodeLayout {
  readonly diagram: Diagram;
  readonly code: string;
  readonly depth: number;
  readonly x: number;
  readonly y: number;
  readonly parentCenter: { readonly x: number; readonly y: number } | null;
}

function notationBadgeColor(notation: Notation): string {
  switch (notation) {
    case 'IDEF0':
      return 'border-emerald-300 bg-emerald-50 text-emerald-800';
    case 'DFD':
      return 'border-sky-300 bg-sky-50 text-sky-800';
    case 'IDEF3':
      return 'border-amber-300 bg-amber-50 text-amber-800';
  }
}

export function NodeTreeView({
  model,
  activeDiagramId,
  onSelectDiagram,
  onClose,
}: NodeTreeViewProps) {
  if (!model) return null;

  const codes = deriveDisplayCodes(model);
  const childrenByParentDiagram = new Map<DiagramId, Diagram[]>();
  const diagById = new Map(model.diagrams.map((d) => [d.id, d]));

  for (const dec of model.decompositions) {
    const parentDiag = model.diagrams.find((d) => d.nodes.some((n) => n.id === dec.parentNode));
    const childDiag = diagById.get(dec.child);
    if (!parentDiag || !childDiag) continue;
    const list = childrenByParentDiagram.get(parentDiag.id) ?? [];
    list.push(childDiag);
    childrenByParentDiagram.set(parentDiag.id, list);
  }

  const CARD_W = 204;
  const CARD_H = 68;
  const H_GAP = 26;
  const V_GAP = 54;

  const subtreeWidthCache = new Map<DiagramId, number>();
  const measureSubtreeWidth = (dId: DiagramId, visited = new Set<DiagramId>()): number => {
    if (subtreeWidthCache.has(dId)) return subtreeWidthCache.get(dId)!;
    if (visited.has(dId)) return CARD_W;
    visited.add(dId);
    const kids = childrenByParentDiagram.get(dId) ?? [];
    if (kids.length === 0) {
      subtreeWidthCache.set(dId, CARD_W);
      return CARD_W;
    }
    const sum = kids.reduce((acc, k, idx) => acc + (idx > 0 ? H_GAP : 0) + measureSubtreeWidth(k.id, visited), 0);
    const res = Math.max(CARD_W, sum);
    subtreeWidthCache.set(dId, res);
    return res;
  };

  const laidOut: TreeNodeLayout[] = [];
  const placeSubtree = (
    dId: DiagramId,
    leftX: number,
    depth: number,
    parentCenter: { readonly x: number; readonly y: number } | null,
    visited = new Set<DiagramId>(),
  ) => {
    if (visited.has(dId)) return;
    visited.add(dId);
    const diagram = diagById.get(dId);
    if (!diagram) return;
    const totalW = measureSubtreeWidth(dId);
    const x = Math.round(leftX + (totalW - CARD_W) / 2);
    const y = 36 + depth * (CARD_H + V_GAP);
    laidOut.push({
      diagram,
      code: codes.diagramCodes.get(diagram.id) ?? diagram.id,
      depth,
      x,
      y,
      parentCenter,
    });

    const kids = childrenByParentDiagram.get(dId) ?? [];
    let cursorX = leftX;
    const childAnchorParent = { x: x + CARD_W / 2, y: y + CARD_H };
    for (const kid of kids) {
      const kw = measureSubtreeWidth(kid.id);
      placeSubtree(kid.id, cursorX, depth + 1, childAnchorParent, visited);
      cursorX += kw + H_GAP;
    }
  };

  const rootWidth = measureSubtreeWidth(model.root);
  placeSubtree(model.root, 36, 0, null);

  const canvasW = Math.max(760, rootWidth + 72);
  const maxDepth = laidOut.reduce((m, item) => Math.max(m, item.depth), 0);
  const canvasH = Math.max(460, 100 + (maxDepth + 1) * (CARD_H + V_GAP));

  return (
    <div
      data-testid="bpwin-node-tree-view"
      className="flex h-full w-full flex-col bg-[#f1f5f9]"
    >
      <div className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 py-2">
        <div className="flex items-center gap-2">
          <GitFork size={16} className="text-[#1e3a5f]" aria-hidden="true" />
          <div>
            <h2 className="text-xs font-semibold text-slate-900">
              {WORKBENCH_COPY_RU.bpwin.nodeTree.title}: {model.title}
            </h2>
            <p className="text-[11px] text-slate-500">
              {WORKBENCH_COPY_RU.bpwin.nodeTree.subtitle}
            </p>
          </div>
        </div>
        <button
          type="button"
          data-testid="node-tree-back-button"
          onClick={onClose}
          className="workbench-button border border-slate-300 bg-white px-3 text-xs"
        >
          <ArrowLeft size={14} aria-hidden="true" />
          {WORKBENCH_COPY_RU.bpwin.nodeTree.backToDiagram}
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-auto p-6">
        <div
          className="relative mx-auto rounded border border-slate-300 bg-[#faf8f1] shadow-sm"
          style={{ width: canvasW, height: canvasH }}
        >
          <svg
            width={canvasW}
            height={canvasH}
            className="pointer-events-none absolute inset-0"
            aria-hidden="true"
          >
            {laidOut.map((item) => {
              if (!item.parentCenter) return null;
              const cx = item.x + CARD_W / 2;
              const cy = item.y;
              const midY = Math.round((item.parentCenter.y + cy) / 2);
              const d = `M ${item.parentCenter.x} ${item.parentCenter.y} L ${item.parentCenter.x} ${midY} L ${cx} ${midY} L ${cx} ${cy}`;
              return (
                <path
                  key={`edge_${item.diagram.id}`}
                  d={d}
                  fill="none"
                  stroke="#475569"
                  strokeWidth={1.5}
                />
              );
            })}
          </svg>

          {laidOut.map((item) => {
            const isCurrent = item.diagram.id === activeDiagramId;
            return (
              <button
                key={item.diagram.id}
                type="button"
                data-testid={`node-tree-card-${item.diagram.id}`}
                onClick={() => onSelectDiagram(item.diagram.id)}
                style={{ left: item.x, top: item.y, width: CARD_W, height: CARD_H }}
                className={`absolute flex flex-col justify-between rounded-[2px] border p-2 text-left shadow-[3px_3px_0_#cbd5e1] transition ${
                  isCurrent
                    ? 'border-[#2563eb] bg-blue-50 ring-2 ring-[#2563eb]/25'
                    : 'border-slate-900 bg-white hover:border-[#2563eb] hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono text-[11px] font-bold text-[#1e3a5f]">
                    {item.code}
                  </span>
                  <span
                    className={`rounded border px-1 font-mono text-[9.5px] font-semibold ${notationBadgeColor(
                      item.diagram.notation,
                    )}`}
                  >
                    {item.diagram.notation}
                  </span>
                </div>
                <div className="line-clamp-2 text-[11.5px] font-medium leading-tight text-slate-900">
                  {item.diagram.title}
                </div>
                <div className="text-[10px] text-slate-500">
                  {item.diagram.nodes.length} {WORKBENCH_COPY_RU.bpwin.nodeTree.boxesLabel}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
