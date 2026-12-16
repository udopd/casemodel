'use client';

import { useRef } from 'react';
import { useStore } from 'zustand';
import {
  ArrowUpFromLine,
  CheckCircle2,
  ZoomIn,
  ZoomOut,
  FileText,
  GitFork,
  Grid3x3,
  Image as ImageIcon,
  LayoutGrid,
  Redo2,
  Sparkles,
  Tags,
  Undo2,
} from 'lucide-react';
import {
  IconAbcCoin,
  IconNodeTree,
  IconSquiggle,
  IconSwimLanes,
} from './BpwinIcons';
import { NativeToolGlyph } from './NativeToolGlyph';
import { CATALOG } from '../../i18n/catalog';
import { useWorkbenchRuntime, useWorkbenchSelector } from './WorkbenchContext';

export function StandardToolbar({
  visible,
  showExtensions,
  onToggleModelMart,
}: {
  visible: boolean;
  showExtensions: boolean;
  onToggleModelMart: () => void;
}) {
  const picker = useRef<HTMLInputElement>(null);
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
    <>
      {visible && <div className="desktop-strip standard-strip" data-testid="standard-toolbar">
      {/* Standard BPwin command band */}
      <button
        type="button"
        className={btnCls}
        title={t.fileMenu.newModel}
        onClick={() => store.getState().setActiveDialog({ kind: 'newModel' })}
      >
        <NativeToolGlyph toolbar="standard" cell={0} />
      </button>
      <button
        type="button"
        className={btnCls}
        data-testid="toolbar-open"
        title={locale === 'ru' ? 'Открыть модель (Ctrl+O)' : 'Open model (Ctrl+O)'}
        onClick={() => picker.current?.click()}
      >
        <NativeToolGlyph toolbar="standard" cell={1} />
      </button>
      <button
        type="button"
        data-testid="toolbar-save"
        className={btnCls}
        title={t.fileMenu.saveNow}
        onClick={() => void rt.triggerSaveNow()}
      >
        <NativeToolGlyph toolbar="standard" cell={2} />
      </button>

      <span className="tool-band-divider" aria-hidden="true" />

      <button
        type="button"
        data-testid="toolbar-print-preview"
        className={btnCls}
        title={locale === 'ru' ? 'Предпросмотр печати (Тайлинг)' : 'Print Preview (Tiling)'}
        onClick={() => store.getState().setActiveDialog({ kind: 'printPreview' })}
      >
        <NativeToolGlyph toolbar="standard" cell={3} />
      </button>
      <button
        type="button"
        data-testid="toolbar-rtb"
        className={btnCls}
        title={locale === 'ru' ? 'Конструктор отчётов (RTB)' : 'Report Template Builder'}
        onClick={() => store.getState().setActiveDialog({ kind: 'rtb' })}
      >
        <NativeToolGlyph toolbar="standard" cell={5} />
      </button>
      <input hidden type="file" ref={picker} accept=".json,.bpw.json,.bp1,.idl,.bpx,.xml"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (file) void rt.triggerImportFile(file);
        }}
      />
      <select
        data-testid="toolbar-zoom"
        aria-label={t.viewMenu.zoomDialog}
        value={zoomPercent}
        onChange={(event) => {
          if (event.target.value === 'custom') store.getState().setActiveDialog({ kind: 'zoom' });
          else store.getState().setZoomPercent(Number(event.target.value));
        }}
      >
        {Array.from(new Set([25, 50, 75, 100, 125, 150, 175, 200, zoomPercent]))
          .sort((a, b) => a - b)
          .map((z) => <option key={z} value={z}>{z}%</option>)}
        <option value="custom">{t.viewMenu.zoomDialog}</option>
      </select>
      <button type="button" className={btnCls} data-testid="toolbar-fit"
        title={locale === 'ru' ? 'Показать лист целиком' : 'Fit page'}
        onClick={() => store.getState().requestFitPage()}>
        <NativeToolGlyph toolbar="standard" cell={6} />
      </button>
      <button type="button" className={btnCls} title={t.viewMenu.zoomDialog}
        onClick={() => store.getState().setActiveDialog({ kind: 'zoom' })}>
        <NativeToolGlyph toolbar="standard" cell={7} />
      </button>
      <button type="button" className={btnCls} title={locale === 'ru' ? 'Проверка орфографии (F7)' : 'Spelling (F7)'}
        onClick={() => store.getState().setActiveDialog({ kind: 'spelling' })}>
        <NativeToolGlyph toolbar="standard" cell={8} />
      </button>
      <button type="button" className={btnCls} title={t.viewMenu.explorer}
        onClick={() => store.getState().togglePanel('explorer')}>
        <NativeToolGlyph toolbar="standard" cell={9} />
      </button>
      <button type="button" className={btnCls} title={locale === 'ru' ? 'Панель ModelMart' : 'ModelMart toolbar'}
        onClick={onToggleModelMart}>
        <NativeToolGlyph toolbar="standard" cell={10} />
      </button>
      </div>}
      {showExtensions && <div className="desktop-strip extension-strip" data-testid="extension-toolbar"
        role="group" aria-label={locale === 'ru' ? 'Дополнительные инструменты' : 'Additional Tools'}>
      <button type="button" className={btnCls} title={locale === 'ru' ? 'Увеличить' : 'Zoom in'}
        disabled={zoomPercent >= 200} onClick={() => store.getState().setZoomPercent(zoomPercent + 10)}>
        <ZoomIn />
      </button>
      <button type="button" className={btnCls} title={locale === 'ru' ? 'Уменьшить' : 'Zoom out'}
        disabled={zoomPercent <= 25} onClick={() => store.getState().setZoomPercent(zoomPercent - 10)}>
        <ZoomOut />
      </button>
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

      <span className="tool-band-divider" aria-hidden="true" />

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

      <span className="tool-band-divider" aria-hidden="true" />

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

      <span className="tool-band-divider" aria-hidden="true" />

      {/* Check, Reports & Exports */}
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

      </div>}
    </>
  );
}
