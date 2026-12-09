import { createStore, type StoreApi } from 'zustand';
import { temporal, type TemporalState } from 'zundo';
import type { WorkbenchService } from '../application/workbench-service';
import type { ClockPort, IdGeneratorPort } from '../core/ports/jobs';
import type { RoutePaths } from '../core/ports/geometry';
import type {
  OpenFileError,
  RepositoryError,
} from '../core/schema/persistence/repository';
import type { Action, EditError } from '../core/schema/commands/actions';
import type { ModelValidationState } from '../core/schema/common/diagnostics';
import {
  openIdSchema,
  type ConceptId,
  type DiagramId,
  type EntityId,
  type NodeId,
  type OpenId,
  type RelationId,
} from '../core/schema/common/ids';
import type { Locale, Rect, UInt } from '../core/schema/common/primitives';
import type { Node, Relation } from '../core/schema/process/diagram';
import type { ProjectDocument } from '../core/schema/project';
import { createEmptyBpwinProject } from '../core/engine/factory';

export type { Locale };

export type CanvasTool =
  | 'select'
  | 'activity'
  | 'arrow'
  | 'borderArrow'
  | 'tunnel'
  | 'squiggle'
  | 'branch'
  | 'join'
  | 'note'
  | 'process'
  | 'external'
  | 'store'
  | 'dataFlow'
  | 'dataFlowBidirectional'
  | 'uow'
  | 'junction'
  | 'referent'
  | 'objectState'
  | 'precedence'
  | 'relational'
  | 'objectFlow'
  | 'stateTransition'
  | 'orgUnit'
  | 'orgLink';

export interface MdiWindowState {
  diagramId: DiagramId;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  minimized: boolean;
  maximized: boolean;
}

export type ActivityPropertyTab = 'general' | 'abc' | 'udp' | 'crud' | 'style' | 'icom' | 'elab';
export type ArrowPropertyTab = 'general' | 'parts' | 'entities' | 'tunnel' | 'udp';

export type ActiveDialog =
  | null
  | { kind: 'newModel' }
  | { kind: 'modelProps' }
  | { kind: 'diagramProps'; diagramId: DiagramId }
  | { kind: 'nodeProps'; diagramId: DiagramId; nodeId: NodeId; initialTab?: ActivityPropertyTab }
  | { kind: 'relationProps'; diagramId: DiagramId; relationId: RelationId; initialTab?: ArrowPropertyTab }
  | { kind: 'decompose'; nodeId: NodeId }
  | { kind: 'dictionary'; tab?: 'flow' | 'external' | 'store' }
  | { kind: 'createFeo'; sourceDiagramId: DiagramId }
  | { kind: 'createNodeTree' }
  | { kind: 'goToActivity' }
  | { kind: 'borderResolve'; diagramId: DiagramId }
  | { kind: 'junctionSelect'; diagramId: DiagramId; position: { x: number; y: number } }
  | { kind: 'zoom' }
  | { kind: 'about' }
  | { kind: 'shortcuts' }
  | { kind: 'modelMart' }
  | { kind: 'importConflict'; imported: ProjectDocument }
  | { kind: 'abcCosting' }
  | { kind: 'rolesSwimLanes' }
  | { kind: 'udpEditor' }
  | { kind: 'rtb' }
  | { kind: 'printPreview' }
  | { kind: 'splitMerge' }
  | { kind: 'addTextOnly' }
  | { kind: 'diagramManager' }
  | { kind: 'entityEditor'; tab?: 'entities' | 'resources' | 'usage' }
  | {
      kind: 'standardReports';
      initialKind?:
        | 'model'
        | 'diagram'
        | 'diagramObject'
        | 'activityCost'
        | 'arrow'
        | 'dataUsage'
        | 'consistency';
    }
  | { kind: 'visualCompare' }
  | { kind: 'spelling' }
  | { kind: 'preferences' }
  | { kind: 'goToDiagram' }
  | { kind: 'addOrgChart' }
  | {
      kind: 'borderPrompt';
      diagramId: DiagramId;
      side: 'left' | 'top' | 'right' | 'bottom';
      x: number;
      y: number;
    };

export type SaveStatus =
  | { state: 'idle' }
  | { state: 'changed' }
  | { state: 'saving' }
  | { state: 'saved'; revision: UInt; at: string }
  | { state: 'failed'; error: RepositoryError };

export interface ClipboardData {
  nodes: { node: Node; bounds: Rect }[];
  relations: Relation[];
}

export interface WorkbenchSlice {
  doc: ProjectDocument;
  openId: OpenId;
  storedRevision: UInt | null;
  readOnlyMode: boolean;
  locale: Locale;
  activeTool: CanvasTool;
  selection: { diagramId: DiagramId; ids: EntityId[] } | null;
  focusRequest: { diagramId: DiagramId; subjectId: EntityId; seq: number } | null;
  openWindows: MdiWindowState[];
  activeWindowId: DiagramId;
  nextZIndex: number;
  showExplorer: boolean;
  explorerTab: 'activities' | 'diagrams' | 'objects';
  showToolbox: boolean;
  showInspector: boolean;
  showGrid: boolean;
  snapToGrid: boolean;
  showSquiggles: boolean;
  showIcomCodes: boolean;
  showCrossingHops: boolean;
  showAbcOverlay: boolean;
  floatingToolbox: { floating: boolean; x: number; y: number };
  inlineEditingNodeId: NodeId | null;
  zoomPercent: number;
  fitPageSequence: number;
  requestFitPage: () => void;
  diagnosticsExpanded: boolean;
  activeDialog: ActiveDialog;
  clipboard: ClipboardData | null;
  validationState: ModelValidationState;
  saveStatus: SaveStatus;
  lastError: string | null;
  routesByDiagram: Record<DiagramId, { revision: UInt; routes: RoutePaths }>;
  pendingJunctionOp: 'andAsync' | 'andSync' | 'orAsync' | 'orSync' | 'xor';
  pendingJunctionIntent: 'in' | 'out';

  // Actions
  setLocale: (locale: Locale) => void;
  setActiveTool: (tool: CanvasTool) => void;
  setSelection: (diagramId: DiagramId, ids: EntityId[]) => void;
  navigateToSubject: (diagramId: DiagramId, subjectId?: EntityId) => void;
  openDiagramWindow: (diagramId: DiagramId) => void;
  closeWindow: (diagramId: DiagramId) => void;
  focusWindow: (diagramId: DiagramId) => void;
  minimizeWindow: (diagramId: DiagramId) => void;
  maximizeWindow: (diagramId: DiagramId) => void;
  restoreWindow: (diagramId: DiagramId) => void;
  moveResizeWindow: (diagramId: DiagramId, patch: Partial<Pick<MdiWindowState, 'x' | 'y' | 'width' | 'height'>>) => void;
  arrangeWindows: (mode: 'cascade' | 'tileH' | 'tileV' | 'maximize') => void;
  togglePanel: (
    panel:
      | 'explorer'
      | 'toolbox'
      | 'inspector'
      | 'grid'
      | 'snap'
      | 'squiggles'
      | 'icomCodes'
      | 'crossingHops'
      | 'abcOverlay'
      | 'diagnostics',
  ) => void;
  setFloatingToolbox: (patch: Partial<{ floating: boolean; x: number; y: number }>) => void;
  setInlineEditingNodeId: (nodeId: NodeId | null) => void;
  setExplorerTab: (tab: 'activities' | 'diagrams' | 'objects') => void;
  setZoomPercent: (zoom: number) => void;
  setActiveDialog: (dialog: ActiveDialog) => void;
  setClipboard: (clip: ClipboardData | null) => void;
  setPendingJunction: (op: WorkbenchSlice['pendingJunctionOp'], intent: WorkbenchSlice['pendingJunctionIntent']) => void;
  setReadOnlyMode: (ro: boolean) => void;
  setSaveStatus: (status: SaveStatus) => void;
  setStoredRevision: (rev: UInt | null) => void;
  setLastError: (msg: string | null) => void;
  setDiagramRoutes: (diagramId: DiagramId, revision: UInt, routes: RoutePaths) => void;
  setValidationResult: (openId: OpenId, revision: UInt, state: ModelValidationState) => void;

  dispatchCommand: (action: Action) => { ok: true } | { ok: false; error: EditError | 'readOnly' };
  undoDoc: () => boolean;
  redoDoc: () => boolean;
  replaceProject: (doc: ProjectDocument, storedRevision: UInt | null) => void;
}

export type WorkbenchStore = StoreApi<WorkbenchSlice> & {
  temporal: StoreApi<TemporalState<Pick<WorkbenchSlice, 'doc'>>>;
};

export function createWorkbenchStore(deps: {
  initialDoc?: ProjectDocument;
  service: WorkbenchService;
  ids: IdGeneratorPort;
  clock: ClockPort;
}): WorkbenchStore {
  const initialDoc =
    deps.initialDoc ??
    createEmptyBpwinProject({
      title: 'Новая модель',
      author: 'Аналитик',
      purpose: 'Описание бизнес-процесса',
      viewpoint: 'Руководитель проекта',
      rootActivityName: 'Основной процесс',
      nowIso: deps.clock.nowIso(),
      ids: deps.ids,
    });

  const rootDiagId = initialDoc.models[0].root;
  const initialOpenId = openIdSchema.parse(deps.ids.nextId('open'));

  const reconcileStateForDocument = (
    targetDoc: ProjectDocument,
    st: WorkbenchSlice,
  ) => {
    const validIds = new Set(targetDoc.models[0].diagrams.map((d) => d.id));
    let openWindows = st.openWindows.filter((w) => validIds.has(w.diagramId));
    if (openWindows.length === 0) {
      openWindows = [
        {
          diagramId: targetDoc.models[0].root,
          x: 16,
          y: 16,
          width: 820,
          height: 540,
          zIndex: 1,
          minimized: false,
          maximized: true,
        },
      ];
    }
    const activeWindowId = validIds.has(st.activeWindowId)
      ? st.activeWindowId
      : openWindows[0]!.diagramId;
    let selection = st.selection;
    if (selection) {
      const selDiag = targetDoc.models[0].diagrams.find((d) => d.id === selection!.diagramId);
      if (!selDiag) {
        selection = { diagramId: activeWindowId, ids: [] };
      } else {
        const liveIds = new Set<string>([
          ...selDiag.nodes.map((n) => n.id),
          ...selDiag.relations.map((r) => r.id),
          ...selDiag.boundaries.map((b) => b.id),
          ...selDiag.networks.flatMap((net) => net.vertices.map((v) => v.id)),
        ]);
        const filtered = selection.ids.filter((id) => liveIds.has(id));
        if (filtered.length !== selection.ids.length) {
          selection = { diagramId: selection.diagramId, ids: filtered };
        }
      }
    }
    return { openWindows, activeWindowId, selection };
  };

  const store = createStore<WorkbenchSlice>()(
    temporal(
      (set, get) => ({
        doc: initialDoc,
        openId: initialOpenId,
        storedRevision: null,
        readOnlyMode: false,
        locale: 'ru',
        activeTool: 'select',
        selection: { diagramId: rootDiagId, ids: [] },
        focusRequest: null,
        openWindows: [
          {
            diagramId: rootDiagId,
            x: 16,
            y: 16,
            width: 820,
            height: 540,
            zIndex: 1,
            minimized: false,
            maximized: true,
          },
        ],
        activeWindowId: rootDiagId,
        nextZIndex: 2,
        showExplorer: true,
        explorerTab: 'activities',
        showToolbox: true,
        showInspector: false,
        showGrid: false,
        snapToGrid: true,
        showSquiggles: true,
        showIcomCodes: false,
        showCrossingHops: true,
        showAbcOverlay: false,
        floatingToolbox: { floating: false, x: 112, y: 120 },
        inlineEditingNodeId: null,
        zoomPercent: 100,
        fitPageSequence: 0,
        requestFitPage: () => set((s) => ({ fitPageSequence: s.fitPageSequence + 1 })),
        diagnosticsExpanded: false,
        activeDialog: null,
        clipboard: null,
        validationState: { status: 'checking', revision: initialDoc.revision },
        saveStatus: { state: 'idle' },
        lastError: null,
        routesByDiagram: {},
        pendingJunctionOp: 'andAsync',
        pendingJunctionIntent: 'out',

        setLocale: (locale) => set({ locale }),
        setActiveTool: (activeTool) => set({ activeTool }),
        setSelection: (diagramId, ids) => set({ selection: { diagramId, ids } }),

        navigateToSubject: (diagramId, subjectId) => {
          const st = get();
          st.openDiagramWindow(diagramId);
          if (subjectId) {
            set((curr) => ({
              selection: { diagramId, ids: [subjectId] },
              focusRequest: {
                diagramId,
                subjectId,
                seq: (curr.focusRequest?.seq ?? 0) + 1,
              },
            }));
          }
        },

        openDiagramWindow: (diagramId) =>
          set((st) => {
            const exists = st.openWindows.find((w) => w.diagramId === diagramId);
            const wasMax = st.openWindows.some((w) => w.maximized && !w.minimized);
            const z = st.nextZIndex;
            if (exists) {
              return {
                activeWindowId: diagramId,
                nextZIndex: z + 1,
                openWindows: st.openWindows.map((w) =>
                  w.diagramId === diagramId
                    ? { ...w, minimized: false, zIndex: z }
                    : w,
                ),
              };
            }
            const idx = st.openWindows.length;
            return {
              activeWindowId: diagramId,
              nextZIndex: z + 1,
              openWindows: [
                ...st.openWindows,
                {
                  diagramId,
                  x: 24 + (idx % 6) * 28,
                  y: 24 + (idx % 6) * 28,
                  width: 820,
                  height: 540,
                  zIndex: z,
                  minimized: false,
                  maximized: wasMax,
                },
              ],
            };
          }),

        closeWindow: (diagramId) =>
          set((st) => {
            if (st.openWindows.length <= 1) return st;
            const remaining = st.openWindows.filter((w) => w.diagramId !== diagramId);
            const nextActive =
              st.activeWindowId === diagramId
                ? [...remaining].sort((a, b) => b.zIndex - a.zIndex)[0]!.diagramId
                : st.activeWindowId;
            return { openWindows: remaining, activeWindowId: nextActive };
          }),

        focusWindow: (diagramId) =>
          set((st) => {
            const z = st.nextZIndex;
            return {
              activeWindowId: diagramId,
              nextZIndex: z + 1,
              openWindows: st.openWindows.map((w) =>
                w.diagramId === diagramId ? { ...w, minimized: false, zIndex: z } : w,
              ),
            };
          }),

        minimizeWindow: (diagramId) =>
          set((st) => ({
            openWindows: st.openWindows.map((w) =>
              w.diagramId === diagramId ? { ...w, minimized: true, maximized: false } : w,
            ),
          })),

        maximizeWindow: (diagramId) =>
          set((st) => {
            const z = st.nextZIndex;
            return {
              activeWindowId: diagramId,
              nextZIndex: z + 1,
              openWindows: st.openWindows.map((w) =>
                w.diagramId === diagramId
                  ? { ...w, minimized: false, maximized: true, zIndex: z }
                  : w,
              ),
            };
          }),

        restoreWindow: (diagramId) =>
          set((st) => {
            const z = st.nextZIndex;
            return {
              activeWindowId: diagramId,
              nextZIndex: z + 1,
              openWindows: st.openWindows.map((w) =>
                w.diagramId === diagramId
                  ? { ...w, minimized: false, maximized: false, zIndex: z }
                  : w,
              ),
            };
          }),

        moveResizeWindow: (diagramId, patch) =>
          set((st) => ({
            openWindows: st.openWindows.map((w) =>
              w.diagramId === diagramId ? { ...w, ...patch, maximized: false } : w,
            ),
          })),

        arrangeWindows: (mode) =>
          set((st) => {
            if (mode === 'maximize') {
              return {
                openWindows: st.openWindows.map((w) => ({
                  ...w,
                  minimized: false,
                  maximized: true,
                })),
              };
            }
            const visible = st.openWindows.filter((w) => !w.minimized);
            const count = Math.max(1, visible.length);
            if (mode === 'cascade') {
              let idx = 0;
              return {
                openWindows: st.openWindows.map((w) => {
                  if (w.minimized) return w;
                  const off = (idx % 7) * 28;
                  idx += 1;
                  return {
                    ...w,
                    maximized: false,
                    x: 16 + off,
                    y: 16 + off,
                    width: 760,
                    height: 500,
                    zIndex: idx + 1,
                  };
                }),
                nextZIndex: count + 2,
              };
            }
            if (mode === 'tileH') {
              const h = Math.max(220, Math.floor(560 / count));
              let idx = 0;
              return {
                openWindows: st.openWindows.map((w) => {
                  if (w.minimized) return w;
                  const y = idx * h;
                  idx += 1;
                  return { ...w, maximized: false, x: 0, y, width: 920, height: h };
                }),
              };
            }
            // tileV
            const wWidth = Math.max(300, Math.floor(920 / count));
            let idx = 0;
            return {
              openWindows: st.openWindows.map((w) => {
                if (w.minimized) return w;
                const x = idx * wWidth;
                idx += 1;
                return { ...w, maximized: false, x, y: 0, width: wWidth, height: 560 };
              }),
            };
          }),

        togglePanel: (panel) =>
          set((st) => {
            switch (panel) {
              case 'explorer':
                return { showExplorer: !st.showExplorer };
              case 'toolbox':
                return { showToolbox: !st.showToolbox };
              case 'inspector':
                return { showInspector: !st.showInspector };
              case 'grid':
                return { showGrid: !st.showGrid };
              case 'snap':
                return { snapToGrid: !st.snapToGrid };
              case 'squiggles':
                return { showSquiggles: !st.showSquiggles };
              case 'icomCodes':
                return { showIcomCodes: !st.showIcomCodes };
              case 'crossingHops':
                return { showCrossingHops: !st.showCrossingHops };
              case 'abcOverlay':
                return { showAbcOverlay: !st.showAbcOverlay };
              case 'diagnostics':
                return { diagnosticsExpanded: !st.diagnosticsExpanded };
            }
          }),

        setFloatingToolbox: (patch) =>
          set((st) => ({
            floatingToolbox: { ...st.floatingToolbox, ...patch },
          })),
        setInlineEditingNodeId: (inlineEditingNodeId) => set({ inlineEditingNodeId }),

        setExplorerTab: (explorerTab) => set({ explorerTab }),
        setZoomPercent: (zoomPercent) =>
          set({ zoomPercent: Math.min(200, Math.max(25, zoomPercent)) }),
        setActiveDialog: (activeDialog) => set({ activeDialog }),
        setClipboard: (clipboard) => set({ clipboard }),
        setPendingJunction: (pendingJunctionOp, pendingJunctionIntent) =>
          set({ pendingJunctionOp, pendingJunctionIntent }),
        setReadOnlyMode: (readOnlyMode) => set({ readOnlyMode }),
        setSaveStatus: (saveStatus) => set({ saveStatus }),
        setStoredRevision: (storedRevision) => set({ storedRevision }),
        setLastError: (lastError) => set({ lastError }),

        setDiagramRoutes: (diagramId, revision, routes) =>
          set((st) => {
            if (st.doc.revision !== revision) return st;
            return {
              routesByDiagram: {
                ...st.routesByDiagram,
                [diagramId]: { revision, routes },
              },
            };
          }),

        setValidationResult: (openId, revision, state) =>
          set((st) => {
            if (st.openId !== openId || st.doc.revision !== revision) return st;
            return { validationState: state };
          }),

        dispatchCommand: (action) => {
          const st = get();
          if (st.readOnlyMode) {
            return { ok: false, error: 'readOnly' };
          }
          const res = deps.service.executeAction(st.doc, st.openId, action);
          if (!res.ok) {
            return { ok: false, error: res.error };
          }
          if (res.value === 'unchanged') {
            return { ok: true };
          }

          const nextDoc = res.value.next;
          const validDiagIds = new Set(nextDoc.models[0].diagrams.map((d) => d.id));
          let openWindows = st.openWindows.filter((w) => validDiagIds.has(w.diagramId));
          if (openWindows.length === 0) {
            openWindows = [
              {
                diagramId: nextDoc.models[0].root,
                x: 16,
                y: 16,
                width: 820,
                height: 540,
                zIndex: 1,
                minimized: false,
                maximized: true,
              },
            ];
          }
          const activeWindowId = validDiagIds.has(st.activeWindowId)
            ? st.activeWindowId
            : openWindows[0]!.diagramId;

          set({
            doc: nextDoc,
            openWindows,
            activeWindowId,
            validationState: { status: 'checking', revision: nextDoc.revision },
            saveStatus: { state: 'changed' },
            lastError: null,
          });
          return { ok: true };
        },

        undoDoc: () => {
          const temporalStore = store.temporal.getState();
          if (temporalStore.pastStates.length === 0) return false;
          const prevRevision = get().doc.revision;
          temporalStore.undo();
          const current = get().doc;
          const stamped: ProjectDocument = {
            ...current,
            revision: Math.max(prevRevision, current.revision) + 1,
            meta: { ...current.meta, updatedAt: deps.clock.nowIso() },
          };
          const reconciled = reconcileStateForDocument(stamped, get());

          temporalStore.pause();
          set({
            doc: stamped,
            ...reconciled,
            inlineEditingNodeId: null,
            validationState: { status: 'checking', revision: stamped.revision },
            saveStatus: { state: 'changed' },
          });
          temporalStore.resume();
          return true;
        },

        redoDoc: () => {
          const temporalStore = store.temporal.getState();
          if (temporalStore.futureStates.length === 0) return false;
          const prevRevision = get().doc.revision;
          temporalStore.redo();
          const current = get().doc;
          const stamped: ProjectDocument = {
            ...current,
            revision: Math.max(prevRevision, current.revision) + 1,
            meta: { ...current.meta, updatedAt: deps.clock.nowIso() },
          };
          const reconciled = reconcileStateForDocument(stamped, get());

          temporalStore.pause();
          set({
            doc: stamped,
            ...reconciled,
            inlineEditingNodeId: null,
            validationState: { status: 'checking', revision: stamped.revision },
            saveStatus: { state: 'changed' },
          });
          temporalStore.resume();
          return true;
        },

        replaceProject: (doc, storedRevision) => {
          const nextOpenId = openIdSchema.parse(deps.ids.nextId('open'));
          const rootId = doc.models[0].root;
          set({
            doc,
            openId: nextOpenId,
            storedRevision,
            selection: { diagramId: rootId, ids: [] },
            openWindows: [
              {
                diagramId: rootId,
                x: 16,
                y: 16,
                width: 820,
                height: 540,
                zIndex: 1,
                minimized: false,
                maximized: true,
              },
            ],
            activeWindowId: rootId,
            nextZIndex: 2,
            activeDialog: null,
            validationState: { status: 'checking', revision: doc.revision },
            saveStatus:
              storedRevision !== null
                ? { state: 'saved', revision: storedRevision, at: doc.meta.updatedAt }
                : { state: 'idle' },
            routesByDiagram: {},
            lastError: null,
          });
          store.temporal.getState().clear();
        },
      }),
      {
        limit: 100,
        partialize: (state) => ({ doc: state.doc }),
        equality: (a, b) => a.doc === b.doc,
      },
    ),
  ) as WorkbenchStore;

  return store;
}

export type { ConceptId, OpenFileError };
