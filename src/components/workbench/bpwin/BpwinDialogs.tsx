'use client';

import { useEffect, useRef, useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Search, Trash2, X } from 'lucide-react';
import { collectDepthFirstDiagrams } from '@/core/generators/report-plan';
import {
  deriveDisplayCodes,
  type Diagram,
  type DiagramId,
  type Diagnostic,
  type End,
  type JunctionOp,
  type Node,
  type NodeId,
  type ProcessModel,
} from '@/core/schema';
import { JUNCTION_OP_LABELS_RU, WORKBENCH_COPY_RU, formatDiagnosticMessageRu } from '@/i18n/ru';
import type { TunnelDialogTarget, ZoomTarget } from './types';

function useModalSync(open: boolean, ref: React.RefObject<HTMLDialogElement | null>) {
  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    if (open && !dlg.open) dlg.showModal();
    else if (!open && dlg.open) dlg.close();
  }, [open, ref]);
}

function getNodeTitle(node: Node, model: ProcessModel): string {
  switch (node.kind) {
    case 'activity':
    case 'process':
    case 'uow':
    case 'referent':
      return node.name;
    case 'junction':
      return JUNCTION_OP_LABELS_RU[node.op];
    case 'external':
    case 'store':
      return model.dictionary.find((c) => c.id === node.concept)?.name ?? node.concept;
  }
}

/* ============================================================================
 * 1. Go To Activity Dialog (BPwin Dialog 387, Ctrl+G)
 * ==========================================================================*/
export interface GoToActivityDialogProps {
  readonly open: boolean;
  readonly model: ProcessModel | undefined;
  readonly onSelectNode: (diagramId: DiagramId, nodeId: NodeId) => void;
  readonly onClose: () => void;
}

export function GoToActivityDialog({ open, model, onSelectNode, onClose }: GoToActivityDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState('');
  const [prevOpen, setPrevOpen] = useState(false);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) setQuery('');
  }
  useModalSync(open, ref);

  const codes = model ? deriveDisplayCodes(model) : null;
  const normalized = query.trim().toLowerCase();
  const rows: Array<{ readonly diagramId: DiagramId; readonly diagCode: string; readonly node: Node; readonly nodeCode: string; readonly title: string }> = [];

  if (model && codes) {
    for (const dgm of collectDepthFirstDiagrams(model)) {
      const dCode = codes.diagramCodes.get(dgm.id) ?? dgm.title;
      for (const n of dgm.nodes) {
        if (n.kind === 'junction') continue;
        const nCode = codes.nodeCodes.get(n.id) ?? '';
        const title = getNodeTitle(n, model);
        if (
          !normalized ||
          title.toLowerCase().includes(normalized) ||
          nCode.toLowerCase().includes(normalized) ||
          dCode.toLowerCase().includes(normalized)
        ) {
          rows.push({ diagramId: dgm.id, diagCode: dCode, node: n, nodeCode: nCode, title });
        }
      }
    }
  }

  return (
    <dialog
      ref={ref}
      data-testid="bpwin-goto-activity-dialog"
      aria-labelledby="bpwin-goto-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="workbench-dialog w-[min(32rem,calc(100%-2rem))]"
    >
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
        <h2 id="bpwin-goto-title" className="text-sm font-semibold">
          {WORKBENCH_COPY_RU.bpwin.dialogs.goToActivityTitle}
        </h2>
        <button type="button" onClick={onClose} className="workbench-button" aria-label={WORKBENCH_COPY_RU.toolbar.closePanel}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      <div className="space-y-3 p-4 text-xs">
        <label className="flex items-center gap-2 rounded border border-slate-300 bg-white px-2.5 py-1.5">
          <Search size={14} className="text-slate-400" aria-hidden="true" />
          <input
            type="search"
            autoFocus
            data-testid="goto-activity-search"
            placeholder={WORKBENCH_COPY_RU.bpwin.dialogs.goToActivityFilter}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && rows[0]) {
                onSelectNode(rows[0].diagramId, rows[0].node.id);
                onClose();
              }
            }}
            className="w-full bg-transparent outline-none"
          />
        </label>

        <ul className="max-h-72 space-y-1 overflow-auto overscroll-contain rounded border border-slate-200 p-1">
          {rows.length === 0 ? (
            <li className="p-3 text-center text-slate-500">{WORKBENCH_COPY_RU.search.empty}</li>
          ) : (
            rows.map((r) => (
              <li key={r.node.id}>
                <button
                  type="button"
                  data-testid={`goto-activity-item-${r.node.id}`}
                  onClick={() => {
                    onSelectNode(r.diagramId, r.node.id);
                    onClose();
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded px-2.5 py-1.5 text-left hover:bg-blue-50"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="shrink-0 font-mono text-[11px] font-semibold text-[#1e3a5f]">
                      {r.nodeCode || '—'}
                    </span>
                    <span className="truncate font-medium text-slate-900">{r.title}</span>
                  </span>
                  <span className="shrink-0 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                    {r.diagCode}
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      </div>
    </dialog>
  );
}

/* ============================================================================
 * 2. Diagram Manager Dialog (BPwin Dialog 465)
 * ==========================================================================*/
export interface DiagramManagerDialogProps {
  readonly open: boolean;
  readonly model: ProcessModel | undefined;
  readonly activeDiagramId: DiagramId;
  readonly readOnly: boolean;
  readonly onGoToDiagram: (diagramId: DiagramId) => void;
  readonly onDeleteDiagram: (diagram: Diagram) => void;
  readonly onClose: () => void;
}

export function DiagramManagerDialog({
  open,
  model,
  activeDiagramId,
  readOnly,
  onGoToDiagram,
  onDeleteDiagram,
  onClose,
}: DiagramManagerDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const [notationFilter, setNotationFilter] = useState<'ALL' | 'IDEF0' | 'DFD' | 'IDEF3'>('ALL');
  useModalSync(open, ref);

  const codes = model ? deriveDisplayCodes(model) : null;
  const diagrams = model ? collectDepthFirstDiagrams(model) : [];
  const filtered = diagrams.filter((d) => notationFilter === 'ALL' || d.notation === notationFilter);

  return (
    <dialog
      ref={ref}
      data-testid="bpwin-diagram-manager-dialog"
      aria-labelledby="bpwin-dm-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="workbench-dialog w-[min(36rem,calc(100%-2rem))]"
    >
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
        <h2 id="bpwin-dm-title" className="text-sm font-semibold">
          {WORKBENCH_COPY_RU.bpwin.dialogs.diagramManagerTitle}
        </h2>
        <button type="button" onClick={onClose} className="workbench-button" aria-label={WORKBENCH_COPY_RU.toolbar.closePanel}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      <div className="space-y-3 p-4 text-xs">
        <div className="flex flex-wrap gap-1.5">
          {(['ALL', 'IDEF0', 'DFD', 'IDEF3'] as const).map((f) => (
            <button
              key={f}
              type="button"
              data-testid={`dm-filter-${f}`}
              onClick={() => setNotationFilter(f)}
              className={`rounded border px-2.5 py-1 text-xs font-medium ${
                notationFilter === f
                  ? 'border-[#2563eb] bg-[#2563eb] text-white'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {f === 'ALL' ? 'Все' : f}
            </button>
          ))}
        </div>

        <ul className="max-h-72 space-y-1 overflow-auto overscroll-contain rounded border border-slate-200 p-1">
          {filtered.map((d) => {
            const code = codes?.diagramCodes.get(d.id) ?? d.id;
            const isRoot = model?.root === d.id;
            const isActive = d.id === activeDiagramId;
            return (
              <li
                key={d.id}
                className={`flex items-center justify-between gap-2 rounded px-2 py-1.5 ${
                  isActive ? 'bg-blue-50' : 'hover:bg-slate-50'
                }`}
              >
                <button
                  type="button"
                  data-testid={`dm-goto-${d.id}`}
                  onClick={() => {
                    onGoToDiagram(d.id);
                    onClose();
                  }}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                >
                  <span className="shrink-0 font-mono font-semibold text-[#1e3a5f]">{code}</span>
                  <span className="truncate font-medium text-slate-900">{d.title}</span>
                  <span className="shrink-0 rounded border border-slate-200 bg-white px-1 font-mono text-[10px] text-slate-600">
                    {d.notation} · {d.nodes.length}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={readOnly || isRoot}
                  data-testid={`dm-delete-${d.id}`}
                  title={isRoot ? 'Корневую диаграмму A-0 удалить нельзя' : 'Удалить диаграмму'}
                  onClick={() => onDeleteDiagram(d)}
                  className="workbench-button shrink-0 text-red-700"
                >
                  <Trash2 size={14} aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </dialog>
  );
}

/* ============================================================================
 * 3. Zoom Dialog (BPwin Dialog 404)
 * ==========================================================================*/
export interface ZoomDialogProps {
  readonly open: boolean;
  readonly currentPercent: number;
  readonly onApplyZoom: (req: ZoomTarget) => void;
  readonly onClose: () => void;
}

export function ZoomDialog({ open, currentPercent, onApplyZoom, onClose }: ZoomDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<'fitBorder' | 'fitDiagram' | 'fitSheet' | 'p100' | 'p200' | 'custom'>('fitBorder');
  const [customPct, setCustomPct] = useState(currentPercent);
  const [prevOpen, setPrevOpen] = useState(false);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) setCustomPct(currentPercent);
  }
  useModalSync(open, ref);

  const handleApply = () => {
    if (mode === 'fitBorder') onApplyZoom({ kind: 'fitBorder' });
    else if (mode === 'fitDiagram') onApplyZoom({ kind: 'fitDiagram' });
    else if (mode === 'fitSheet') onApplyZoom({ kind: 'fitSheet' });
    else if (mode === 'p100') onApplyZoom({ kind: 'percent', percent: 100 });
    else if (mode === 'p200') onApplyZoom({ kind: 'percent', percent: 200 });
    else onApplyZoom({ kind: 'percent', percent: Math.max(15, Math.min(250, customPct)) });
    onClose();
  };

  return (
    <dialog
      ref={ref}
      data-testid="bpwin-zoom-dialog"
      aria-labelledby="bpwin-zoom-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="workbench-dialog w-[min(22rem,calc(100%-2rem))]"
    >
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
        <h2 id="bpwin-zoom-title" className="text-sm font-semibold">
          {WORKBENCH_COPY_RU.bpwin.dialogs.zoomTitle}
        </h2>
        <button type="button" onClick={onClose} className="workbench-button" aria-label={WORKBENCH_COPY_RU.toolbar.closePanel}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      <div className="space-y-2 p-4 text-xs">
        {(
          [
            ['fitSheet', 'Показать весь лист'],
            ['fitBorder', 'По рамке KIT'],
            ['fitDiagram', 'По объектам диаграммы'],
            ['p100', '100 %'],
            ['p200', '200 %'],
          ] as const
        ).map(([val, label]) => (
          <label key={val} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 hover:bg-slate-50">
            <input
              type="radio"
              name="bpwin-zoom-mode"
              data-testid={`zoom-option-${val}`}
              checked={mode === val}
              onChange={() => setMode(val)}
            />
            <span>{label}</span>
          </label>
        ))}

        <label className="flex items-center gap-2 rounded px-2 py-1">
          <input
            type="radio"
            name="bpwin-zoom-mode"
            data-testid="zoom-option-custom"
            checked={mode === 'custom'}
            onChange={() => setMode('custom')}
          />
          <span>Произвольный:</span>
          <input
            type="number"
            min={15}
            max={250}
            value={customPct}
            onFocus={() => setMode('custom')}
            onChange={(e) => setCustomPct(Number(e.target.value) || 100)}
            className="w-16 rounded border border-slate-300 px-1.5 py-0.5 font-mono tabular-nums"
          />
          <span>%</span>
        </label>

        <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
          <button type="button" onClick={onClose} className="workbench-button border border-slate-300 bg-white px-3 text-xs">
            {WORKBENCH_COPY_RU.bpwin.dialogs.cancel}
          </button>
          <button
            type="button"
            data-testid="zoom-apply-button"
            onClick={handleApply}
            className="workbench-button workbench-button-primary px-4 text-xs"
          >
            {WORKBENCH_COPY_RU.bpwin.dialogs.ok}
          </button>
        </div>
      </div>
    </dialog>
  );
}

/* ============================================================================
 * 4. Select Junction Type Dialog (BPwin Dialog 448)
 * ==========================================================================*/
export interface SelectJunctionTypeDialogProps {
  readonly open: boolean;
  readonly currentOp: JunctionOp;
  readonly onSelectOp: (op: JunctionOp) => void;
  readonly onClose: () => void;
}

const JUNCTION_CARDS: ReadonlyArray<{
  readonly op: JunctionOp;
  readonly glyph: string;
  readonly title: string;
  readonly subtitle: string;
}> = [
  { op: 'andAsync', glyph: '&', title: 'Асинхронное И (AND)', subtitle: 'Все ветви независимо по времени' },
  { op: 'andSync', glyph: '||&', title: 'Синхронное И (AND)', subtitle: 'Одновременный запуск / ожидание всех ветвей' },
  { op: 'orAsync', glyph: 'O', title: 'Асинхронное ИЛИ (OR)', subtitle: 'Одна или несколько ветвей асинхронно' },
  { op: 'orSync', glyph: '||O', title: 'Синхронное ИЛИ (OR)', subtitle: 'Одновременное срабатывание нескольких ветвей' },
  { op: 'xor', glyph: 'X', title: 'Исключающее ИЛИ (XOR)', subtitle: 'Ровно одна альтернативная ветвь' },
];

export function SelectJunctionTypeDialog({
  open,
  currentOp,
  onSelectOp,
  onClose,
}: SelectJunctionTypeDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  useModalSync(open, ref);

  return (
    <dialog
      ref={ref}
      data-testid="bpwin-junction-dialog"
      aria-labelledby="bpwin-junction-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="workbench-dialog w-[min(28rem,calc(100%-2rem))]"
    >
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
        <h2 id="bpwin-junction-title" className="text-sm font-semibold">
          {WORKBENCH_COPY_RU.bpwin.dialogs.junctionTitle}
        </h2>
        <button type="button" onClick={onClose} className="workbench-button" aria-label={WORKBENCH_COPY_RU.toolbar.closePanel}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      <div className="grid gap-2 p-4 text-xs">
        {JUNCTION_CARDS.map((card) => (
          <button
            key={card.op}
            type="button"
            data-testid={`junction-card-${card.op}`}
            onClick={() => {
              onSelectOp(card.op);
              onClose();
            }}
            className={`flex items-center gap-3 rounded border px-3 py-2 text-left transition ${
              currentOp === card.op
                ? 'border-[#2563eb] bg-blue-50'
                : 'border-slate-200 bg-white hover:bg-slate-50'
            }`}
          >
            <span className="grid h-9 w-8 shrink-0 place-items-center rounded-[2px] border-2 border-slate-900 font-mono text-sm font-bold text-slate-900">
              {card.glyph}
            </span>
            <div>
              <div className="font-semibold text-slate-900">{card.title}</div>
              <div className="text-[11px] text-slate-500">{card.subtitle}</div>
            </div>
          </button>
        ))}
      </div>
    </dialog>
  );
}

/* ============================================================================
 * 5. Border Arrow Tunnel Dialog (BPwin Dialog 420)
 * ==========================================================================*/
export interface BorderArrowTunnelDialogProps {
  readonly open: boolean;
  readonly target: TunnelDialogTarget | null;
  readonly diagram: Diagram | undefined;
  readonly onSetTunnelBoundary: (boundaryId: Extract<TunnelDialogTarget, { kind: 'boundary' }>['boundaryId'], tunnelAbove: boolean) => void;
  readonly onSetTunnelEnd: (endId: End['id'], tunnelBelow: boolean) => void;
  readonly onClose: () => void;
}

export function BorderArrowTunnelDialog({
  open,
  target,
  diagram,
  onSetTunnelBoundary,
  onSetTunnelEnd,
  onClose,
}: BorderArrowTunnelDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  useModalSync(open, ref);

  const boundary =
    target?.kind === 'boundary'
      ? diagram?.boundaries.find((b) => b.id === target.boundaryId)
      : undefined;
  const rel =
    target?.kind === 'end'
      ? diagram?.relations.find((r) => r.id === target.relationId)
      : undefined;
  const end =
    target?.kind === 'end' && rel
      ? rel.from.id === target.endId
        ? rel.from
        : rel.to
      : undefined;

  return (
    <dialog
      ref={ref}
      data-testid="bpwin-tunnel-dialog"
      aria-labelledby="bpwin-tunnel-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="workbench-dialog w-[min(27rem,calc(100%-2rem))]"
    >
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
        <h2 id="bpwin-tunnel-title" className="text-sm font-semibold">
          {WORKBENCH_COPY_RU.bpwin.dialogs.tunnelTitle}
        </h2>
        <button type="button" onClick={onClose} className="workbench-button" aria-label={WORKBENCH_COPY_RU.toolbar.closePanel}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      <div className="space-y-2 p-4 text-xs">
        {boundary && (
          <>
            <button
              type="button"
              onClick={() => {
                onSetTunnelBoundary(boundary.id, false);
                onClose();
              }}
              className="workbench-file-action border border-slate-200 text-xs"
            >
              {WORKBENCH_COPY_RU.bpwin.dialogs.tunnelResolveBorder}
            </button>
            <button
              type="button"
              onClick={() => {
                onSetTunnelBoundary(boundary.id, true);
                onClose();
              }}
              className="workbench-file-action border border-slate-200 text-xs"
            >
              {WORKBENCH_COPY_RU.bpwin.dialogs.tunnelMakeRounded}
            </button>
          </>
        )}
        {end && (
          <>
            <button
              type="button"
              onClick={() => {
                onSetTunnelEnd(end.id, true);
                onClose();
              }}
              className="workbench-file-action border border-slate-200 text-xs"
            >
              {WORKBENCH_COPY_RU.bpwin.dialogs.tunnelEndBelow}
            </button>
            <button
              type="button"
              onClick={() => {
                onSetTunnelEnd(end.id, false);
                onClose();
              }}
              className="workbench-file-action border border-slate-200 text-xs"
            >
              {WORKBENCH_COPY_RU.bpwin.dialogs.tunnelEndPassThrough}
            </button>
          </>
        )}
      </div>
    </dialog>
  );
}

/* ============================================================================
 * 6. Model Consistency Report Dialog (BPwin Dialog 434)
 * ==========================================================================*/
export interface ConsistencyReportDialogProps {
  readonly open: boolean;
  readonly model: ProcessModel | undefined;
  readonly issues: readonly Diagnostic[];
  readonly onSelectDiagnostic: (d: Diagnostic) => void;
  readonly onRevalidate: () => void;
  readonly onClose: () => void;
}

export function ConsistencyReportDialog({
  open,
  model,
  issues,
  onSelectDiagnostic,
  onRevalidate,
  onClose,
}: ConsistencyReportDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const [severityFilter, setSeverityFilter] = useState<'all' | 'error' | 'warning'>('all');
  useModalSync(open, ref);

  const codes = model ? deriveDisplayCodes(model) : null;
  const errCount = issues.filter((i) => i.severity === 'error').length;
  const warnCount = issues.filter((i) => i.severity === 'warning').length;
  const shown = issues.filter((i) => severityFilter === 'all' || i.severity === severityFilter);

  return (
    <dialog
      ref={ref}
      data-testid="bpwin-consistency-dialog"
      aria-labelledby="bpwin-consistency-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="workbench-dialog w-[min(42rem,calc(100%-2rem))]"
    >
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
        <h2 id="bpwin-consistency-title" className="text-sm font-semibold">
          {WORKBENCH_COPY_RU.bpwin.dialogs.consistencyTitle}
        </h2>
        <button type="button" onClick={onClose} className="workbench-button" aria-label={WORKBENCH_COPY_RU.toolbar.closePanel}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      <div className="space-y-3 p-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 bg-slate-50 px-3 py-2">
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1 font-semibold text-red-700">
              <AlertCircle size={14} aria-hidden="true" />
              Ошибки: {errCount}
            </span>
            <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
              <AlertTriangle size={14} aria-hidden="true" />
              Предупреждения: {warnCount}
            </span>
          </div>
          <div className="flex items-center gap-1">
            {(['all', 'error', 'warning'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setSeverityFilter(k)}
                className={`rounded border px-2 py-0.5 text-[11px] ${
                  severityFilter === k
                    ? 'border-[#2563eb] bg-[#2563eb] text-white'
                    : 'border-slate-300 bg-white text-slate-700'
                }`}
              >
                {k === 'all' ? 'Все' : k === 'error' ? 'Ошибки' : 'Предупр.'}
              </button>
            ))}
            <button
              type="button"
              onClick={onRevalidate}
              className="ml-2 rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium hover:bg-slate-100"
            >
              Перепроверить
            </button>
          </div>
        </div>

        <ul className="max-h-72 space-y-1 overflow-auto overscroll-contain rounded border border-slate-200 p-1">
          {shown.length === 0 ? (
            <li className="flex items-center justify-center gap-2 p-4 text-emerald-700">
              <CheckCircle2 size={16} aria-hidden="true" />
              <span>Нарушений по выбранному фильтру не обнаружено.</span>
            </li>
          ) : (
            shown.map((d, idx) => (
              <li key={`${d.ruleId}_${d.subject}_${idx}`}>
                <button
                  type="button"
                  onClick={() => {
                    onSelectDiagnostic(d);
                    onClose();
                  }}
                  className="flex w-full items-start justify-between gap-2 rounded px-2.5 py-1.5 text-left hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`font-mono text-[10.5px] font-bold ${
                          d.severity === 'error' ? 'text-red-700' : 'text-amber-700'
                        }`}
                      >
                        {d.ruleId}
                      </span>
                      <span className="rounded border border-slate-200 bg-slate-50 px-1 font-mono text-[10px] text-slate-600">
                        {codes?.diagramCodes.get(d.diagramId) ?? d.diagramId}
                      </span>
                    </div>
                    <div className="text-slate-800">{formatDiagnosticMessageRu(d)}</div>
                  </div>
                </button>
              </li>
            ))
          )}
        </ul>
      </div>
    </dialog>
  );
}
