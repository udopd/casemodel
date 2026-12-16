'use client';

import { useRef } from 'react';
import { Pin } from 'lucide-react';
import { CATALOG } from '../../i18n/catalog';
import type { CanvasTool } from '../../store/workbench-store';
import { NativeToolGlyph } from './NativeToolGlyph';
import { formatToolTitle } from './shortcuts';
import { useWorkbenchRuntime, useWorkbenchSelector } from './WorkbenchContext';

interface ToolDef {
  id: CanvasTool;
  label: string;
  cell: number;
}

export function ToolPalette({ showExtensions }: { showExtensions: boolean }) {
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

  const selectedNodeId = diag?.nodes.find(n =>
    selection?.ids.some(id => id === n.id) &&
    (n.kind === 'activity' || n.kind === 'process' || n.kind === 'uow'),
  )?.id;
  const childDiagramId = selectedNodeId
    ? model.decompositions.find((d) => d.parentNode === selectedNodeId)?.child ?? null
    : null;
  const parentDiagram = model.diagrams.find((diagram) => diagram.id === parentDiagramId);
  const siblings = parentDiagram?.nodes.flatMap((node) =>
    model.decompositions.filter((decomposition) => decomposition.parentNode === node.id).map((decomposition) => decomposition.child),
  ) ?? [];
  const sibling = siblings.length > 1 ? siblings[(siblings.indexOf(activeWindowId) + 1) % siblings.length] : undefined;

  const tools: ToolDef[] = [{ id: 'select', label: t.select, cell: 0 }];

  if (notation === 'IDEF0' || notation === 'FEO') {
    tools.push(
      { id: 'activity', label: t.activity, cell: 1 },
      { id: 'arrow', label: t.arrow, cell: 4 },
      { id: 'squiggle', label: t.squiggle, cell: 10 },
      { id: 'note', label: t.note, cell: 15 },
      { id: 'tunnel', label: t.tunnel, cell: 9 },
      { id: 'borderArrow', label: t.borderArrow, cell: 16 },
      { id: 'branch', label: t.branch, cell: 6 },
      { id: 'join', label: t.join, cell: 7 },
    );
  } else if (notation === 'DFD') {
    tools.push(
      { id: 'process', label: t.process, cell: diag?.notation === 'DFD' && diag.dfdStyle === 'yourdon' ? 2 : 3 },
      { id: 'dataFlow', label: t.dataFlow, cell: 4 },
      { id: 'squiggle', label: t.squiggle, cell: 10 },
      { id: 'external', label: t.external, cell: 11 },
      { id: 'store', label: t.store, cell: 12 },
      { id: 'note', label: t.note, cell: 15 },
      { id: 'dataFlowBidirectional', label: t.dataFlowBidirectional, cell: 7 },
      { id: 'tunnel', label: t.tunnel, cell: 9 },
      { id: 'borderArrow', label: t.borderArrow, cell: 16 },
    );
  } else if (notation === 'IDEF3') {
    tools.push(
      { id: 'uow', label: t.uow, cell: 1 },
      { id: 'precedence', label: t.precedence, cell: 4 },
      { id: 'squiggle', label: t.squiggle, cell: 10 },
      { id: 'referent', label: t.referent, cell: 13 },
      { id: 'junction', label: t.junction, cell: 14 },
      { id: 'note', label: t.note, cell: 15 },
      { id: 'objectFlow', label: t.objectFlow, cell: 6 },
      { id: 'relational', label: t.relational, cell: 5 },
    );
  } else if (notation === 'IDEF3_OSTN') {
    tools.push(
      { id: 'objectState', label: t.objectState, cell: 2 },
      { id: 'junction', label: t.junction, cell: 14 },
      { id: 'referent', label: t.referent, cell: 13 },
      { id: 'stateTransition', label: t.stateTransition, cell: 4 },
      { id: 'relational', label: t.relational, cell: 5 },
      { id: 'squiggle', label: t.squiggle, cell: 10 },
      { id: 'note', label: t.note, cell: 15 },
    );
  } else if (notation === 'ORG_CHART') {
    tools.push(
      { id: 'orgUnit', label: locale === 'ru' ? 'Подразделение' : 'Org Unit', cell: 1 },
      { id: 'orgLink', label: locale === 'ru' ? 'Подчинение' : 'Org Link', cell: 4 },
      { id: 'note', label: t.note, cell: 15 },
    );
  }

  const extensionTools = new Set<CanvasTool>([
    'tunnel', 'borderArrow', 'branch', 'join', 'dataFlowBidirectional', 'objectFlow', 'relational',
  ]);
  const renderTool = (tool: ToolDef) => (
    <button
      key={tool.id}
      type="button"
      data-testid={`tool-${tool.id}`}
      aria-pressed={activeTool === tool.id}
      data-active={activeTool === tool.id}
      onClick={() => store.getState().setActiveTool(tool.id)}
      title={formatToolTitle(tool.label, tool.id)}
      className="bpwin-btn p-1.5 flex flex-col items-center justify-center gap-0.5 text-[10px] leading-tight"
    >
      <NativeToolGlyph toolbar="modeling" cell={tool.cell} />
      <span className="truncate w-full text-center">{tool.label}</span>
    </button>
  );

  return (
    <aside
      data-testid="tool-palette"
      aria-label={t.title}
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
      className={floatingToolbox.floating ? "w-[110px] bpwin-raised select-none" : "desktop-strip modeling-strip"}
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
            x: Math.max(0, Math.min(ev.clientX - dragRef.current.sx + dragRef.current.ox, window.innerWidth - 110)),
            y: Math.max(0, Math.min(ev.clientY - dragRef.current.sy + dragRef.current.oy, window.innerHeight - 28)),
          });
        }}
        onLostPointerCapture={() => {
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
        {tools.filter((tool) => !extensionTools.has(tool.id)).map(renderTool)}
      </div>
      <div className="mt-auto p-1 border-t border-[#808080] grid grid-cols-2 gap-1">
        <button type="button" className="bpwin-btn" title={locale === 'ru' ? 'Перейти к соседней диаграмме' : 'Go to sibling diagram'}
          disabled={!sibling} onClick={() => sibling && store.getState().openDiagramWindow(sibling)}>
          <NativeToolGlyph toolbar="modeling" cell={18} />
        </button>
        <button type="button" className="bpwin-btn" title={locale === 'ru' ? 'Словарь диаграммы' : 'Diagram Dictionary Editor'}
          data-testid="toolbar-dictionary" onClick={() => store.getState().setActiveDialog({ kind: 'dictionary', tab: 'flow' })}>
          <NativeToolGlyph toolbar="modeling" cell={17} />
        </button>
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
          <NativeToolGlyph toolbar="modeling" cell={19} />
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
              store.getState().setActiveDialog({ kind: 'decompose', nodeId: selectedNodeId });
            }
          }}
          title={t.goChild}
          className={`bpwin-btn p-1 flex flex-col items-center justify-center gap-0.5 text-[9px] leading-tight ${
            !selectedNodeId && !childDiagramId ? 'opacity-40 cursor-not-allowed' : ''
          }`}
        >
          <NativeToolGlyph toolbar="modeling" cell={20} />
          <span className="truncate w-full text-center">{t.goChild}</span>
        </button>
      </div>
      {showExtensions && tools.some((tool) => extensionTools.has(tool.id)) && (
        <div className="tool-extensions p-1 grid grid-cols-2 gap-1">
          {tools.filter((tool) => extensionTools.has(tool.id)).map(renderTool)}
        </div>
      )}
    </aside>
  );
}
