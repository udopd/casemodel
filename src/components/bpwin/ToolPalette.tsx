'use client';

import { useRef } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  ArrowUpFromLine,
  ArrowUpRight,
  CircleDot,
  CornerDownRight,
  FileCode2,
  GitBranch,
  GitMerge,
  Link2,
  MousePointer,
  Pin,
  Spline,
  StickyNote,
} from 'lucide-react';
import { CATALOG } from '../../i18n/catalog';
import type { CanvasTool } from '../../store/workbench-store';
import {
  IconActivityBox,
  IconDfdExternal,
  IconDfdProcess,
  IconDfdStore,
  IconIcomArrow,
  IconIdef3Junction,
  IconSquiggle,
} from './BpwinIcons';
import { useWorkbenchRuntime, useWorkbenchSelector } from './WorkbenchContext';

interface ToolDef {
  id: CanvasTool;
  label: string;
  icon: React.ReactNode;
}

export function ToolPalette() {
  const { store } = useWorkbenchRuntime();
  const locale = useWorkbenchSelector((s) => s.locale);
  const showToolbox = useWorkbenchSelector((s) => s.showToolbox);
  const activeTool = useWorkbenchSelector((s) => s.activeTool);
  const activeWindowId = useWorkbenchSelector((s) => s.activeWindowId);
  const floatingToolbox = useWorkbenchSelector((s) => s.floatingToolbox);
  const doc = useWorkbenchSelector((s) => s.doc);

  const selection = useWorkbenchSelector((s) => s.selection);

  const dragRef = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null);

  if (!showToolbox) return null;

  const model = doc.models[0];
  const t = CATALOG[locale].toolbox;
  const diag = model.diagrams.find((d) => d.id === activeWindowId);
  const notation = diag?.notation ?? 'IDEF0';

  const parentDiagramId = (() => {
    const dec = model.decompositions.find((d) => d.child === activeWindowId);
    if (!dec) return null;
    return model.diagrams.find((d) => d.nodes.some((n) => n.id === dec.parentNode))?.id ?? null;
  })();

  const selectedNodeId = selection?.ids.find((id) =>
    diag?.nodes.some((n) => n.id === id),
  );
  const childDiagramId = selectedNodeId
    ? model.decompositions.find((d) => d.parentNode === selectedNodeId)?.child ?? null
    : null;

  const tools: ToolDef[] = [{ id: 'select', label: t.select, icon: <MousePointer className="w-4 h-4" /> }];

  if (notation === 'IDEF0' || notation === 'FEO') {
    tools.push(
      { id: 'activity', label: t.activity, icon: <IconActivityBox /> },
      { id: 'arrow', label: t.arrow, icon: <IconIcomArrow /> },
      { id: 'tunnel', label: t.tunnel, icon: <Spline className="w-4 h-4 text-slate-800" /> },
      { id: 'squiggle', label: t.squiggle, icon: <IconSquiggle /> },
      { id: 'borderArrow', label: t.borderArrow, icon: <ArrowUpRight className="w-4 h-4 text-emerald-700" /> },
      { id: 'branch', label: t.branch, icon: <GitBranch className="w-4 h-4 text-slate-800" /> },
      { id: 'join', label: t.join, icon: <GitMerge className="w-4 h-4 text-slate-800" /> },
      { id: 'note', label: t.note, icon: <StickyNote className="w-4 h-4 text-amber-600" /> },
    );
  } else if (notation === 'DFD') {
    tools.push(
      { id: 'process', label: t.process, icon: <IconDfdProcess /> },
      { id: 'external', label: t.external, icon: <IconDfdExternal /> },
      { id: 'store', label: t.store, icon: <IconDfdStore /> },
      { id: 'dataFlow', label: t.dataFlow, icon: <IconIcomArrow /> },
      { id: 'dataFlowBidirectional', label: t.dataFlowBidirectional, icon: <ArrowLeftRight className="w-4 h-4 text-emerald-700" /> },
      { id: 'tunnel', label: t.tunnel, icon: <Spline className="w-4 h-4 text-slate-800" /> },
      { id: 'squiggle', label: t.squiggle, icon: <IconSquiggle /> },
      { id: 'borderArrow', label: t.borderArrow, icon: <ArrowUpRight className="w-4 h-4 text-emerald-700" /> },
      { id: 'note', label: t.note, icon: <StickyNote className="w-4 h-4 text-amber-600" /> },
    );
  } else if (notation === 'IDEF3') {
    tools.push(
      { id: 'uow', label: t.uow, icon: <IconActivityBox /> },
      { id: 'junction', label: t.junction, icon: <IconIdef3Junction /> },
      { id: 'referent', label: t.referent, icon: <FileCode2 className="w-4 h-4 text-slate-800" /> },
      { id: 'precedence', label: t.precedence, icon: <ArrowRight className="w-4 h-4 text-slate-900" /> },
      { id: 'objectFlow', label: t.objectFlow, icon: <ArrowRight className="w-4 h-4 text-blue-800" /> },
      { id: 'relational', label: t.relational, icon: <Link2 className="w-4 h-4 text-slate-700" /> },
      { id: 'squiggle', label: t.squiggle, icon: <IconSquiggle /> },
      { id: 'note', label: t.note, icon: <StickyNote className="w-4 h-4 text-amber-600" /> },
    );
  } else if (notation === 'IDEF3_OSTN') {
    tools.push(
      { id: 'objectState', label: t.objectState, icon: <CircleDot className="w-4 h-4 text-blue-800" /> },
      { id: 'junction', label: t.junction, icon: <IconIdef3Junction /> },
      { id: 'referent', label: t.referent, icon: <FileCode2 className="w-4 h-4 text-slate-800" /> },
      { id: 'stateTransition', label: t.stateTransition, icon: <ArrowRight className="w-4 h-4 text-slate-900" /> },
      { id: 'relational', label: t.relational, icon: <Link2 className="w-4 h-4 text-slate-700" /> },
      { id: 'squiggle', label: t.squiggle, icon: <IconSquiggle /> },
      { id: 'note', label: t.note, icon: <StickyNote className="w-4 h-4 text-amber-600" /> },
    );
  } else if (notation === 'ORG_CHART') {
    tools.push(
      { id: 'orgUnit', label: locale === 'ru' ? 'Подразделение' : 'Org Unit', icon: <IconActivityBox /> },
      { id: 'orgLink', label: locale === 'ru' ? 'Подчинение' : 'Org Link', icon: <IconIcomArrow /> },
      { id: 'note', label: t.note, icon: <StickyNote className="w-4 h-4 text-amber-600" /> },
    );
  }

  return (
    <aside
      data-testid="tool-palette"
      style={
        floatingToolbox.floating
          ? {
              position: 'fixed',
              left: floatingToolbox.x,
              top: floatingToolbox.y,
              zIndex: 45,
            }
          : { position: 'static' }
      }
      className="w-[110px] shrink-0 bpwin-raised flex flex-col select-none shadow-md"
    >
      <div
        onPointerDown={(ev) => {
          if (!floatingToolbox.floating) return;
          (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId);
          dragRef.current = {
            sx: ev.clientX,
            sy: ev.clientY,
            ox: floatingToolbox.x,
            oy: floatingToolbox.y,
          };
        }}
        onPointerMove={(ev) => {
          if (!dragRef.current) return;
          store.getState().setFloatingToolbox({
            x: Math.max(0, dragRef.current.ox + (ev.clientX - dragRef.current.sx)),
            y: Math.max(40, dragRef.current.oy + (ev.clientY - dragRef.current.sy)),
          });
        }}
        onPointerUp={() => {
          dragRef.current = null;
        }}
        className={`bpwin-titlebar-active px-1.5 py-0.5 text-[11px] font-semibold flex items-center justify-between ${
          floatingToolbox.floating ? 'cursor-move' : ''
        }`}
      >
        <span className="truncate">{t.title}</span>
        <button
          type="button"
          data-testid="toolbox-float-toggle"
          title={locale === 'ru' ? 'Открепить / Прикрепить' : 'Float / Dock Palette'}
          onPointerDown={(ev) => ev.stopPropagation()}
          onClick={(ev) => {
            ev.stopPropagation();
            store.getState().setFloatingToolbox({ floating: !floatingToolbox.floating });
          }}
          className="bpwin-btn p-0.5 text-slate-900"
        >
          <Pin className="w-2.5 h-2.5" />
        </button>
      </div>
      <div className="p-1 grid grid-cols-2 gap-1 content-start overflow-y-auto">
        {tools.map((tool) => (
          <button
            key={tool.id}
            type="button"
            data-testid={`tool-${tool.id}`}
            data-active={activeTool === tool.id}
            onClick={() => store.getState().setActiveTool(tool.id)}
            title={tool.label}
            className="bpwin-btn p-1.5 flex flex-col items-center justify-center gap-0.5 text-[10px] leading-tight"
          >
            {tool.icon}
            <span className="truncate w-full text-center">{tool.label}</span>
          </button>
        ))}
      </div>
      <div className="mt-auto p-1 border-t border-[#808080] grid grid-cols-2 gap-1">
        <button
          type="button"
          data-testid="tool-go-parent"
          disabled={!parentDiagramId}
          onClick={() => parentDiagramId && store.getState().openDiagramWindow(parentDiagramId)}
          title={t.goParent}
          className={`bpwin-btn p-1 flex flex-col items-center justify-center gap-0.5 text-[9px] leading-tight ${
            !parentDiagramId ? 'opacity-40 cursor-not-allowed' : ''
          }`}
        >
          <ArrowUpFromLine className="w-3.5 h-3.5 text-slate-800" />
          <span className="truncate w-full text-center">{t.goParent}</span>
        </button>
        <button
          type="button"
          data-testid="tool-go-child"
          disabled={!selectedNodeId && !childDiagramId}
          onClick={() => {
            if (childDiagramId) {
              store.getState().openDiagramWindow(childDiagramId);
            } else if (selectedNodeId) {
              store.getState().setActiveDialog({ kind: 'decompose', nodeId: selectedNodeId as never });
            }
          }}
          title={t.goChild}
          className={`bpwin-btn p-1 flex flex-col items-center justify-center gap-0.5 text-[9px] leading-tight ${
            !selectedNodeId && !childDiagramId ? 'opacity-40 cursor-not-allowed' : ''
          }`}
        >
          <CornerDownRight className="w-3.5 h-3.5 text-blue-900" />
          <span className="truncate w-full text-center">{t.goChild}</span>
        </button>
      </div>
    </aside>
  );
}
