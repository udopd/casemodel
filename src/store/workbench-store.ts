import { create } from 'zustand';
import { temporal } from 'zundo';
import {
  applyWorkbenchAction,
  buildAutoLayoutActionForDiagram,
  computeRoutesForDiagrams,
  createNewProject,
  exportSnapshotWithPort,
  makeExportJob,
  makeWorkbenchJob,
  loadOrRecoverFromRepository,
  renameWorkbenchTitle,
  runModelValidationCheck,
  saveDocumentSnapshot,
} from '@/application/workbench';
import type {
  AsyncComputePort,
  ClockPort,
  IdGeneratorPort,
  RepositoryPort,
} from '@/core/ports';
import type { ExportError, ExportRequest, ExportSnapshot, FileArtifact } from '@/core/ports/export';
import type { GeometryError, PlacementPort, RoutePaths } from '@/core/ports/geometry';
import type { MeasurementPort } from '@/core/ports/measurement';
import { matchesJob, type DiagramJob, type ModelJob, type Job } from '@/core/ports/jobs';
import {
  err,
  ok,
  jobIdSchema,
  modelIdSchema,
  openIdSchema,
  type Action,
  type DiagramId,
  type Diagnostic,
  type EditError,
  type EntityId,
  type ModelValidationSummary,
  type OpenFileError,
  type OpenId,
  type ProjectDocument,
  type ProjectId,
  type RepositoryError,
  type Result,
  type SaveStatus,
  type UInt,
} from '@/core/schema';
import { summarizeModelValidation } from '@/core/validators/check-model';

export type { SaveStatus };

export type ExplorerTab = 'diagrams' | 'tree' | 'dictionary';
export type CanvasTool =
  | 'select'
  | 'connect'
  | 'tunnel'
  | 'addActivity'
  | 'addProcess'
  | 'addExternal'
  | 'addStore'
  | 'addUow'
  | 'addJunction'
  | 'addReferent';

export interface WorkbenchDocumentSlice {
  readonly document: ProjectDocument;
}

export interface WorkbenchSessionSlice {
  readonly openId: OpenId;
  readonly activeDiagramId: DiagramId;
  readonly selectedEntityId: EntityId | null;
  readonly selectedEntityIds: readonly EntityId[];
  readonly explorerOpen: boolean;
  readonly explorerTab: ExplorerTab;
  readonly inspectorOpen: boolean;
  readonly statusDrawerOpen: boolean;
  readonly activeTool: CanvasTool;
  readonly readOnlyMode: boolean;
  readonly recoveryNotice: string | null;
  readonly canvasNotice: string | null;
  readonly saveStatus: SaveStatus;
  readonly saveError: RepositoryError | null;
  readonly lastStoredRevision: UInt | null;
  readonly lastEditError: EditError | null;
  readonly validation: ModelValidationSummary;
  readonly routesByDiagram: Record<string, RoutePaths>;
}

export interface WorkbenchActions {
  setActiveDiagram: (diagramId: DiagramId) => void;
  setSelectedEntity: (entityId: EntityId | null) => void;
  setSelectedEntities: (entityIds: readonly EntityId[]) => void;
  openDiagnosticSubject: (diagnostic: Diagnostic) => void;
  toggleExplorer: () => void;
  setExplorerTab: (tab: ExplorerTab) => void;
  toggleInspector: () => void;
  toggleStatusDrawer: () => void;
  setActiveTool: (tool: CanvasTool) => void;
  setReadOnlyMode: (readOnly: boolean) => void;
  setRecoveryNotice: (msg: string | null) => void;
  setCanvasNotice: (msg: string | null) => void;
  dispatchAction: (action: Action, clock: ClockPort, ids: IdGeneratorPort) => Result<void, EditError>;
  renameProject: (nextTitle: string, clock: ClockPort, ids: IdGeneratorPort) => void;
  undoRevision: (clock: ClockPort, ids: IdGeneratorPort) => void;
  redoRevision: (clock: ClockPort, ids: IdGeneratorPort) => void;
  revalidateModel: (ids: IdGeneratorPort) => void;
  setComputePort: (port: AsyncComputePort | null, ids?: IdGeneratorPort) => void;
  applyAsyncWorkerValidation: (
    openId: string,
    revision: UInt,
    summary: ModelValidationSummary,
  ) => void;
  replaceProject: (
    nextDocument: ProjectDocument,
    openIdRaw: string,
    ids: IdGeneratorPort,
    storedRevision?: UInt | null,
    recoveryNotice?: string | null,
  ) => void;
  resetToFreshProject: (
    input: StaticBootstrapInput,
    clock: ClockPort,
    ids: IdGeneratorPort,
  ) => void;
  exportSnapshot: (
    createExporter: (isCurrent: () => boolean) => ExportSnapshot,
    request: ExportRequest,
    ids: IdGeneratorPort,
  ) => Promise<Result<FileArtifact, ExportError> | null>;
  runAutoLayout: (
    placement: PlacementPort,
    textMeasurer: MeasurementPort,
    clock: ClockPort,
    ids: IdGeneratorPort,
  ) => Promise<Result<void, GeometryError> | null>;
  loadOrRecoverProject: (
    projectId: ProjectId,
    repository: RepositoryPort,
    openIdRaw: string,
    ids: IdGeneratorPort,
    recoveredBannerText: string,
  ) => Promise<Result<{ recovered: boolean }, RepositoryError | OpenFileError>>;
  persistActiveDocument: (repository: RepositoryPort) => Promise<boolean>;
}

export type WorkbenchStoreState = WorkbenchDocumentSlice & WorkbenchSessionSlice & WorkbenchActions;

export interface StaticBootstrapInput {
  readonly title: string;
  readonly contextActivityName: string;
  readonly author: string;
  readonly frameDateLabel: string;
}

const STATIC_IDS: IdGeneratorPort = {
  nextId: (prefix) => {
    switch (prefix) {
      case 'prj':
        return 'prj_bootstrap_shell';
      case 'mdl':
        return 'mdl_bootstrap_process';
      case 'dgm':
        return 'dgm_a_minus_0';
      case 'nod':
        return 'nod_a0';
      default:
        return `${prefix}_bootstrap`;
    }
  },
};

export function createStaticShellWorkbenchStore(input: StaticBootstrapInput) {
  const initialDocument = createNewProject(
    {
      clock: { nowIso: () => '2026-11-27T00:00:00.000Z' },
      ids: STATIC_IDS,
    },
    input,
  );
  return createWorkbenchStore(initialDocument, 'open_bootstrap_1', STATIC_IDS);
}

function runSyncCheck(
  doc: ProjectDocument,
  openIdRaw: string,
  ids: IdGeneratorPort,
): ModelValidationSummary {
  const checkReply = runModelValidationCheck(doc, openIdRaw, ids);
  return checkReply.job.openId === openIdRaw && checkReply.job.revision === doc.revision
    ? checkReply.result.ok
      ? summarizeModelValidation(checkReply.result.value.issues, doc.revision, doc.revision, false)
      : summarizeModelValidation([], doc.revision, doc.revision, true)
    : summarizeModelValidation([], null, doc.revision, false);
}

function freezeSnapshot(doc: ProjectDocument): ProjectDocument {
  const copy = structuredClone(doc);
  function freeze(value: unknown): void {
    if (typeof value !== 'object' || value === null) return;
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  freeze(copy);
  return copy;
}

export function createWorkbenchStore(
  initialDocument: ProjectDocument,
  initialOpenIdRaw: string,
  initialIds: IdGeneratorPort,
) {
  const rootDiagramId = initialDocument.models[0]?.root ?? ('dgm_a_minus_0' as DiagramId);
  const initialValidation = runSyncCheck(initialDocument, initialOpenIdRaw, initialIds);
  const initialRoutes = computeRoutesForDiagrams(
    initialDocument,
    [rootDiagramId],
    initialOpenIdRaw,
    initialIds,
  );
  let activeComputePort: AsyncComputePort | null = null;
  let latestIds: IdGeneratorPort = initialIds;
  let latestCheckJobId = '';

  const startValidationCheck = (
    doc: ProjectDocument,
    openIdRaw: string,
    ids: IdGeneratorPort,
    prevValidation: ModelValidationSummary,
  ): ModelValidationSummary => {
    latestIds = ids;
    if (!activeComputePort) {
      return runSyncCheck(doc, openIdRaw, ids);
    }
    const model = doc.models[0];
    const jobId = jobIdSchema.parse(ids.nextId('job'));
    latestCheckJobId = jobId;
    const job: ModelJob<'check'> = {
      openId: openIdSchema.parse(openIdRaw),
      projectId: doc.id,
      modelId: model?.id ?? modelIdSchema.parse('mdl_missing'),
      revision: doc.revision,
      jobId,
      task: 'check',
    };
    const pendingCheckedRev =
      prevValidation.checkedRevision === doc.revision ? null : prevValidation.checkedRevision;

    void activeComputePort.checkModel(job, doc).then((reply) => {
      if (job.jobId !== latestCheckJobId || !matchesJob(job, reply.job)) return;
      const cur = store.getState();
      if (cur.openId !== reply.job.openId || cur.document.id !== reply.job.projectId || cur.document.models[0]?.id !== reply.job.modelId || cur.document.revision !== reply.job.revision) {
        return;
      }
      const nextSummary = reply.result.ok
        ? summarizeModelValidation(
            reply.result.value.issues,
            reply.job.revision,
            reply.job.revision,
            false,
          )
        : summarizeModelValidation([], reply.job.revision, reply.job.revision, true);
      store.setState({ validation: nextSummary });
    }).catch(() => {
      const cur = store.getState();
      if (job.jobId === latestCheckJobId && cur.openId === job.openId && cur.document.id === job.projectId && cur.document.revision === job.revision) {
        store.setState({ validation: summarizeModelValidation([], job.revision, job.revision, true) });
      }
    });

    return summarizeModelValidation(prevValidation.issues, pendingCheckedRev, doc.revision, false);
  };

  const latestPlacement = new Map<DiagramId, DiagramJob<'place'>>();
  const latestExport = new Map<string, Job>();

  const store = create<WorkbenchStoreState>()(
    temporal(
      (set, get) => ({
        document: initialDocument,
        openId: openIdSchema.parse(initialOpenIdRaw),
        activeDiagramId: rootDiagramId,
        selectedEntityId: null,
        selectedEntityIds: [],
        explorerOpen: true,
        explorerTab: 'diagrams',
        inspectorOpen: true,
        statusDrawerOpen: false,
        activeTool: 'select',
        readOnlyMode: false,
        recoveryNotice: null,
        canvasNotice: null,
        saveStatus: 'idle',
        saveError: null,
        lastStoredRevision: null,
        lastEditError: null,
        validation: initialValidation,
        routesByDiagram: initialRoutes,

        setActiveDiagram: (diagramId) => {
          const state = get();
          const hasRoutes = Boolean(state.routesByDiagram[diagramId]);
          const routesByDiagram = hasRoutes
            ? state.routesByDiagram
            : computeRoutesForDiagrams(
                state.document,
                [diagramId],
                state.openId,
                latestIds,
                state.routesByDiagram,
              );
          set({
            activeDiagramId: diagramId,
            selectedEntityId: null,
            selectedEntityIds: [],
            activeTool: 'select',
            routesByDiagram,
          });
        },
        setSelectedEntity: (entityId) =>
          set({
            selectedEntityId: entityId,
            selectedEntityIds: entityId ? [entityId] : [],
          }),
        setSelectedEntities: (entityIds) => {
          const unique = [...new Set(entityIds)];
          set({
            selectedEntityIds: unique,
            selectedEntityId: unique[0] ?? null,
          });
        },
        openDiagnosticSubject: (diagnostic) =>
          set({
            activeDiagramId: diagnostic.diagramId,
            selectedEntityId: diagnostic.subject,
            selectedEntityIds: [diagnostic.subject],
            inspectorOpen: true,
          }),
        toggleExplorer: () => set((state) => ({ explorerOpen: !state.explorerOpen })),
        setExplorerTab: (tab) => set({ explorerTab: tab }),
        toggleInspector: () => set((state) => ({ inspectorOpen: !state.inspectorOpen })),
        toggleStatusDrawer: () => set((state) => ({ statusDrawerOpen: !state.statusDrawerOpen })),
        setActiveTool: (tool) => set({ activeTool: tool }),
        setReadOnlyMode: (readOnly) => set({ readOnlyMode: readOnly }),
        setRecoveryNotice: (msg) => set({ recoveryNotice: msg }),
        setCanvasNotice: (msg) => set({ canvasNotice: msg }),

        dispatchAction: (action, clock, ids) => {
          const state = get();
          if (state.readOnlyMode) {
            return { ok: false, error: { code: 'stale' } };
          }
          const result = applyWorkbenchAction(state.document, state.openId, action, { clock, ids });
          if (!result.ok) {
            set({ lastEditError: result.error });
            return { ok: false, error: result.error };
          }
          if (result.value === 'unchanged') {
            return { ok: true, value: undefined };
          }

          const nextDoc = result.value.next;
          const activeExists = nextDoc.models[0]?.diagrams.some(
            (d) => d.id === state.activeDiagramId,
          );
          const nextActiveDiagram = activeExists
            ? state.activeDiagramId
            : (nextDoc.models[0]?.root ?? state.activeDiagramId);
          const targetDiagrams = [nextActiveDiagram, ...result.value.diagrams];
          const routesByDiagram = computeRoutesForDiagrams(
            nextDoc,
            targetDiagrams,
            state.openId,
            ids,
            state.routesByDiagram,
          );
          const validation = startValidationCheck(nextDoc, state.openId, ids, state.validation);

          set({
            document: nextDoc,
            activeDiagramId: nextActiveDiagram,
            lastEditError: null,
            canvasNotice: null,
            saveStatus: 'idle',
            validation,
            routesByDiagram,
          });
          return { ok: true, value: undefined };
        },

        renameProject: (nextTitle, clock, ids) => {
          const state = get();
          if (state.readOnlyMode) return;
          const nextDoc = renameWorkbenchTitle(state.document, nextTitle, clock);
          if (nextDoc === state.document) return;
          const routesByDiagram = computeRoutesForDiagrams(
            nextDoc,
            [state.activeDiagramId],
            state.openId,
            ids,
            state.routesByDiagram,
          );
          const validation = startValidationCheck(nextDoc, state.openId, ids, state.validation);
          set({
            document: nextDoc,
            saveStatus: 'idle',
            lastEditError: null,
            validation,
            routesByDiagram,
          });
        },

        undoRevision: (clock, ids) => {
          const beforeDoc = get().document;
          const prevValidation = get().validation;
          const temporalState = store.temporal.getState();
          if (temporalState.pastStates.length === 0) return;

          temporalState.undo();
          const restored = get().document;
          const stamped: ProjectDocument = {
            ...restored,
            revision: beforeDoc.revision + 1,
            meta: { ...restored.meta, updatedAt: clock.nowIso() },
          };
          const activeExists = stamped.models[0]?.diagrams.some(
            (d) => d.id === get().activeDiagramId,
          );
          const nextActive = activeExists
            ? get().activeDiagramId
            : (stamped.models[0]?.root ?? get().activeDiagramId);
          const routesByDiagram = computeRoutesForDiagrams(stamped, [nextActive], get().openId, ids);
          const validation = startValidationCheck(stamped, get().openId, ids, prevValidation);
          temporalState.pause();
          set({
            document: stamped,
            activeDiagramId: nextActive,
            selectedEntityId: null,
            selectedEntityIds: [],
            saveStatus: 'idle',
            validation,
            routesByDiagram,
          });
          temporalState.resume();
        },

        redoRevision: (clock, ids) => {
          const beforeDoc = get().document;
          const prevValidation = get().validation;
          const temporalState = store.temporal.getState();
          if (temporalState.futureStates.length === 0) return;

          temporalState.redo();
          const restored = get().document;
          const stamped: ProjectDocument = {
            ...restored,
            revision: beforeDoc.revision + 1,
            meta: { ...restored.meta, updatedAt: clock.nowIso() },
          };
          const activeExists = stamped.models[0]?.diagrams.some(
            (d) => d.id === get().activeDiagramId,
          );
          const nextActive = activeExists
            ? get().activeDiagramId
            : (stamped.models[0]?.root ?? get().activeDiagramId);
          const routesByDiagram = computeRoutesForDiagrams(stamped, [nextActive], get().openId, ids);
          const validation = startValidationCheck(stamped, get().openId, ids, prevValidation);
          temporalState.pause();
          set({
            document: stamped,
            activeDiagramId: nextActive,
            selectedEntityId: null,
            selectedEntityIds: [],
            saveStatus: 'idle',
            validation,
            routesByDiagram,
          });
          temporalState.resume();
        },

        revalidateModel: (ids) => {
          const state = get();
          const routesByDiagram = computeRoutesForDiagrams(
            state.document,
            [state.activeDiagramId],
            state.openId,
            ids,
            state.routesByDiagram,
          );
          const validation = startValidationCheck(
            state.document,
            state.openId,
            ids,
            state.validation,
          );
          set({
            validation,
            routesByDiagram,
          });
        },

        setComputePort: (port, ids) => {
          activeComputePort = port;
          latestCheckJobId = '';
          if (ids) latestIds = ids;
          const state = get();
          set({ validation: startValidationCheck(state.document, state.openId, latestIds, state.validation) });
        },

        applyAsyncWorkerValidation: (openId, revision) => {
          const cur = get();
          if (cur.openId !== openId || cur.document.revision !== revision) return;
          // Legacy snapshot notifications carry no owned job. Recheck locally before publishing.
          get().revalidateModel(initialIds);
        },

        replaceProject: (nextDocument, openIdRaw, ids, storedRevision = null, recoveryNotice = null) => {
          latestPlacement.clear();
          latestExport.clear();
          const temporalState = store.temporal.getState();
          temporalState.pause();
          const nextRoot = nextDocument.models[0]?.root ?? get().activeDiagramId;
          const routesByDiagram = computeRoutesForDiagrams(nextDocument, [nextRoot], openIdRaw, ids);
          const validation = startValidationCheck(
            nextDocument,
            openIdRaw,
            ids,
            summarizeModelValidation([], null, nextDocument.revision, false),
          );
          set({
            document: nextDocument,
            openId: openIdSchema.parse(openIdRaw),
            activeDiagramId: nextRoot,
            selectedEntityId: null,
            selectedEntityIds: [],
            activeTool: 'select',
            recoveryNotice,
            canvasNotice: null,
            saveStatus: storedRevision !== null ? 'saved' : 'idle',
            saveError: null,
            lastStoredRevision: storedRevision,
            lastEditError: null,
            validation,
            routesByDiagram,
          });
          temporalState.clear();
          temporalState.resume();
        },

        resetToFreshProject: (input, clock, ids) => {
          const fresh = createNewProject({ clock, ids }, input);
          get().replaceProject(fresh, ids.nextId('open'), ids, null, null);
        },

        exportSnapshot: async (createExporter, request, ids) => {
          const state = get();
          const frozenDoc = freezeSnapshot(state.document);
          const job = makeExportJob(request, frozenDoc, state.openId, ids);
          const scope = request.scope.kind === 'diagram' ? `diagram:${request.scope.diagramId}` : request.scope.kind;
          latestExport.set(scope, job);
          const isCurrent = () => {
            const active = latestExport.get(scope);
            return Boolean(active && matchesJob(job, active) && get().openId === job.openId);
          };
          try {
            const reply = await exportSnapshotWithPort(createExporter(isCurrent), request, frozenDoc, job);
            return isCurrent() && matchesJob(job, reply.job) ? reply.result : null;
          } catch {
            return isCurrent() ? err({ code: 'renderFailed' }) : null;
          } finally {
            if (latestExport.get(scope) === job) latestExport.delete(scope);
          }
        },

        runAutoLayout: async (placement, textMeasurer, clock, ids) => {
          const snapshot = get();
          const diagramId = snapshot.activeDiagramId;
          const job = { ...makeWorkbenchJob(snapshot.document, snapshot.openId, ids, 'place'), diagramId };
          latestPlacement.set(diagramId, job);
          const isCurrent = () => {
            const active = latestPlacement.get(diagramId);
            const state = get();
            return Boolean(active && matchesJob(job, active) && state.openId === job.openId
              && state.document.id === job.projectId && state.document.models[0]?.id === job.modelId
              && state.document.revision === job.revision && state.activeDiagramId === diagramId);
          };
          try {
            const action = await buildAutoLayoutActionForDiagram(snapshot.document, job, placement, textMeasurer, isCurrent);
            if (!isCurrent() || (!action.ok && action.error.code === 'cancelled')) return null;
            if (!action.ok) return action;
            const result = get().dispatchAction(action.value, clock, ids);
            return result.ok ? ok(undefined) : err({ code: 'noSpace', subjects: [diagramId] });
          } finally {
            if (latestPlacement.get(diagramId) === job) latestPlacement.delete(diagramId);
          }
        },

        loadOrRecoverProject: async (
          projectId,
          repository,
          openIdRaw,
          ids,
          recoveredBannerText,
        ) => {
          const starting = get();
          const loaded = await loadOrRecoverFromRepository(repository, projectId);
          if (!loaded.ok) {
            return { ok: false, error: loaded.error };
          }
          if (get().openId !== starting.openId || get().document !== starting.document) {
            return { ok: false, error: 'conflict' };
          }
          get().replaceProject(
            loaded.doc,
            openIdRaw,
            ids,
            loaded.storedRevision,
            loaded.recovered ? recoveredBannerText : null,
          );
          return { ok: true, value: { recovered: loaded.recovered } };
        },

        persistActiveDocument: async (repository) => {
          const snapshot = get();
          if (snapshot.readOnlyMode) {
            set({ saveStatus: 'error', saveError: 'readOnly' });
            return false;
          }
          const targetRevision = snapshot.document.revision;
          const targetOpenId = snapshot.openId;
          set({ saveStatus: 'saving', saveError: null });

          const res = await saveDocumentSnapshot(
            repository,
            snapshot.document,
            snapshot.lastStoredRevision,
          );

          const latest = get();
          if (latest.openId !== targetOpenId || latest.document.id !== snapshot.document.id) {
            return false;
          }

          if (!res.ok) {
            set({ saveStatus: 'error', saveError: res.error });
            return false;
          }

          set({
            lastStoredRevision: res.value.revision,
            saveStatus: latest.document.revision === targetRevision ? 'saved' : 'idle',
            saveError: null,
          });
          return true;
        },
      }),
      {
        limit: 100,
        partialize: (state): WorkbenchDocumentSlice => ({
          document: state.document,
        }),
        equality: (pastState, currentState) => pastState.document === currentState.document,
      },
    ),
  );

  return store;
}

export type WorkbenchStore = ReturnType<typeof createWorkbenchStore>;
