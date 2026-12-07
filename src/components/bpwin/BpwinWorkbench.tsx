'use client';

import { useEffect } from 'react';
import {
  asEntityId,
  nodeIdSchema,
  type BoundaryId,
  type NodeId,
  type RelationId,
} from '../../core/schema/common/ids';
import type { DeleteTarget } from '../../core/schema/commands/actions';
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
import { UdpEditorDialog } from './dialogs/UdpEditorDialog';
import { VisualCompareDialog } from './dialogs/VisualCompareDialog';
import { FormattingToolbar } from './FormattingToolbar';
import { MdiWorkspace } from './MdiWorkspace';
import { MenuBar } from './MenuBar';
import { ModelExplorer } from './ModelExplorer';
import { PropertyInspector } from './PropertyInspector';
import { StandardToolbar } from './StandardToolbar';
import { StatusBarDock } from './StatusBarDock';
import { ToolPalette } from './ToolPalette';
import { useWorkbenchRuntime, useWorkbenchSelector } from './WorkbenchContext';

export function BpwinWorkbench() {
  const rt = useWorkbenchRuntime();
  const { store, ids } = rt;
  const activeDialog = useWorkbenchSelector((s) => s.activeDialog);

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      const target = ev.target as HTMLElement | null;
      const inInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT';
      if (inInput) return;

      const ctrl = ev.ctrlKey || ev.metaKey;
      const st = store.getState();

      if (ctrl && ev.key.toLowerCase() === 'z') {
        ev.preventDefault();
        if (ev.shiftKey) st.redoDoc();
        else st.undoDoc();
      } else if (ctrl && ev.key.toLowerCase() === 'y') {
        ev.preventDefault();
        st.redoDoc();
      } else if (ctrl && ev.key.toLowerCase() === 's') {
        ev.preventDefault();
        void rt.triggerSaveNow();
      } else if (ctrl && ev.key.toLowerCase() === 'g') {
        ev.preventDefault();
        st.setActiveDialog({ kind: 'goToActivity' });
      } else if (ev.key === 'F7') {
        ev.preventDefault();
        st.setActiveDialog({ kind: 'spelling' });
      } else if (ev.key === 'F12') {
        ev.preventDefault();
        void rt.triggerCheckModel();
      } else if (ctrl && ev.key.toLowerCase() === 'c') {
        const sel = st.selection;
        const diag = st.doc.models[0].diagrams.find((d) => d.id === sel?.diagramId);
        if (sel && diag) {
          const pickedNodes = diag.nodes
            .filter((n) => sel.ids.includes(asEntityId(n.id)))
            .map((n) => ({
              node: structuredClone(n),
              bounds: st.doc.presentation.nodes[n.id]?.bounds ?? {
                x: 160,
                y: 160,
                width: 168,
                height: 96,
              },
            }));
          if (pickedNodes.length > 0) {
            st.setClipboard({ nodes: pickedNodes, relations: [] });
          }
        }
      } else if (ctrl && ev.key.toLowerCase() === 'v') {
        const clip = st.clipboard;
        if (clip && clip.nodes.length > 0) {
          ev.preventDefault();
          const diagId = st.activeWindowId;
          const diag = st.doc.models[0].diagrams.find((d) => d.id === diagId);
          if (!diag) return;
          const items = clip.nodes
            .filter((item) => {
              if (diag.notation === 'IDEF0' || diag.notation === 'FEO') {
                return item.node.kind === 'activity' || item.node.kind === 'note';
              }
              if (diag.notation === 'DFD') {
                return (
                  item.node.kind === 'process' ||
                  item.node.kind === 'external' ||
                  item.node.kind === 'store' ||
                  item.node.kind === 'note'
                );
              }
              return true;
            })
            .map((item) => ({
              node: {
                ...structuredClone(item.node),
                id: nodeIdSchema.parse(ids.nextId('node')),
              },
              bounds: {
                ...item.bounds,
                x: item.bounds.x + 28,
                y: item.bounds.y + 28,
              },
            }));
          if (items.length > 0) {
            st.dispatchCommand({
              kind: 'pasteNodes',
              diagram: diagId,
              nodes: items,
              relations: [],
              networks: [],
              newConcepts: [],
            });
          }
        }
      } else if (ev.key === 'Delete' || ev.key === 'Backspace') {
        const sel = st.selection;
        const diag = st.doc.models[0].diagrams.find((d) => d.id === sel?.diagramId);
        if (!sel || !diag || sel.ids.length === 0) return;
        const targets: DeleteTarget[] = [];
        for (const id of sel.ids) {
          if (diag.nodes.some((n) => n.id === id)) targets.push({ node: id as NodeId });
          else if (diag.relations.some((r) => r.id === id))
            targets.push({ relation: id as RelationId });
          else if (diag.boundaries.some((b) => b.id === id))
            targets.push({ boundary: id as BoundaryId });
        }
        if (targets.length > 0) {
          ev.preventDefault();
          st.dispatchCommand({
            kind: 'deleteSelection',
            diagram: diag.id,
            targets,
            descendants: 'cascade',
          });
          st.setSelection(diag.id, []);
        }
      } else if (ev.key === 'F2') {
        const sel = st.selection;
        const diag = st.doc.models[0].diagrams.find((d) => d.id === sel?.diagramId);
        const selNodeId = sel?.ids[0];
        if (sel && diag && selNodeId && diag.nodes.some((n) => n.id === selNodeId)) {
          ev.preventDefault();
          st.setInlineEditingNodeId(selNodeId as NodeId);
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
      className="h-screen w-screen flex flex-col overflow-hidden bg-[#D4D0C8]"
    >
      <MenuBar />
      <StandardToolbar />
      <FormattingToolbar />

      <div className="flex-1 flex min-h-0 overflow-hidden">
        <ToolPalette />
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
          diagramId={activeDialog.diagramId}
          nodeId={activeDialog.nodeId}
          onClose={closeDialog}
        />
      )}
      {activeDialog?.kind === 'relationProps' && (
        <ArrowPropertiesDialog
          diagramId={activeDialog.diagramId}
          relationId={activeDialog.relationId}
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
      {activeDialog?.kind === 'abcCosting' && <AbcCostingDialog onClose={closeDialog} />}
      {activeDialog?.kind === 'rolesSwimLanes' && (
        <RolesAndSwimLanesDialog onClose={closeDialog} />
      )}
      {activeDialog?.kind === 'udpEditor' && <UdpEditorDialog onClose={closeDialog} />}
      {activeDialog?.kind === 'rtb' && <ReportTemplateBuilderDialog onClose={closeDialog} />}
      {activeDialog?.kind === 'printPreview' && <PrintPreviewDialog onClose={closeDialog} />}
      {activeDialog?.kind === 'splitMerge' && <ModelSplitMergeDialog onClose={closeDialog} />}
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
