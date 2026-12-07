'use client';

import { useStore } from 'zustand';
import {
  ArrowUpFromLine,
  BookOpen,
  CheckCircle2,
  FilePlus2,
  FileText,
  FolderOpen,
  GitFork,
  Grid3x3,
  Image as ImageIcon,
  LayoutGrid,
  Printer,
  Redo2,
  Save,
  Sparkles,
  Tags,
  Undo2,
} from 'lucide-react';
import {
  IconAbcCoin,
  IconNodeTree,
  IconReportRtb,
  IconSquiggle,
  IconSwimLanes,
} from './BpwinIcons';
import { CATALOG } from '../../i18n/catalog';
import { useWorkbenchRuntime, useWorkbenchSelector } from './WorkbenchContext';

export function StandardToolbar() {
  const rt = useWorkbenchRuntime();
  const { store } = rt;
  const locale = useWorkbenchSelector((s) => s.locale);
  const doc = useWorkbenchSelector((s) => s.doc);
  const activeWindowId = useWorkbenchSelector((s) => s.activeWindowId);
  const selection = useWorkbenchSelector((s) => s.selection);
  const showGrid = useWorkbenchSelector((s) => s.showGrid);
  const showSquiggles = useWorkbenchSelector((s) => s.showSquiggles);
  const showAbcOverlay = useWorkbenchSelector((s) => s.showAbcOverlay);
  const zoomPercent = useWorkbenchSelector((s) => s.zoomPercent);
  const canUndo = useStore(store.temporal, (s) => s.pastStates.length > 0);
  const canRedo = useStore(store.temporal, (s) => s.futureStates.length > 0);

  const t = CATALOG[locale];
  const model = doc.models[0];
  const activeDiagram = model.diagrams.find((d) => d.id === activeWindowId);
  const selectedNode = selection?.ids.find((id) =>
    activeDiagram?.nodes.some((n) => n.id === id),
  );
  const parentDiagramId = (() => {
    const dec = model.decompositions.find((d) => d.child === activeWindowId);
    if (!dec) return null;
    return model.diagrams.find((d) => d.nodes.some((n) => n.id === dec.parentNode))?.id ?? null;
  })();

  const btnCls = 'bpwin-tool-btn p-1 rounded-[1px] flex items-center gap-1 text-[11px]';

  return (
    <div className="bg-[#D4D0C8] border-b border-[#808080] px-1.5 py-1 flex flex-wrap items-center gap-1 select-none">
      {/* File group */}
      <button
        type="button"
        className={btnCls}
        title={t.fileMenu.newModel}
        onClick={() => store.getState().setActiveDialog({ kind: 'newModel' })}
      >
        <FilePlus2 className="w-4 h-4 text-slate-800" />
      </button>
      <button
        type="button"
        className={btnCls}
        title={t.fileMenu.exportJson}
        onClick={() => void rt.triggerExport({ format: 'json', scope: { kind: 'project' } })}
      >
        <FolderOpen className="w-4 h-4 text-amber-700" />
      </button>
      <button
        type="button"
        data-testid="toolbar-save"
        className={btnCls}
        title={t.fileMenu.saveNow}
        onClick={() => void rt.triggerSaveNow()}
      >
        <Save className="w-4 h-4 text-blue-800" />
      </button>

      <div className="w-[1px] h-5 bg-[#808080] mx-0.5" />

      {/* Undo / Redo */}
      <button
        type="button"
        data-testid="toolbar-undo"
        disabled={!canUndo}
        className={`${btnCls} ${!canUndo ? 'opacity-40 cursor-not-allowed' : ''}`}
        title={t.editMenu.undo}
        onClick={() => store.getState().undoDoc()}
      >
        <Undo2 className="w-4 h-4" />
      </button>
      <button
        type="button"
        data-testid="toolbar-redo"
        disabled={!canRedo}
        className={`${btnCls} ${!canRedo ? 'opacity-40 cursor-not-allowed' : ''}`}
        title={t.editMenu.redo}
        onClick={() => store.getState().redoDoc()}
      >
        <Redo2 className="w-4 h-4" />
      </button>

      <div className="w-[1px] h-5 bg-[#808080] mx-0.5" />

      {/* BPwin Hierarchy & Diagrams */}
      <button
        type="button"
        disabled={!parentDiagramId}
        className={`${btnCls} ${!parentDiagramId ? 'opacity-40 cursor-not-allowed' : ''}`}
        title={t.diagramMenu.goUp}
        onClick={() => parentDiagramId && store.getState().openDiagramWindow(parentDiagramId)}
      >
        <ArrowUpFromLine className="w-4 h-4 text-slate-800" />
      </button>
      <button
        type="button"
        data-testid="toolbar-decompose"
        disabled={!selectedNode}
        className={`${btnCls} ${!selectedNode ? 'opacity-40 cursor-not-allowed' : ''}`}
        title={t.diagramMenu.decompose}
        onClick={() =>
          selectedNode && store.getState().setActiveDialog({ kind: 'decompose', nodeId: selectedNode as never })
        }
      >
        <GitFork className="w-4 h-4 text-blue-900" />
        <span className="hidden sm:inline">{locale === 'ru' ? 'Декомп.' : 'Decompose'}</span>
      </button>
      <button
        type="button"
        data-testid="toolbar-nodetree"
        className={btnCls}
        title={t.diagramMenu.addNodeTree}
        onClick={() => store.getState().setActiveDialog({ kind: 'createNodeTree' })}
      >
        <IconNodeTree size={16} />
      </button>
      <button
        type="button"
        data-testid="toolbar-dictionary"
        className={btnCls}
        title={t.dictionaryMenu.arrowDict}
        onClick={() => store.getState().setActiveDialog({ kind: 'dictionary', tab: 'flow' })}
      >
        <BookOpen className="w-4 h-4 text-indigo-900" />
      </button>
      <button
        type="button"
        data-testid="toolbar-roles"
        className={btnCls}
        title={locale === 'ru' ? 'Роли и дорожки (Swim Lanes)' : 'Roles & Swim Lanes'}
        onClick={() => store.getState().setActiveDialog({ kind: 'rolesSwimLanes' })}
      >
        <IconSwimLanes size={16} />
      </button>
      <button
        type="button"
        data-testid="toolbar-udp"
        className={btnCls}
        title={locale === 'ru' ? 'Свойства UDP' : 'UDP Definitions'}
        onClick={() => store.getState().setActiveDialog({ kind: 'udpEditor' })}
      >
        <Tags className="w-4 h-4 text-teal-800" />
      </button>

      <div className="w-[1px] h-5 bg-[#808080] mx-0.5" />

      {/* Layout, Grid, Squiggles, ABC */}
      <button
        type="button"
        className={btnCls}
        title={t.diagramMenu.autoLayout}
        onClick={() => void rt.triggerAutoLayout(activeWindowId)}
      >
        <Sparkles className="w-4 h-4 text-purple-800" />
      </button>
      <button
        type="button"
        data-active={showGrid}
        className={btnCls}
        title={t.viewMenu.grid}
        onClick={() => store.getState().togglePanel('grid')}
      >
        <Grid3x3 className="w-4 h-4" />
      </button>
      <button
        type="button"
        data-active={showSquiggles}
        className={btnCls}
        title={t.viewMenu.squiggles}
        onClick={() => store.getState().togglePanel('squiggles')}
      >
        <IconSquiggle size={16} />
      </button>
      <button
        type="button"
        data-testid="toolbar-abc"
        className={btnCls}
        title={locale === 'ru' ? 'Стоимостной анализ ABC' : 'ABC Costing'}
        onClick={() => store.getState().setActiveDialog({ kind: 'abcCosting' })}
      >
        <IconAbcCoin size={16} />
      </button>
      <button
        type="button"
        data-testid="toolbar-abc-overlay"
        data-active={showAbcOverlay}
        className={btnCls}
        title={locale === 'ru' ? 'Показать/скрыть стоимость ABC на блоках' : 'Toggle ABC Cost Overlay'}
        onClick={() => store.getState().togglePanel('abcOverlay')}
      >
        <span className="bpwin-mono text-[10px] font-bold text-amber-900 px-0.5">ABC$</span>
      </button>
      <button
        type="button"
        className={btnCls}
        title={t.windowMenu.tileV}
        onClick={() => store.getState().arrangeWindows('tileV')}
      >
        <LayoutGrid className="w-4 h-4" />
      </button>

      <div className="w-[1px] h-5 bg-[#808080] mx-0.5" />

      {/* Check, Reports & Exports */}
      <button
        type="button"
        data-testid="toolbar-rtb"
        className={btnCls}
        title={locale === 'ru' ? 'Конструктор отчётов (RTB)' : 'Report Template Builder'}
        onClick={() => store.getState().setActiveDialog({ kind: 'rtb' })}
      >
        <IconReportRtb size={16} />
      </button>
      <button
        type="button"
        data-testid="toolbar-print-preview"
        className={btnCls}
        title={locale === 'ru' ? 'Предпросмотр печати (Тайлинг)' : 'Print Preview (Tiling)'}
        onClick={() => store.getState().setActiveDialog({ kind: 'printPreview' })}
      >
        <Printer className="w-4 h-4 text-slate-800" />
      </button>
      <button
        type="button"
        data-testid="toolbar-check"
        className={btnCls}
        title={t.modelMenu.checkModel}
        onClick={() => void rt.triggerCheckModel()}
      >
        <CheckCircle2 className="w-4 h-4 text-emerald-700" />
      </button>
      <button
        type="button"
        data-testid="toolbar-export-svg"
        className={btnCls}
        title="SVG"
        onClick={() =>
          void rt.triggerExport({ format: 'svg', scope: { kind: 'diagram', diagramId: activeWindowId } })
        }
      >
        <span className="bpwin-mono text-[10px] font-bold px-0.5">SVG</span>
      </button>
      <button
        type="button"
        data-testid="toolbar-export-png"
        className={btnCls}
        title="PNG"
        onClick={() =>
          void rt.triggerExport({ format: 'png', scope: { kind: 'diagram', diagramId: activeWindowId } })
        }
      >
        <ImageIcon className="w-4 h-4 text-teal-800" />
      </button>
      <button
        type="button"
        data-testid="toolbar-export-pdf"
        className={btnCls}
        title="PDF"
        onClick={() => void rt.triggerExport({ format: 'pdf', scope: { kind: 'model', modelId: model.id } })}
      >
        <FileText className="w-4 h-4 text-rose-800" />
      </button>

      <div className="ml-auto flex items-center gap-1 text-[11px]">
        <span className="bpwin-sunken px-1.5 py-0.5 bpwin-mono text-[11px] bg-white">
          {zoomPercent}%
        </span>
      </div>
    </div>
  );
}
