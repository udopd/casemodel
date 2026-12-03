'use client';

import {
  BookOpen,
  ClipboardPaste,
  Copy,
  FileCode2,
  FilePlus2,
  FileText,
  FolderKanban,
  FolderOpen,
  Frame,
  GitBranch,
  Maximize2,
  Network,
  PanelLeft,
  PanelRight,
  Redo2,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Undo2,
  Wrench,
  ZoomIn,
} from 'lucide-react';
import { WORKBENCH_COPY_RU } from '@/i18n/ru';

export interface StandardToolbarProps {
  readonly readOnly: boolean;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly hasSelection: boolean;
  readonly hasNodeClipboard: boolean;
  readonly explorerOpen: boolean;
  readonly toolboxOpen: boolean;
  readonly inspectorOpen: boolean;
  readonly frameVisible: boolean;
  readonly nodeTreeOpen: boolean;
  readonly zoomPercent: number;
  readonly hasAutoLayout: boolean;
  readonly canSave: boolean;
  readonly onNewProject: () => void;
  readonly onOpenFiles: () => void;
  readonly onSave: () => void;
  readonly onUndo: () => void;
  readonly onRedo: () => void;
  readonly onCopySelection: () => void;
  readonly onPasteClipboard: () => void;
  readonly onDeleteSelection: () => void;
  readonly onOpenDiagramManager: () => void;
  readonly onToggleNodeTree: () => void;
  readonly onOpenGoToActivity: () => void;
  readonly onZoomToBorder: () => void;
  readonly onOpenZoomDialog: () => void;
  readonly onToggleExplorer: () => void;
  readonly onToggleToolbox: () => void;
  readonly onToggleInspector: () => void;
  readonly onToggleFrame: () => void;
  readonly onOpenConsistencyReport: () => void;
  readonly onAutoLayout: () => void;
  readonly onExportSvg: () => void;
  readonly onExportPdf: () => void;
  readonly onOpenSearch: () => void;
}

const bp = WORKBENCH_COPY_RU.bpwin;
const tb = WORKBENCH_COPY_RU.toolbar;

export function StandardToolbar({
  readOnly,
  canUndo,
  canRedo,
  hasSelection,
  hasNodeClipboard,
  explorerOpen,
  toolboxOpen,
  inspectorOpen,
  frameVisible,
  nodeTreeOpen,
  zoomPercent,
  hasAutoLayout,
  canSave,
  onNewProject,
  onOpenFiles,
  onSave,
  onUndo,
  onRedo,
  onCopySelection,
  onPasteClipboard,
  onDeleteSelection,
  onOpenDiagramManager,
  onToggleNodeTree,
  onOpenGoToActivity,
  onZoomToBorder,
  onOpenZoomDialog,
  onToggleExplorer,
  onToggleToolbox,
  onToggleInspector,
  onToggleFrame,
  onOpenConsistencyReport,
  onAutoLayout,
  onExportSvg,
  onExportPdf,
  onOpenSearch,
}: StandardToolbarProps) {
  return (
    <div
      role="toolbar"
      aria-label={bp.stdToolbarLabel}
      data-testid="bpwin-standard-toolbar"
      className="bpwin-std-toolbar"
    >
      {/* File group (BPwin 25200..25203) */}
      <button
        type="button"
        className="bpwin-icon-btn"
        data-testid="std-new-project"
        title={tb.newProject}
        aria-label={tb.newProject}
        onClick={onNewProject}
      >
        <FilePlus2 size={15} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="bpwin-icon-btn"
        data-testid="std-open-files"
        title={tb.files}
        aria-label={tb.files}
        onClick={onOpenFiles}
      >
        <FolderOpen size={15} aria-hidden="true" />
      </button>
      {canSave && (
        <button
          type="button"
          className="bpwin-icon-btn"
          data-testid="std-save"
          title={`${tb.saveLocal} (Ctrl+S)`}
          aria-label={tb.saveLocal}
          disabled={readOnly}
          onClick={onSave}
        >
          <Save size={15} aria-hidden="true" />
        </button>
      )}

      <span className="bpwin-tb-sep" aria-hidden="true" />

      {/* Edit group */}
      <button
        type="button"
        className="bpwin-icon-btn"
        data-testid="std-undo"
        title={`${tb.undo} (Ctrl+Z)`}
        aria-label={tb.undo}
        disabled={!canUndo || readOnly}
        onClick={onUndo}
      >
        <Undo2 size={15} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="bpwin-icon-btn"
        data-testid="std-redo"
        title={`${tb.redo} (Ctrl+Y)`}
        aria-label={tb.redo}
        disabled={!canRedo || readOnly}
        onClick={onRedo}
      >
        <Redo2 size={15} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="bpwin-icon-btn"
        data-testid="std-copy"
        title={`${bp.menus.copy} (Ctrl+C)`}
        aria-label={bp.menus.copy}
        disabled={!hasSelection}
        onClick={onCopySelection}
      >
        <Copy size={15} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="bpwin-icon-btn"
        data-testid="std-paste"
        title={`${bp.menus.paste} (Ctrl+V)`}
        aria-label={bp.menus.paste}
        disabled={!hasNodeClipboard || readOnly}
        onClick={onPasteClipboard}
      >
        <ClipboardPaste size={15} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="bpwin-icon-btn"
        data-testid="std-delete"
        title={`${WORKBENCH_COPY_RU.inspector.deleteSelected} (Del)`}
        aria-label={WORKBENCH_COPY_RU.inspector.deleteSelected}
        disabled={!hasSelection || readOnly}
        onClick={onDeleteSelection}
      >
        <Trash2 size={15} aria-hidden="true" />
      </button>

      <span className="bpwin-tb-sep" aria-hidden="true" />

      {/* Navigation & View group */}
      <button
        type="button"
        className="bpwin-icon-btn"
        data-testid="std-diagram-manager"
        title={bp.menus.diagramManager}
        aria-label={bp.menus.diagramManager}
        onClick={onOpenDiagramManager}
      >
        <FolderKanban size={15} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="bpwin-icon-btn"
        data-testid="std-node-tree"
        title={bp.menus.nodeTree}
        aria-label={bp.menus.nodeTree}
        aria-pressed={nodeTreeOpen}
        onClick={onToggleNodeTree}
      >
        <Network size={15} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="bpwin-icon-btn"
        data-testid="std-goto-activity"
        title={`${bp.menus.goToActivity} (Ctrl+G)`}
        aria-label={bp.menus.goToActivity}
        onClick={onOpenGoToActivity}
      >
        <GitBranch size={15} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="bpwin-icon-btn"
        data-testid="std-zoom-border"
        title={bp.menus.zoomToBorder}
        aria-label={bp.menus.zoomToBorder}
        disabled={nodeTreeOpen}
        onClick={onZoomToBorder}
      >
        <Maximize2 size={15} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="bpwin-icon-btn"
        data-testid="std-zoom-dialog"
        title={bp.menus.zoom}
        aria-label={bp.menus.zoom}
        disabled={nodeTreeOpen}
        onClick={onOpenZoomDialog}
      >
        <ZoomIn size={15} aria-hidden="true" />
        <span className="font-mono text-[10.5px]">{zoomPercent}%</span>
      </button>

      <span className="bpwin-tb-sep" aria-hidden="true" />

      {/* Panels group (Model Explorer, Toolbox, Inspector, KIT Frame) */}
      <button
        type="button"
        className="bpwin-icon-btn"
        data-testid="std-explorer-toggle"
        title={tb.explorerToggle}
        aria-label={tb.explorerToggle}
        aria-pressed={explorerOpen}
        onClick={onToggleExplorer}
      >
        <PanelLeft size={15} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="bpwin-icon-btn"
        data-testid="std-toolbox-toggle"
        title={bp.menus.toolbox}
        aria-label={bp.menus.toolbox}
        aria-pressed={toolboxOpen}
        onClick={onToggleToolbox}
      >
        <Wrench size={15} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="bpwin-icon-btn"
        data-testid="std-inspector-toggle"
        title={tb.inspectorToggle}
        aria-label={tb.inspectorToggle}
        aria-pressed={inspectorOpen}
        onClick={onToggleInspector}
      >
        <PanelRight size={15} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="bpwin-icon-btn"
        data-testid="std-frame-toggle"
        title={tb.frameToggle}
        aria-label={tb.frameToggle}
        aria-pressed={frameVisible}
        disabled={readOnly}
        onClick={onToggleFrame}
      >
        <Frame size={15} aria-hidden="true" />
      </button>

      <span className="bpwin-tb-sep" aria-hidden="true" />

      {/* Reports, Layout, Export, Search */}
      <button
        type="button"
        className="bpwin-icon-btn"
        data-testid="std-consistency-report"
        title={bp.menus.consistencyReport}
        aria-label={bp.menus.consistencyReport}
        onClick={onOpenConsistencyReport}
      >
        <ShieldCheck size={15} aria-hidden="true" />
      </button>
      {hasAutoLayout && (
        <button
          type="button"
          className="bpwin-icon-btn"
          data-testid="std-auto-layout"
          title={`${tb.autoLayout} (F12)`}
          aria-label={tb.autoLayout}
          disabled={readOnly || nodeTreeOpen}
          onClick={onAutoLayout}
        >
          <Sparkles size={15} aria-hidden="true" />
        </button>
      )}
      <button
        type="button"
        className="bpwin-icon-btn"
        data-testid="std-export-svg"
        title={tb.exportSvg}
        aria-label={tb.exportSvg}
        onClick={onExportSvg}
      >
        <FileCode2 size={15} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="bpwin-icon-btn"
        data-testid="std-export-pdf"
        title={tb.exportPdf}
        aria-label={tb.exportPdf}
        onClick={onExportPdf}
      >
        <FileText size={15} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="bpwin-icon-btn ml-auto"
        data-testid="std-search"
        title={`${WORKBENCH_COPY_RU.search.title} (Ctrl+K)`}
        aria-label={WORKBENCH_COPY_RU.search.title}
        onClick={onOpenSearch}
      >
        <Search size={15} aria-hidden="true" />
        <span className="hidden md:inline">Поиск</span>
      </button>
      <span className="hidden items-center gap-1 pr-1 text-[10.5px] text-slate-400 xl:inline-flex">
        <BookOpen size={12} aria-hidden="true" />
        <span>BPwin UX</span>
      </span>
    </div>
  );
}
