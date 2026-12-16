'use client';

import { useEffect, useRef, useState } from 'react';
import type { NodeId, RelationId } from '../../core/schema/common/ids';
import {
  AboutDialog,
  AddTextOnlyDialog,
  BorderPromptDialog,
  BorderResolveDialog,
  CreateFeoDialog,
  CreateNodeTreeDialog,
  DecomposeDialog,
  DictionaryDialog,
  GoToActivityDialog,
  ImportConflictDialog,
  NewModelDialog,
  SelectJunctionDialog,
  ZoomDialog,
} from './dialogs/BpwinDialogs';
import { AbcCostingDialog } from './dialogs/AbcCostingDialog';
import { DiagramManagerDialog } from './dialogs/DiagramManagerDialog';
import { EntityAttributeDialog } from './dialogs/EntityAttributeDialog';
import { ModelSplitMergeDialog } from './dialogs/ModelSplitMergeDialog';
import { ModelMartDialog } from './dialogs/ModelMartDialog';
import { PrintPreviewDialog } from './dialogs/PrintPreviewDialog';
import {
  ActivityPropertiesDialog,
  ArrowPropertiesDialog,
  DiagramPropertiesDialog,
  ModelPropertiesDialog,
} from './dialogs/PropertyDialogs';
import { ReportTemplateBuilderDialog } from './dialogs/ReportTemplateBuilderDialog';
import { RolesAndSwimLanesDialog } from './dialogs/RolesAndSwimLanesDialog';
import {
  AddOrgChartDialog,
  GoToDiagramDialog,
  PreferencesDialog,
  SpellingCheckerDialog,
} from './dialogs/SpellingAndPreferencesDialogs';
import { StandardReportsDialog } from './dialogs/StandardReportsDialog';
import { ShortcutsDialog } from './dialogs/ShortcutsDialog';
import { UdpEditorDialog } from './dialogs/UdpEditorDialog';
import { VisualCompareDialog } from './dialogs/VisualCompareDialog';
import {
  copySelectionToClipboard,
  deleteCurrentSelection,
  duplicateSelectedNodes,
  nudgeSelectedNodes,
  pasteClipboardNodes,
  selectAllDiagramNodes,
} from './edit-commands';
import { FormattingToolbar, ModelMartToolbar } from './FormattingToolbar';
import { MdiWorkspace } from './MdiWorkspace';
import { MenuBar } from './MenuBar';
import { ModelExplorer } from './ModelExplorer';
import { PropertyInspector } from './PropertyInspector';
import { resolveToolForKeyCode, stepZoomPercent } from './shortcuts';
import { StandardToolbar } from './StandardToolbar';
import { StatusBarDock } from './StatusBarDock';
import { ToolPalette } from './ToolPalette';
import { useWorkbenchRuntime, useWorkbenchSelector } from './WorkbenchContext';

export function BpwinWorkbench() {
  const rt = useWorkbenchRuntime();
  const { store, ids } = rt;
  const activeDialog = useWorkbenchSelector((s) => s.activeDialog);
  const [showStandard, setShowStandard] = useState(true);
  const [showModelMart, setShowModelMart] = useState(true);
  const [showFormatting, setShowFormatting] = useState(false);
  const [showExtensions, setShowExtensions] = useState(false);
  const openFileInputRef = useRef<HTMLInputElement | null>(null);
  const pasteCountRef = useRef(0);

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      const target = ev.target as HTMLElement | null;
      const inInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        Boolean(target?.isContentEditable);
      if (inInput || ev.defaultPrevented || store.getState().activeDialog) return;

      const ctrl = ev.ctrlKey || ev.metaKey;
      const inMenu = Boolean(target?.closest('[role="menubar"], [role="menu"]'));
      const inChromeNavigation =
        Boolean(
          target?.closest(
            '[role="menubar"], [role="menu"], [role="tree"], [role="tablist"], [role="separator"]',
          ),
        ) || target?.tagName === 'BUTTON';
      const st = store.getState();

      if (ctrl && !ev.altKey) {
        switch (ev.code) {
          case 'KeyN':
            ev.preventDefault();
            st.setActiveDialog({ kind: 'newModel' });
            return;
          case 'KeyO':
            ev.preventDefault();
            openFileInputRef.current?.click();
            return;
          case 'KeyP':
            ev.preventDefault();
            st.setActiveDialog({ kind: 'printPreview' });
            return;
          case 'KeyZ':
            ev.preventDefault();
            if (ev.shiftKey) st.redoDoc();
            else st.undoDoc();
            return;
          case 'KeyY':
            ev.preventDefault();
            st.redoDoc();
            return;
          case 'KeyS':
            ev.preventDefault();
            void rt.triggerSaveNow();
            return;
          case 'KeyG':
            ev.preventDefault();
            st.setActiveDialog({ kind: 'goToActivity' });
            return;
          case 'KeyA':
            if (inChromeNavigation) return;
            ev.preventDefault();
            selectAllDiagramNodes(st);
            return;
          case 'KeyC':
            if (inChromeNavigation) return;
            if (copySelectionToClipboard(st) > 0) {
              pasteCountRef.current = 0;
            }
            return;
          case 'KeyX':
            if (inChromeNavigation) return;
            if (copySelectionToClipboard(st) > 0) {
              ev.preventDefault();
              pasteCountRef.current = 0;
              deleteCurrentSelection(st);
            }
            return;
          case 'KeyV':
            if (inChromeNavigation) return;
            if (st.clipboard && st.clipboard.nodes.length > 0) {
              ev.preventDefault();
              pasteCountRef.current += 1;
              pasteClipboardNodes(st, ids, 28 * pasteCountRef.current);
            }
            return;
          case 'KeyD':
            if (inChromeNavigation) return;
            ev.preventDefault();
            duplicateSelectedNodes(st, ids);
            return;
          case 'Equal':
          case 'NumpadAdd':
            ev.preventDefault();
            st.setZoomPercent(stepZoomPercent(st.zoomPercent, 1));
            return;
          case 'Minus':
          case 'NumpadSubtract':
            ev.preventDefault();
            st.setZoomPercent(stepZoomPercent(st.zoomPercent, -1));
            return;
          case 'Digit0':
          case 'Numpad0':
            ev.preventDefault();
            st.setZoomPercent(100);
            return;
          case 'Digit1':
          case 'Numpad1':
            ev.preventDefault();
            st.requestFitPage();
            return;
          case 'Quote':
            ev.preventDefault();
            st.togglePanel('grid');
            return;
        }
      }

      if (ev.key === 'F1' || (!ctrl && !ev.altKey && ev.shiftKey && ev.code === 'Slash' && !inMenu)) {
        ev.preventDefault();
        st.setActiveDialog({ kind: 'shortcuts' });
        return;
      }

      if (ev.key === 'F7') {
        ev.preventDefault();
        st.setActiveDialog({ kind: 'spelling' });
        return;
      }

      if (ev.key === 'F12') {
        ev.preventDefault();
        void rt.triggerCheckModel();
        return;
      }

      if (ev.altKey && ev.key === 'Enter') {
        const sel = st.selection;
        const diag = st.doc.models[0].diagrams.find((d) => d.id === sel?.diagramId);
        const firstId = sel?.ids[0];
        if (sel && diag && firstId) {
          if (diag.nodes.some((n) => n.id === firstId)) {
            ev.preventDefault();
            st.setActiveDialog({ kind: 'nodeProps', diagramId: diag.id, nodeId: firstId as NodeId });
          } else if (diag.relations.some((r) => r.id === firstId)) {
            ev.preventDefault();
            st.setActiveDialog({ kind: 'relationProps', diagramId: diag.id, relationId: firstId as RelationId });
          }
        }
        return;
      }

      if ((ev.key === 'Delete' || ev.key === 'Backspace') && !inChromeNavigation) {
        if (deleteCurrentSelection(st)) {
          ev.preventDefault();
        }
        return;
      }

      if (ev.key === 'F2') {
        const sel = st.selection;
        const diag = st.doc.models[0].diagrams.find((d) => d.id === sel?.diagramId);
        const selNodeId = sel?.ids[0];
        if (sel && diag && selNodeId && diag.nodes.some((n) => n.id === selNodeId)) {
          ev.preventDefault();
          st.setInlineEditingNodeId(selNodeId as NodeId);
        }
        return;
      }

      if (ctrl || ev.altKey || inMenu) return;

      if (ev.shiftKey && ev.code === 'Digit1') {
        ev.preventDefault();
        st.requestFitPage();
        return;
      }

      if (ev.shiftKey && ev.code === 'KeyG') {
        ev.preventDefault();
        st.togglePanel('grid');
        return;
      }

      if (
        !inChromeNavigation &&
        (ev.key === 'ArrowUp' || ev.key === 'ArrowDown' || ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') &&
        (!target || target === document.body || Boolean(target.closest('[data-testid^="canvas-"]')))
      ) {
        const step = st.snapToGrid ? (ev.shiftKey ? 36 : 12) : ev.shiftKey ? 10 : 2;
        const dx = ev.key === 'ArrowLeft' ? -step : ev.key === 'ArrowRight' ? step : 0;
        const dy = ev.key === 'ArrowUp' ? -step : ev.key === 'ArrowDown' ? step : 0;
        if (nudgeSelectedNodes(st, dx, dy)) {
          ev.preventDefault();
        }
        return;
      }

      if (!ev.shiftKey) {
        const activeDiagram = st.doc.models[0].diagrams.find((d) => d.id === st.activeWindowId);
        if (!activeDiagram) return;
        const tool = resolveToolForKeyCode(ev.code, activeDiagram.notation);
        if (tool) {
          ev.preventDefault();
          st.setActiveTool(tool);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [ids, rt, store]);

  const closeDialog = () => store.getState().setActiveDialog(null);

  return (
    <div
      data-testid="bpwin-workbench"
      className="h-screen w-screen flex flex-col overflow-hidden bpwin-desktop"
    >
      <MenuBar
        showStandard={showStandard}
        showModelMart={showModelMart}
        showFormatting={showFormatting}
        showExtensions={showExtensions}
        onToggleStandard={() => setShowStandard((current) => !current)}
        onToggleModelMart={() => setShowModelMart((current) => !current)}
        onToggleFormatting={() => setShowFormatting((current) => !current)}
        onToggleExtensions={() => setShowExtensions((current) => !current)}
      />
      <ToolPalette showExtensions={showExtensions} />
      <StandardToolbar
        visible={showStandard}
        showExtensions={showExtensions}
        onToggleModelMart={() => setShowModelMart((current) => !current)}
      />
      {showModelMart && <ModelMartToolbar />}
      {showFormatting && <FormattingToolbar />}

      <div className="flex-1 flex min-h-0 overflow-hidden">
        <ModelExplorer />
        <MdiWorkspace />
        <PropertyInspector />
      </div>

      <StatusBarDock />

      {activeDialog?.kind === 'newModel' && <NewModelDialog onClose={closeDialog} />}
      {activeDialog?.kind === 'modelProps' && <ModelPropertiesDialog onClose={closeDialog} />}
      {activeDialog?.kind === 'diagramProps' && (
        <DiagramPropertiesDialog diagramId={activeDialog.diagramId} onClose={closeDialog} />
      )}
      {activeDialog?.kind === 'nodeProps' && (
        <ActivityPropertiesDialog
          key={activeDialog.nodeId}
          diagramId={activeDialog.diagramId}
          nodeId={activeDialog.nodeId}
          initialTab={activeDialog.initialTab}
          onClose={closeDialog}
        />
      )}
      {activeDialog?.kind === 'relationProps' && (
        <ArrowPropertiesDialog
          key={activeDialog.relationId}
          diagramId={activeDialog.diagramId}
          relationId={activeDialog.relationId}
          initialTab={activeDialog.initialTab}
          onClose={closeDialog}
        />
      )}
      {activeDialog?.kind === 'decompose' && (
        <DecomposeDialog nodeId={activeDialog.nodeId} onClose={closeDialog} />
      )}
      {activeDialog?.kind === 'dictionary' && (
        <DictionaryDialog initialTab={activeDialog.tab} onClose={closeDialog} />
      )}
      {activeDialog?.kind === 'createFeo' && (
        <CreateFeoDialog sourceDiagramId={activeDialog.sourceDiagramId} onClose={closeDialog} />
      )}
      {activeDialog?.kind === 'createNodeTree' && <CreateNodeTreeDialog onClose={closeDialog} />}
      {activeDialog?.kind === 'borderResolve' && (
        <BorderResolveDialog diagramId={activeDialog.diagramId} onClose={closeDialog} />
      )}
      {activeDialog?.kind === 'goToActivity' && <GoToActivityDialog onClose={closeDialog} />}
      {activeDialog?.kind === 'junctionSelect' && (
        <SelectJunctionDialog
          diagramId={activeDialog.diagramId}
          position={activeDialog.position}
          onClose={closeDialog}
        />
      )}
      {activeDialog?.kind === 'zoom' && <ZoomDialog onClose={closeDialog} />}
      {activeDialog?.kind === 'importConflict' && (
        <ImportConflictDialog imported={activeDialog.imported} onClose={closeDialog} />
      )}
      {activeDialog?.kind === 'about' && <AboutDialog onClose={closeDialog} />}
      {activeDialog?.kind === 'shortcuts' && <ShortcutsDialog onClose={closeDialog} />}
      <input
        ref={openFileInputRef}
        hidden
        type="file"
        accept=".json,.bpw.json,.bp1,.idl,.bpx,.xml"
        onChange={(ev) => {
          const file = ev.target.files?.[0];
          ev.target.value = '';
          if (file) void rt.triggerImportFile(file);
        }}
      />
      {activeDialog?.kind === 'abcCosting' && <AbcCostingDialog onClose={closeDialog} />}
      {activeDialog?.kind === 'rolesSwimLanes' && (
        <RolesAndSwimLanesDialog onClose={closeDialog} />
      )}
      {activeDialog?.kind === 'udpEditor' && <UdpEditorDialog onClose={closeDialog} />}
      {activeDialog?.kind === 'rtb' && <ReportTemplateBuilderDialog onClose={closeDialog} />}
      {activeDialog?.kind === 'printPreview' && <PrintPreviewDialog onClose={closeDialog} />}
      {activeDialog?.kind === 'splitMerge' && <ModelSplitMergeDialog onClose={closeDialog} />}
      {activeDialog?.kind === 'modelMart' && <ModelMartDialog onClose={closeDialog} />}
      {activeDialog?.kind === 'addTextOnly' && <AddTextOnlyDialog onClose={closeDialog} />}
      {activeDialog?.kind === 'diagramManager' && <DiagramManagerDialog onClose={closeDialog} />}
      {activeDialog?.kind === 'entityEditor' && (
        <EntityAttributeDialog initialTab={activeDialog.tab} onClose={closeDialog} />
      )}
      {activeDialog?.kind === 'standardReports' && (
        <StandardReportsDialog initialKind={activeDialog.initialKind} onClose={closeDialog} />
      )}
      {activeDialog?.kind === 'visualCompare' && <VisualCompareDialog onClose={closeDialog} />}
      {activeDialog?.kind === 'spelling' && <SpellingCheckerDialog onClose={closeDialog} />}
      {activeDialog?.kind === 'preferences' && <PreferencesDialog onClose={closeDialog} />}
      {activeDialog?.kind === 'goToDiagram' && <GoToDiagramDialog onClose={closeDialog} />}
      {activeDialog?.kind === 'addOrgChart' && <AddOrgChartDialog onClose={closeDialog} />}
      {activeDialog?.kind === 'borderPrompt' && (
        <BorderPromptDialog
          diagramId={activeDialog.diagramId}
          side={activeDialog.side}
          x={activeDialog.x}
          y={activeDialog.y}
          onClose={closeDialog}
        />
      )}
    </div>
  );
}
