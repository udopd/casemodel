'use client';

import { useEffect, useEffectEvent, useMemo, useRef, useState, useSyncExternalStore, type ChangeEvent } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Download,
  FileCode2,
  FilePlus2,
  FileText,
  FileUp,
  Frame,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  PanelLeft,
  PanelRight,
  Redo2,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Undo2,
  X,
  XCircle,
} from 'lucide-react';
import { useStore } from 'zustand';
import { rectsOverlap } from '@/core/layout/bounds';
import { defaultNodeSize } from '@/core/layout/placement';
import type {
  AsyncComputePort,
  ClockPort,
  FileImportPort,
  IdGeneratorPort,
  RepositoryPort,
} from '@/core/ports';
import type { ExportError, ExportRequest, ExportSnapshot } from '@/core/ports/export';
import type { PlacementPort } from '@/core/ports/geometry';
import type { MeasurementPort } from '@/core/ports/measurement';
import {
  boundaryIdSchema,
  conceptIdSchema,
  decompositionIdSchema,
  deriveDisplayCodes,
  diagramIdSchema,
  endIdSchema,
  networkIdSchema,
  nodeIdSchema,
  openIdSchema,
  projectIdSchema,
  relationIdSchema,
  vertexIdSchema,
  type Action,
  type Concept,
  type ConceptId,
  type Decomposition,
  type DeleteTarget,
  type Diagnostic,
  type Diagram,
  type DiagramId,
  type EntityId,
  type Endpoint,
  type FileArtifact,
  type JunctionOp,
  type ModelValidationState,
  type Node,
  type NodeId,
  type Point,
  type ProjectDocument,
  type ProjectId,
  type ProjectSummary,
  type Rect,
  type BoundaryId,
  type VertexId,
} from '@/core/schema';
import { decodeProjectDocument } from '@/core/validators/structure';
import {
  WORKBENCH_COPY_RU,
  formatDiagnosticMessageRu,
  formatEditErrorRu,
  formatOpenFileErrorRu,
  formatSaveStatusRu,
  formatValidationStatusRu,
} from '@/i18n/ru';
import {
  createStaticShellWorkbenchStore,
  type CanvasTool,
  type WorkbenchStore,
} from '@/store/workbench-store';
import { DiagramCanvas } from '@/components/canvas/DiagramCanvas';
import {
  BorderArrowTunnelDialog,
  ConsistencyReportDialog,
  DiagramManagerDialog,
  GoToActivityDialog,
  SelectJunctionTypeDialog,
  ZoomDialog,
} from './bpwin/BpwinDialogs';
import {
  DiagramPropertiesDialog,
  DictionaryEditorDialog,
  ModelPropertiesDialog,
  ObjectPropertiesDialog,
} from './bpwin/BpwinPropertyDialogs';
import { DecomposeWizardDialog } from './bpwin/DecomposeWizardDialog';
import { NodeTreeView } from './bpwin/NodeTreeView';
import { StandardToolbar } from './bpwin/StandardToolbar';
import {
  DEFAULT_MODEL_DISPLAY_OPTIONS,
  type BpwinDialogState,
  type ModelDisplayOptions,
  type ZoomRequest,
  type ZoomTarget,
} from './bpwin/types';
import { ExplorerPanel } from './ExplorerPanel';
import { InspectorPanel } from './InspectorPanel';
import { ModelSearch } from './ModelSearch';
import { ToolboxPalette } from './ToolboxPalette';
import { MenuCommand, WorkbenchMenu } from './WorkbenchMenu';

const AUTOSAVE_DEBOUNCE_MS = 500;
const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
const toolbar = WORKBENCH_COPY_RU.toolbar;
const menus = WORKBENCH_COPY_RU.menus;
const COMPACT_WORKBENCH = '(width < 64rem)';

function subscribeToCompactLayout(onChange: () => void) {
  const media = window.matchMedia(COMPACT_WORKBENCH);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}

function readCompactLayout() {
  return window.matchMedia(COMPACT_WORKBENCH).matches;
}

type PlacementTool = Exclude<CanvasTool, 'select' | 'connect' | 'tunnel'>;

export interface ActiveProjectPointerPort {
  readActiveProjectId: () => ProjectId | null;
  writeActiveProjectId: (id: ProjectId) => void;
}

export interface PdfProgressState {
  readonly completed: number;
  readonly total: number;
  readonly stageLabel: string;
}

export interface TabLockHandle {
  takeOver: () => void;
  refreshLease: () => void;
  dispose: () => void;
}

export interface WorkbenchShellProps {
  readonly clock: ClockPort;
  readonly ids: IdGeneratorPort;
  readonly repository?: RepositoryPort;
  readonly fileImporter?: FileImportPort;
  readonly placementPort?: PlacementPort;
  readonly textMeasurementPort?: MeasurementPort;
  readonly computePort?: AsyncComputePort;
  readonly createExporter?: (options: {
    signal?: AbortSignal;
    isCurrent: () => boolean;
    onProgress?: (p: PdfProgressState) => void;
  }) => ExportSnapshot;
  readonly acquireTabLock?: (
    projectId: ProjectId,
    onReadOnlyChange: (readOnly: boolean) => void,
  ) => TabLockHandle;
  readonly activeProjectPointer?: ActiveProjectPointerPort;
  readonly onDownloadArtifact?: (artifact: FileArtifact) => void;
  readonly sampleDocumentFactory?: () => ProjectDocument;
}

function createInitialStaticShellStore(): WorkbenchStore {
  return createStaticShellWorkbenchStore({
    title: WORKBENCH_COPY_RU.defaultProjectTitle,
    contextActivityName: WORKBENCH_COPY_RU.defaultContextActivityName,
    author: WORKBENCH_COPY_RU.defaultAuthor,
    frameDateLabel: '30.11.2026',
  });
}

function formatFrameDateRu(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return '01.12.2026';
  return `${match[3]}.${match[2]}.${match[1]}`;
}

function formatShortUpdatedAt(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso);
  if (!match) return iso.slice(0, 10);
  return `${match[3]}.${match[2]}.${match[1]} ${match[4]}:${match[5]}`;
}

function renderValidationIcon(state: ModelValidationState) {
  switch (state) {
    case 'checking':
      return <Loader2 className="h-4 w-4 animate-spin text-[#2563EB]" aria-hidden="true" />;
    case 'valid':
      return <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />;
    case 'warnings':
      return <AlertTriangle className="h-4 w-4 text-amber-600" aria-hidden="true" />;
    case 'errors':
      return <AlertCircle className="h-4 w-4 text-red-600" aria-hidden="true" />;
    case 'failed':
      return <XCircle className="h-4 w-4 text-red-700" aria-hidden="true" />;
  }
}

function createNodeForTool(
  tool: PlacementTool,
  nodeId: NodeId,
  count: number,
  junctionOp: JunctionOp,
  ids: IdGeneratorPort,
): { node: Node; newConcepts: Concept[]; size: { width: number; height: number } } {
  const newConcepts: Concept[] = [];
  if (tool === 'addProcess') {
    return {
      node: { id: nodeId, kind: 'process', name: `Процесс ${count + 1}` },
      newConcepts,
      size: defaultNodeSize('process'),
    };
  }
  if (tool === 'addExternal') {
    const cId = conceptIdSchema.parse(ids.nextId('con'));
    newConcepts.push({
      id: cId,
      kind: 'external',
      name: `Внешняя сущность ${count + 1}`,
      definition: '',
    });
    return {
      node: { id: nodeId, kind: 'external', concept: cId },
      newConcepts,
      size: defaultNodeSize('external'),
    };
  }
  if (tool === 'addStore') {
    const cId = conceptIdSchema.parse(ids.nextId('con'));
    newConcepts.push({
      id: cId,
      kind: 'store',
      name: `Хранилище ${count + 1}`,
      definition: '',
    });
    return {
      node: { id: nodeId, kind: 'store', concept: cId },
      newConcepts,
      size: defaultNodeSize('store'),
    };
  }
  if (tool === 'addUow') {
    return {
      node: {
        id: nodeId,
        kind: 'uow',
        name: `Действие ${count + 1}`,
        context: '',
        elaboration: '',
      },
      newConcepts,
      size: defaultNodeSize('uow'),
    };
  }
  if (tool === 'addJunction') {
    return {
      node: {
        id: nodeId,
        kind: 'junction',
        op: junctionOp,
        intent: 'out',
      },
      newConcepts,
      size: defaultNodeSize('junction'),
    };
  }
  if (tool === 'addReferent') {
    return {
      node: {
        id: nodeId,
        kind: 'referent',
        name: `NOTE: Примечание ${count + 1}`,
        target: { unresolved: 'ref_pending' },
      },
      newConcepts,
      size: defaultNodeSize('referent'),
    };
  }
  return {
    node: { id: nodeId, kind: 'activity', name: `Функция ${count + 1}` },
    newConcepts,
    size: defaultNodeSize('activity'),
  };
}

export function WorkbenchShell({
  clock,
  ids,
  repository,
  fileImporter,
  placementPort,
  textMeasurementPort,
  computePort,
  createExporter,
  acquireTabLock,
  activeProjectPointer,
  onDownloadArtifact,
  sampleDocumentFactory,
}: WorkbenchShellProps) {
  const [store] = useState<WorkbenchStore>(() => createInitialStaticShellStore());
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const fileDialogRef = useRef<HTMLDialogElement>(null);
  const importConflictDialogRef = useRef<HTMLDialogElement>(null);
  const searchDialogRef = useRef<HTMLDialogElement>(null);
  const helpDialogRef = useRef<HTMLDialogElement>(null);
  const tabLockRef = useRef<TabLockHandle | null>(null);
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasUserMutatedRef = useRef(false);
  const pdfAbortRef = useRef<AbortController | null>(null);

  const [statusFilter, setStatusFilter] = useState<'all' | 'error' | 'warning'>('all');
  const [notationFilter, setNotationFilter] = useState('');
  const [diagramFilter, setDiagramFilter] = useState('');
  const [focusRequest, setFocusRequest] = useState<{ diagramId: DiagramId; subject: EntityId } | null>(null);
  const [mobilePanel, setMobilePanel] = useState<'explorer' | 'inspector' | null>(null);
  const compactLayout = useSyncExternalStore(subscribeToCompactLayout, readCompactLayout, () => false);
  const [noticeBanner, setNoticeBanner] = useState<string | null>(null);
  const [selectedJunctionOp, setSelectedJunctionOp] = useState<JunctionOp>('andAsync');
  const [pdfProgress, setPdfProgress] = useState<PdfProgressState | null>(null);
  const [savedProjects, setSavedProjects] = useState<ProjectSummary[]>([]);
  const [projectListFailed, setProjectListFailed] = useState(false);
  const [importConflict, setImportConflict] = useState<{
    readonly importedDoc: ProjectDocument;
    readonly existingSummary: ProjectSummary;
  } | null>(null);
  const [bpwinDialog, setBpwinDialog] = useState<BpwinDialogState>({ kind: 'none' });
  const [displayOptions, setDisplayOptions] = useState<ModelDisplayOptions>(
    DEFAULT_MODEL_DISPLAY_OPTIONS,
  );
  const [defaultIdef3RelationKind, setDefaultIdef3RelationKind] = useState<
    'precedence' | 'relational' | 'objectFlow'
  >('precedence');
  const [stdToolbarOpen, setStdToolbarOpen] = useState(true);
  const [toolboxOpen, setToolboxOpen] = useState(true);
  const [statusBarVisible, setStatusBarVisible] = useState(true);
  const [nodeTreeOpen, setNodeTreeOpen] = useState(false);
  const [zoomPercent, setZoomPercent] = useState(100);
  const [zoomRequest, setZoomRequest] = useState<ZoomRequest | null>(null);
  const [nodeClipboard, setNodeClipboard] = useState<Array<{ node: Node; bounds: Rect }> | null>(null);

  const document = useStore(store, (s) => s.document);
  const openId = useStore(store, (s) => s.openId);
  const activeDiagramId = useStore(store, (s) => s.activeDiagramId);
  const selectedEntityId = useStore(store, (s) => s.selectedEntityId);
  const selectedEntityIds = useStore(store, (s) => s.selectedEntityIds);
  const explorerOpen = useStore(store, (s) => s.explorerOpen);
  const explorerTab = useStore(store, (s) => s.explorerTab);
  const inspectorOpen = useStore(store, (s) => s.inspectorOpen);
  const statusDrawerOpen = useStore(store, (s) => s.statusDrawerOpen);
  const activeTool = useStore(store, (s) => s.activeTool);
  const readOnlyMode = useStore(store, (s) => s.readOnlyMode);
  const recoveryNotice = useStore(store, (s) => s.recoveryNotice);
  const saveStatus = useStore(store, (s) => s.saveStatus);
  const saveError = useStore(store, (s) => s.saveError);
  const lastEditError = useStore(store, (s) => s.lastEditError);
  const validation = useStore(store, (s) => s.validation);
  const routesByDiagram = useStore(store, (s) => s.routesByDiagram);

  const setActiveDiagram = useStore(store, (s) => s.setActiveDiagram);
  const setSelectedEntity = useStore(store, (s) => s.setSelectedEntity);
  const setSelectedEntities = useStore(store, (s) => s.setSelectedEntities);
  const openDiagnosticSubject = useStore(store, (s) => s.openDiagnosticSubject);
  const toggleExplorer = useStore(store, (s) => s.toggleExplorer);
  const setExplorerTab = useStore(store, (s) => s.setExplorerTab);
  const toggleInspector = useStore(store, (s) => s.toggleInspector);
  const toggleStatusDrawer = useStore(store, (s) => s.toggleStatusDrawer);
  const setActiveTool = useStore(store, (s) => s.setActiveTool);
  const setReadOnlyMode = useStore(store, (s) => s.setReadOnlyMode);
  const setRecoveryNotice = useStore(store, (s) => s.setRecoveryNotice);
  const dispatchAction = useStore(store, (s) => s.dispatchAction);
  const renameProject = useStore(store, (s) => s.renameProject);
  const undoRevision = useStore(store, (s) => s.undoRevision);
  const redoRevision = useStore(store, (s) => s.redoRevision);
  const revalidateModel = useStore(store, (s) => s.revalidateModel);
  const setComputePort = useStore(store, (s) => s.setComputePort);
  const replaceProject = useStore(store, (s) => s.replaceProject);
  const resetToFreshProject = useStore(store, (s) => s.resetToFreshProject);
  const exportSnapshot = useStore(store, (s) => s.exportSnapshot);
  const runAutoLayout = useStore(store, (s) => s.runAutoLayout);
  const loadOrRecoverProject = useStore(store, (s) => s.loadOrRecoverProject);
  const persistActiveDocument = useStore(store, (s) => s.persistActiveDocument);

  const canUndo = useStore(store.temporal, (t) => t.pastStates.length > 0);
  const canRedo = useStore(store.temporal, (t) => t.futureStates.length > 0);

  const [titleDraft, setTitleDraft] = useState(document.meta.title);
  const [prevDocTitle, setPrevDocTitle] = useState(document.meta.title);
  if (prevDocTitle !== document.meta.title) {
    setPrevDocTitle(document.meta.title);
    setTitleDraft(document.meta.title);
  }

  useEffect(() => {
    setComputePort(computePort ?? null, ids);
    return () => {
      setComputePort(null);
    };
  }, [computePort, ids, setComputePort]);

  const model = document.models[0];
  const activeDiagram =
    model?.diagrams.find((item) => item.id === activeDiagramId) ?? model?.diagrams[0];
  const displayCodes = useMemo(() => model ? deriveDisplayCodes(model) : null, [model]);
  const frameVisible = activeDiagram
    ? (document.presentation.pages[activeDiagram.id]?.showFrame ?? true)
    : true;

  const selectedNode = activeDiagram?.nodes.find((n) => n.id === selectedEntityId) ?? null;
  const activeParentDec = activeDiagram
    ? model?.decompositions.find((d) => d.child === activeDiagram.id)
    : undefined;
  const parentDiagramOfActive = activeParentDec
    ? model?.diagrams.find((d) => d.nodes.some((n) => n.id === activeParentDec.parentNode))
    : undefined;
  const selectedChildDec = selectedNode
    ? model?.decompositions.find((d) => d.parentNode === selectedNode.id)
    : undefined;
  const contextBlock = activeDiagram?.id === model?.root && activeDiagram?.nodes.length === 1
    ? activeDiagram.nodes[0]
    : undefined;
  const menuNode = selectedNode ?? (selectedEntityId === null ? contextBlock : undefined);
  const contextDecomposition = model?.decompositions.find((item) => item.parentNode === contextBlock?.id);
  const menuDecomposition = model?.decompositions.find((item) => item.parentNode === menuNode?.id);
  const diagramById = useMemo(() => new Map(model?.diagrams.map((diagram) => [diagram.id, diagram])), [model]);
  const diagramPath: Diagram[] = [];
  for (let diagram = activeDiagram; diagram; ) {
    diagramPath.unshift(diagram);
    const diagramId = diagram.id;
    const parentNode = model?.decompositions.find((item) => item.child === diagramId)?.parentNode;
    diagram = parentNode ? model?.diagrams.find((item) => item.nodes.some((node) => node.id === parentNode)) : undefined;
  }

  const navigateTo = (diagramId: DiagramId, subject?: EntityId) => {
    setNodeTreeOpen(false);
    setActiveDiagram(diagramId);
    if (subject) {
      setSelectedEntity(subject);
      setFocusRequest({ diagramId, subject });
    } else {
      setFocusRequest(null);
    }
    setMobilePanel(null);
  };

  // Restore last active project from LocalStorage on mount (with automatic backup slot recovery)
  useEffect(() => {
    if (!repository || !activeProjectPointer) return;
    const savedId = activeProjectPointer.readActiveProjectId();
    if (!savedId) return;

    void loadOrRecoverProject(
      savedId,
      repository,
      openIdSchema.parse(ids.nextId('open')),
      ids,
      WORKBENCH_COPY_RU.banners.recoveredBackup,
    ).then((res) => {
      if (!res.ok) {
        setNoticeBanner(
          res.error === 'corrupt'
            ? 'Повреждены оба слота хранения проекта. Загружен чистый проект.'
            : null,
        );
      }
    });
  }, [activeProjectPointer, ids, loadOrRecoverProject, repository]);

  // Multi-tab single-writer lock lease per active project ID
  useEffect(() => {
    if (!acquireTabLock) return;
    tabLockRef.current?.dispose();
    setReadOnlyMode(false);
    const lock = acquireTabLock(document.id, (ro) => {
      setReadOnlyMode(ro);
    });
    tabLockRef.current = lock;
    return () => {
      lock.dispose();
      tabLockRef.current = null;
    };
  }, [acquireTabLock, document.id, openId, setReadOnlyMode]);

  // Debounced 500ms autosave after user edits
  useEffect(() => {
    if (!repository || !hasUserMutatedRef.current || readOnlyMode) return;
    if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);

    autosaveTimerRef.current = setTimeout(() => {
      tabLockRef.current?.refreshLease();
      const projectId = store.getState().document.id;
      void persistActiveDocument(repository).then((saved) => {
        if (saved) activeProjectPointer?.writeActiveProjectId(projectId);
      });
    }, AUTOSAVE_DEBOUNCE_MS);

    return () => {
      if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    };
  }, [activeProjectPointer, document.revision, openId, persistActiveDocument, readOnlyMode, repository, store]);

  const dispatchWithMark = (action: Action): boolean => {
    hasUserMutatedRef.current = true;
    const res = dispatchAction(action, clock, ids);
    if (!res.ok) {
      setNoticeBanner(formatEditErrorRu(res.error));
      return false;
    }
    setNoticeBanner(null);
    return true;
  };

  const handleTitleCommit = () => {
    const trimmed = titleDraft.trim();
    if (!trimmed || trimmed === document.meta.title) {
      setTitleDraft(document.meta.title);
      return;
    }
    hasUserMutatedRef.current = true;
    renameProject(trimmed, clock, ids);
  };

  const handleCreateNodeWithTool = (point?: Point) => {
    if (!activeDiagram || activeTool === 'select' || activeTool === 'connect' || activeTool === 'tunnel' || readOnlyMode) return;
    const count = activeDiagram.nodes.length;
    const nodeId = nodeIdSchema.parse(ids.nextId('nod'));
    const built = createNodeForTool(
      activeTool,
      nodeId,
      count,
      selectedJunctionOp,
      ids,
    );
    const existingRects = activeDiagram.nodes
      .map((n) => document.presentation.nodes[n.id]?.bounds)
      .filter((r): r is Rect => Boolean(r));
    let candidateX = point
      ? Math.max(84, Math.round(point.x - built.size.width / 2))
      : 120 + (count % 3) * 236;
    let candidateY = point
      ? Math.max(114, Math.round(point.y - built.size.height / 2))
      : 132 + Math.floor(count / 3) * 124;
    let bounds: Rect = {
      x: candidateX,
      y: candidateY,
      width: built.size.width,
      height: built.size.height,
    };
    if (point && existingRects.some((rect) => rectsOverlap(bounds, rect, 8))) {
      setNoticeBanner(WORKBENCH_COPY_RU.canvas.placementOccupied);
      return;
    }
    let tries = 0;
    while (!point && existingRects.some((r) => rectsOverlap(bounds, r, 16)) && tries < 20) {
      candidateX += 228;
      if (candidateX + built.size.width > 940) {
        candidateX = 112;
        candidateY += 116;
      }
      bounds = {
        x: candidateX,
        y: candidateY,
        width: built.size.width,
        height: built.size.height,
      };
      tries += 1;
    }
    if (tries === 20 && existingRects.some((rect) => rectsOverlap(bounds, rect, 16))) {
      setNoticeBanner(WORKBENCH_COPY_RU.canvas.placementOccupied);
      return;
    }

    const okCreated = dispatchWithMark({
      kind: 'createNode',
      diagram: activeDiagram.id,
      node: built.node,
      bounds,
      newConcepts: built.newConcepts,
    });
    if (okCreated) {
      setSelectedEntity(nodeId);
      setActiveTool('select');
      if (!point) setFocusRequest({ diagramId: activeDiagram.id, subject: nodeId });
    }
  };

  const handleCreateBoundary = () => {
    if (!activeDiagram) return;
    const bndId = boundaryIdSchema.parse(ids.nextId('bnd'));
    const conId = conceptIdSchema.parse(ids.nextId('con'));
    const countLeft = activeDiagram.boundaries.filter((b) => b.side === 'left').length;
    const okCreated = dispatchWithMark({
      kind: 'createBoundary',
      diagram: activeDiagram.id,
      boundary: {
        id: bndId,
        side: 'left',
        order: activeDiagram.boundaries.length + 1,
        concept: conId,
        origin: 'authored',
      },
      anchor: { x: 36, y: 150 + countLeft * 64 },
      newConcepts: [
        { id: conId, kind: 'flow', name: `Внешний поток ${activeDiagram.boundaries.length + 1}`, definition: '', parts: [] },
      ],
    });
    if (okCreated) setSelectedEntity(bndId);
  };

  const handleInsertExistingActor = (concept: Concept) => {
    if (!activeDiagram || activeDiagram.notation !== 'DFD') return;
    const nodeId = nodeIdSchema.parse(ids.nextId('nod'));
    const count = activeDiagram.nodes.length;
    const kind = concept.kind === 'store' ? 'store' : 'external';
    const sz = defaultNodeSize(kind);
    const okCreated = dispatchWithMark({
      kind: 'createNode',
      diagram: activeDiagram.id,
      node: { id: nodeId, kind, concept: concept.id },
      bounds: { x: 110 + (count % 3) * 200, y: 140 + Math.floor(count / 3) * 116, width: sz.width, height: sz.height },
      newConcepts: [],
    });
    if (okCreated) setSelectedEntity(nodeId);
  };

  const handlePermissiveConnect = (source: Endpoint, target: Endpoint) => {
    if (!activeDiagram) return;
    const relId = relationIdSchema.parse(ids.nextId('rel'));
    const fromEnd = {
      id: endIdSchema.parse(ids.nextId('end')),
      at: source,
      order: activeDiagram.relations.length + 1,
    };
    const toEnd = {
      id: endIdSchema.parse(ids.nextId('end')),
      at: target,
      order: activeDiagram.relations.length + 1,
    };

    if (activeDiagram.notation === 'IDEF0') {
      const existingBoundaryConcept =
        'boundary' in source
          ? activeDiagram.boundaries.find((b) => b.id === source.boundary)?.concept
          : 'boundary' in target
            ? activeDiagram.boundaries.find((b) => b.id === target.boundary)?.concept
            : undefined;
      const conceptId = existingBoundaryConcept ?? conceptIdSchema.parse(ids.nextId('con'));
      const newConcepts: Concept[] = existingBoundaryConcept
        ? []
        : [{ id: conceptId, kind: 'flow', name: 'Новый поток', definition: '', parts: [] }];
      const networkId = networkIdSchema.parse(ids.nextId('net'));
      dispatchWithMark({
        kind: 'connect',
        diagram: activeDiagram.id,
        newConcepts,
        newNetworks: [{ id: networkId, vertices: [] }],
        relation: {
          id: relId,
          kind: 'segment',
          network: networkId,
          concept: conceptId,
          from: fromEnd,
          to: toEnd,
        },
      });
    } else if (activeDiagram.notation === 'DFD') {
      const existingBoundaryConcept =
        'boundary' in source
          ? activeDiagram.boundaries.find((b) => b.id === source.boundary)?.concept
          : 'boundary' in target
            ? activeDiagram.boundaries.find((b) => b.id === target.boundary)?.concept
            : undefined;
      const conceptId = existingBoundaryConcept ?? conceptIdSchema.parse(ids.nextId('con'));
      const newConcepts: Concept[] = existingBoundaryConcept
        ? []
        : [{ id: conceptId, kind: 'flow', name: 'Поток данных', definition: '', parts: [] }];
      dispatchWithMark({
        kind: 'connect',
        diagram: activeDiagram.id,
        newConcepts,
        newNetworks: [],
        relation: {
          id: relId,
          kind: 'dataFlow',
          concept: conceptId,
          from: fromEnd,
          to: toEnd,
        },
      });
    } else {
      const label =
        defaultIdef3RelationKind === 'relational'
          ? 'Связь'
          : defaultIdef3RelationKind === 'objectFlow'
            ? 'Поток объектов'
            : 'Последовательность';
      dispatchWithMark({
        kind: 'connect',
        diagram: activeDiagram.id,
        newConcepts: [],
        newNetworks: [],
        relation: {
          id: relId,
          kind: defaultIdef3RelationKind,
          label,
          from: fromEnd,
          to: toEnd,
        },
      });
    }
  };

  const handleDeleteSelectionIds = (entityIds: readonly EntityId[]) => {
    if (!activeDiagram || entityIds.length === 0) return;
    const targets: DeleteTarget[] = [];
    for (const entityId of entityIds) {
      if (activeDiagram.nodes.some((n) => n.id === entityId)) {
        targets.push({ node: nodeIdSchema.parse(entityId) });
      } else if (activeDiagram.relations.some((r) => r.id === entityId)) {
        targets.push({ relation: relationIdSchema.parse(entityId) });
      } else if (activeDiagram.boundaries.some((b) => b.id === entityId)) {
        targets.push({ boundary: boundaryIdSchema.parse(entityId) });
      } else if (activeDiagram.networks.some((net) => net.vertices.some((v) => v.id === entityId))) {
        targets.push({ vertex: vertexIdSchema.parse(entityId) });
      }
    }
    if (targets.length === 0) return;
    const okDel = dispatchWithMark({
      kind: 'deleteSelection',
      diagram: activeDiagram.id,
      targets,
      descendants: 'cascade',
    });
    if (okDel) setSelectedEntity(null);
  };

  const handleDeleteSelected = () => {
    const idsToDelete = selectedEntityIds.length > 0
      ? selectedEntityIds
      : selectedEntityId
        ? [selectedEntityId]
        : [];
    handleDeleteSelectionIds(idsToDelete);
  };

  const handleDecompose = (node: Node, policy: Decomposition['policy']) => {
    const childDiagramId = diagramIdSchema.parse(ids.nextId('dgm'));
    const decId = decompositionIdSchema.parse(ids.nextId('dec'));
    const title =
      node.kind === 'activity' || node.kind === 'process' || node.kind === 'uow'
        ? node.name
        : 'Декомпозиция';

    const okDec = dispatchWithMark({
      kind: 'decompose',
      parentNode: node.id,
      decomposition: decId,
      child: childDiagramId,
      title,
      policy,
    });
    if (okDec) navigateTo(childDiagramId);
  };

  const handleReplaceDecomposition = (dec: Decomposition, policy: Decomposition['policy']) => {
    const childDiagramId = diagramIdSchema.parse(ids.nextId('dgm'));
    const newDecId = decompositionIdSchema.parse(ids.nextId('dec'));
    const parentNode = model?.diagrams
      .flatMap((d) => d.nodes)
      .find((n) => n.id === dec.parentNode);
    const title =
      parentNode && (parentNode.kind === 'activity' || parentNode.kind === 'process' || parentNode.kind === 'uow')
        ? parentNode.name
        : 'Декомпозиция';

    const okRep = dispatchWithMark({
      kind: 'replaceDecomposition',
      decomposition: dec.id,
      newDecomposition: newDecId,
      child: childDiagramId,
      title,
      policy,
    });
    if (okRep) navigateTo(childDiagramId);
  };

  const handleDeleteDecomposition = (dec: Decomposition) => {
    const parentDgm = model?.diagrams.find((d) => d.nodes.some((n) => n.id === dec.parentNode));
    if (!parentDgm) return;
    const okDel = dispatchWithMark({
      kind: 'deleteSelection',
      diagram: parentDgm.id,
      targets: [{ decomposition: dec.id }],
      descendants: 'cascade',
    });
    if (okDel) navigateTo(parentDgm.id, dec.parentNode);
  };

  const handleCopySelection = () => {
    if (!activeDiagram) return;
    const idSet = new Set<EntityId>(selectedEntityIds);
    if (selectedEntityId) idSet.add(selectedEntityId);
    const items = activeDiagram.nodes
      .filter((n) => idSet.has(n.id))
      .map((n) => ({
        node: n,
        bounds: document.presentation.nodes[n.id]?.bounds ?? { x: 120, y: 120, width: 170, height: 84 },
      }));
    if (items.length > 0) {
      setNodeClipboard(items);
    }
  };

  const handlePasteClipboard = () => {
    if (!activeDiagram || !nodeClipboard || nodeClipboard.length === 0 || readOnlyMode) return;
    const compatible: Array<{ node: Node; bounds: Rect }> = [];
    const newConcepts: Concept[] = [];
    const neededConcepts = new Map<ConceptId, Concept>();
    for (const c of model?.dictionary ?? []) {
      neededConcepts.set(c.id, c);
    }

    for (const item of nodeClipboard) {
      const n = item.node;
      const allowed =
        (activeDiagram.notation === 'IDEF0' && n.kind === 'activity') ||
        (activeDiagram.notation === 'DFD' && (n.kind === 'process' || n.kind === 'external' || n.kind === 'store')) ||
        (activeDiagram.notation === 'IDEF3' && (n.kind === 'uow' || n.kind === 'junction' || n.kind === 'referent'));
      if (!allowed) continue;

      const newId = nodeIdSchema.parse(ids.nextId('nod'));
      const offsetBounds: Rect = {
        ...item.bounds,
        x: Math.round(item.bounds.x + 36),
        y: Math.round(item.bounds.y + 36),
      };
      let cloned: Node;
      if (n.kind === 'activity' || n.kind === 'process') {
        cloned = { ...n, id: newId, name: n.name.endsWith('(копия)') ? n.name : `${n.name} (копия)` };
      } else if (n.kind === 'uow') {
        cloned = { ...n, id: newId, name: n.name.endsWith('(копия)') ? n.name : `${n.name} (копия)` };
      } else if (n.kind === 'referent') {
        cloned = { ...n, id: newId, name: `${n.name} (копия)` };
      } else if (n.kind === 'external' || n.kind === 'store') {
        const srcConcept = neededConcepts.get(n.concept);
        if (srcConcept && !model?.dictionary.some((d) => d.id === srcConcept.id)) {
          newConcepts.push(srcConcept);
        }
        cloned = { ...n, id: newId };
      } else {
        cloned = { ...n, id: newId };
      }
      compatible.push({ node: cloned, bounds: offsetBounds });
    }
    if (compatible.length === 0) return;

    const okPaste = dispatchWithMark({
      kind: 'pasteNodes',
      diagram: activeDiagram.id,
      nodes: compatible,
      newConcepts,
    });
    if (okPaste) {
      setSelectedEntities(compatible.map((item) => item.node.id));
      setNodeClipboard(compatible);
    }
  };

  const siblingDiagrams: Diagram[] = (() => {
    if (!model || !activeDiagram || !activeParentDec) return [];
    const parentDgm = model.diagrams.find((d) =>
      d.nodes.some((n) => n.id === activeParentDec.parentNode),
    );
    if (!parentDgm) return [];
    const siblingIds = new Set<DiagramId>();
    for (const pNode of parentDgm.nodes) {
      const dec = model.decompositions.find((d) => d.parentNode === pNode.id);
      if (dec) siblingIds.add(dec.child);
    }
    return model.diagrams.filter((d) => siblingIds.has(d.id));
  })();

  const handleGoSibling = () => {
    if (!activeDiagram || siblingDiagrams.length < 2) return;
    const idx = siblingDiagrams.findIndex((d) => d.id === activeDiagram.id);
    const next = siblingDiagrams[(idx + 1) % siblingDiagrams.length];
    if (next) navigateTo(next.id);
  };

  const handleTriggerZoom = (req: ZoomTarget) => {
    setZoomRequest({ ...req, seq: (zoomRequest?.seq ?? 0) + 1 });
  };

  const handleToolboxChild = () => {
    const candidate = selectedNode ?? contextBlock;
    if (!candidate) return;
    const existingDec = model?.decompositions.find((d) => d.parentNode === candidate.id);
    if (existingDec) {
      navigateTo(existingDec.child);
      return;
    }
    if (
      !readOnlyMode &&
      (candidate.kind === 'activity' || candidate.kind === 'process' || candidate.kind === 'uow')
    ) {
      setBpwinDialog({ kind: 'decomposeWizard', parentNode: candidate });
    }
  };

  const handleInlineRename = (
    target: { readonly kind: 'node' | 'relation' | 'boundary'; readonly id: EntityId },
    nextName: string,
  ) => {
    if (!activeDiagram) return;
    if (target.kind === 'node') {
      const node = activeDiagram.nodes.find((n) => n.id === target.id);
      if (!node) return;
      if (node.kind === 'external' || node.kind === 'store') {
        dispatchWithMark({ kind: 'updateConcept', concept: node.concept, name: nextName });
      } else if (node.kind !== 'junction') {
        dispatchWithMark({
          kind: 'updateNode',
          diagram: activeDiagram.id,
          node: node.id,
          patch: { name: nextName },
        });
      }
      return;
    }
    if (target.kind === 'boundary') {
      const boundary = activeDiagram.boundaries.find((b) => b.id === target.id);
      if (!boundary) return;
      dispatchWithMark({ kind: 'updateConcept', concept: boundary.concept, name: nextName });
      return;
    }
    const rel = activeDiagram.relations.find((r) => r.id === target.id);
    if (!rel) return;
    if (rel.kind === 'segment' || rel.kind === 'dataFlow') {
      dispatchWithMark({ kind: 'updateConcept', concept: rel.concept, name: nextName });
    } else {
      dispatchWithMark({
        kind: 'updateRelation',
        diagram: activeDiagram.id,
        relation: rel.id,
        label: nextName,
      });
    }
  };

  const handleCreateBoundaryAt = (point: Point) => {
    if (!activeDiagram || activeDiagram.notation === 'IDEF3') return;
    const pageBounds = document.presentation.pages[activeDiagram.id]?.bounds ?? {
      x: 0,
      y: 0,
      width: 1020,
      height: 640,
    };
    const dLeft = Math.abs(point.x);
    const dRight = Math.abs(pageBounds.width - point.x);
    const dTop = Math.abs(point.y - 96);
    const dBottom = Math.abs(pageBounds.height - 62 - point.y);
    const minDist = Math.min(dLeft, dRight, dTop, dBottom);
    const side =
      minDist === dRight
        ? 'right'
        : minDist === dTop
          ? 'top'
          : minDist === dBottom
            ? 'bottom'
            : 'left';
    const anchor: Point =
      side === 'left'
        ? { x: 24, y: Math.max(106, Math.min(pageBounds.height - 72, point.y)) }
        : side === 'right'
          ? { x: pageBounds.width - 24, y: Math.max(106, Math.min(pageBounds.height - 72, point.y)) }
          : side === 'top'
            ? { x: Math.max(48, Math.min(pageBounds.width - 48, point.x)), y: 108 }
            : { x: Math.max(48, Math.min(pageBounds.width - 48, point.x)), y: pageBounds.height - 68 };
    const bndId = boundaryIdSchema.parse(ids.nextId('bnd'));
    const conId = conceptIdSchema.parse(ids.nextId('con'));
    const okCreated = dispatchWithMark({
      kind: 'createBoundary',
      diagram: activeDiagram.id,
      boundary: {
        id: bndId,
        side,
        order: activeDiagram.boundaries.length + 1,
        concept: conId,
        origin: 'authored',
      },
      anchor,
      newConcepts: [
        { id: conId, kind: 'flow', name: `Внешний поток ${activeDiagram.boundaries.length + 1}`, definition: '', parts: [] },
      ],
    });
    if (okCreated) setSelectedEntity(bndId);
  };

  const handleImportFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (file.size === 0 || file.size > MAX_IMPORT_BYTES) {
      setNoticeBanner(formatOpenFileErrorRu('tooLarge'));
      return;
    }
    const initialOpenId = store.getState().openId;
    let bytes: Uint8Array;
    try {
      bytes = new Uint8Array(await file.arrayBuffer());
    } catch {
      setNoticeBanner(toolbar.readFileFailed);
      return;
    }

    let importedDoc: ProjectDocument;
    if (fileImporter) {
      const imported = await fileImporter.openFile(bytes);
      if (!imported.ok) {
        setNoticeBanner(formatOpenFileErrorRu(imported.error));
        return;
      }
      importedDoc = imported.value;
    } else {
      let decodedJson: unknown;
      try {
        decodedJson = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as unknown;
      } catch {
        setNoticeBanner(formatOpenFileErrorRu('invalidJson'));
        return;
      }

      const res = decodeProjectDocument(decodedJson);
      if (!res.ok) {
        setNoticeBanner(formatOpenFileErrorRu(res.error));
        return;
      }
      importedDoc = res.value;
    }

    if (initialOpenId !== store.getState().openId) return;

    if (repository) {
      const listRes = await repository.list();
      const existing = listRes.ok ? listRes.value.find((p) => p.id === importedDoc.id) : undefined;
      if (existing) {
        setImportConflict({ importedDoc, existingSummary: existing });
        importConflictDialogRef.current?.showModal();
        return;
      }
    }

    if (!(await saveBeforeSwitch())) return;
    hasUserMutatedRef.current = true;
    replaceProject(importedDoc, ids.nextId('open'), ids, null);
    setNoticeBanner(null);
  };

  const handleImportConflictCopy = async () => {
    const conflict = importConflict;
    importConflictDialogRef.current?.close();
    setImportConflict(null);
    if (!conflict || !(await saveBeforeSwitch())) return;
    const copyTitle = conflict.importedDoc.meta.title.endsWith('(копия)')
      ? conflict.importedDoc.meta.title
      : `${conflict.importedDoc.meta.title} (копия)`;
    const copyDoc: ProjectDocument = {
      ...conflict.importedDoc,
      id: projectIdSchema.parse(ids.nextId('prj')),
      meta: {
        ...conflict.importedDoc.meta,
        title: copyTitle,
        updatedAt: clock.nowIso(),
      },
    };
    hasUserMutatedRef.current = true;
    replaceProject(copyDoc, ids.nextId('open'), ids, null);
    setNoticeBanner(null);
  };

  const handleImportConflictOverwrite = async () => {
    const conflict = importConflict;
    importConflictDialogRef.current?.close();
    setImportConflict(null);
    if (!conflict) return;
    if (conflict.importedDoc.id !== store.getState().document.id && !(await saveBeforeSwitch())) {
      return;
    }
    const nextRev = Math.max(conflict.importedDoc.revision, conflict.existingSummary.revision + 1);
    const overwriteDoc: ProjectDocument = {
      ...conflict.importedDoc,
      revision: nextRev,
      meta: { ...conflict.importedDoc.meta, updatedAt: clock.nowIso() },
    };
    hasUserMutatedRef.current = true;
    replaceProject(overwriteDoc, ids.nextId('open'), ids, conflict.existingSummary.revision);
    activeProjectPointer?.writeActiveProjectId(overwriteDoc.id);
    setNoticeBanner(null);
  };

  const handleNewProject = async () => {
    if (!(await saveBeforeSwitch())) return;
    hasUserMutatedRef.current = false;
    resetToFreshProject(
      {
        title: WORKBENCH_COPY_RU.defaultProjectTitle,
        contextActivityName: WORKBENCH_COPY_RU.defaultContextActivityName,
        author: WORKBENCH_COPY_RU.defaultAuthor,
        frameDateLabel: formatFrameDateRu(clock.nowIso()),
      },
      clock,
      ids,
    );
    setNoticeBanner(null);
  };

  const handleSave = async () => {
    if (!repository) return false;
    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
    hasUserMutatedRef.current = true;
    tabLockRef.current?.refreshLease();
    const projectId = store.getState().document.id;
    const saved = await persistActiveDocument(repository);
    if (saved) activeProjectPointer?.writeActiveProjectId(projectId);
    return saved;
  };

  const saveBeforeSwitch = async () => {
    const current = store.getState();
    if (!hasUserMutatedRef.current ||
      current.lastStoredRevision === current.document.revision) return true;
    if (!(await handleSave())) return false;
    return current.openId === store.getState().openId &&
      current.document === store.getState().document;
  };

  const handleLoadSample = async () => {
    if (!sampleDocumentFactory || !(await saveBeforeSwitch())) return;
    const sample = sampleDocumentFactory();
    hasUserMutatedRef.current = false;
    replaceProject({ ...sample, id: projectIdSchema.parse(ids.nextId('prj')) }, ids.nextId('open'), ids, null);
    setNoticeBanner(null);
  };

  const handleOpenFiles = () => {
    fileDialogRef.current?.showModal();
    if (!repository) return;
    void repository.list().then((result) => {
      setProjectListFailed(!result.ok);
      setSavedProjects(result.ok
        ? result.value.toSorted((first, second) => second.updatedAt.localeCompare(first.updatedAt))
        : []);
    });
  };

  const handleOpenSavedProject = async (projectId: ProjectId) => {
    if (!repository || !(await saveBeforeSwitch())) return;
    const restored = await loadOrRecoverProject(
      projectId, repository, ids.nextId('open'), ids, WORKBENCH_COPY_RU.banners.recoveredBackup,
    );
    if (!restored.ok) {
      setNoticeBanner(toolbar.openProjectFailed);
      return;
    }
    hasUserMutatedRef.current = false;
    activeProjectPointer?.writeActiveProjectId(projectId);
    setNoticeBanner(null);
  };

  const handleDeleteSavedProject = async (project: ProjectSummary) => {
    if (!repository || project.id === document.id || readOnlyMode) return;
    const res = await repository.remove(project.id, project.revision);
    if (!res.ok) {
      setNoticeBanner(toolbar.deleteProjectFailed);
      return;
    }
    setSavedProjects((prev) => prev.filter((item) => item.id !== project.id));
  };

  const formatExportErrorRu = (error: ExportError): string => {
    if (error.code === 'cancelled') return 'Экспорт отменён.';
    if (error.code === 'checkFailed') return 'Не удалось проверить модель для отчёта.';
    if (error.code === 'geometry') {
      return error.cause.code === 'unmeasured' ? 'Не удалось получить размеры элементов диаграммы.'
        : 'Не удалось проложить все маршруты для экспорта.';
    }
    return 'Не удалось сформировать файл экспорта.';
  };

  const handleExportFile = async (request: ExportRequest) => {
    if (!createExporter) return;
    const res = await exportSnapshot(isCurrent => createExporter({ isCurrent }), request, ids);
    if (!res) return;
    if (res.ok) {
      onDownloadArtifact?.(res.value);
      setNoticeBanner(null);
    } else {
      setNoticeBanner(formatExportErrorRu(res.error));
    }
  };

  const handleExportPdf = async () => {
    if (!createExporter || !model) return;
    pdfAbortRef.current?.abort();
    const controller = new AbortController();
    pdfAbortRef.current = controller;
    setPdfProgress({ completed: 0, total: 1, stageLabel: WORKBENCH_COPY_RU.banners.pdfExporting });
    const res = await exportSnapshot(isCurrent => createExporter({
      isCurrent,
      signal: controller.signal,
      onProgress: p => {
        if (pdfAbortRef.current === controller && !controller.signal.aborted && isCurrent()) setPdfProgress(p);
      },
    }), { format: 'pdf', scope: { kind: 'model', modelId: model.id } }, ids);
    if (pdfAbortRef.current !== controller) return;
    setPdfProgress(null);
    pdfAbortRef.current = null;
    if (!res) return;
    if (res.ok) {
      onDownloadArtifact?.(res.value);
      setNoticeBanner(null);
    } else {
      setNoticeBanner(formatExportErrorRu(res.error));
    }
  };

  const handleAutoLayout = async () => {
    if (!placementPort || !textMeasurementPort) return;
    const res = await runAutoLayout(placementPort, textMeasurementPort, clock, ids);
    if (!res) return;
    if (res.ok) {
      hasUserMutatedRef.current = true;
      setNoticeBanner(null);
    } else {
      setNoticeBanner(res.error.code === 'unmeasured' ? 'Не удалось измерить подписи для автокомпоновки.'
        : 'Автокомпоновка не помещается с текущими закреплёнными блоками.');
    }
  };

  const handleShortcuts = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.isComposing || event.altKey ||
      bpwinDialog.kind !== 'none' ||
      searchDialogRef.current?.open || fileDialogRef.current?.open ||
      helpDialogRef.current?.open || importConflictDialogRef.current?.open ||
      window.document.querySelector('.workbench-command-menu:popover-open')) return;
    const modifier = event.ctrlKey || event.metaKey;
    if (modifier && event.code === 'KeyK') {
      event.preventDefault();
      searchDialogRef.current?.showModal();
      return;
    }
    if (modifier && event.code === 'KeyG') {
      event.preventDefault();
      setBpwinDialog({ kind: 'goToActivity' });
      return;
    }
    if (event.target instanceof HTMLElement &&
      (event.target.isContentEditable || event.target.closest('input,textarea,select'))) return;
    if (event.key === 'Escape') {
      setActiveTool('select');
      setMobilePanel(null);
      return;
    }
    if (modifier && event.code === 'KeyC' && selectedEntityId) {
      event.preventDefault();
      handleCopySelection();
      return;
    }
    if (event.key === 'F12' && placementPort && textMeasurementPort && !readOnlyMode) {
      event.preventDefault();
      void handleAutoLayout();
      return;
    }
    if (readOnlyMode) return;
    if (modifier && event.code === 'KeyV' && nodeClipboard && nodeClipboard.length > 0) {
      event.preventDefault();
      handlePasteClipboard();
    } else if (modifier && event.code === 'KeyS' && repository) {
      event.preventDefault();
      void handleSave();
    } else if (modifier && (event.code === 'KeyZ' || event.code === 'KeyY')) {
      event.preventDefault();
      hasUserMutatedRef.current = true;
      if (event.shiftKey || event.code === 'KeyY') redoRevision(clock, ids);
      else undoRevision(clock, ids);
    } else if (!modifier && event.key === 'Delete' && selectedEntityId) {
      event.preventDefault();
      handleDeleteSelected();
    }
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => handleShortcuts(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  const visibleDiagramFilter = model?.diagrams.some((diagram) => diagram.id === diagramFilter) ? diagramFilter : '';
  const filteredIssues = validation.issues.filter((item) =>
    (statusFilter === 'all' || item.severity === statusFilter) &&
    (!notationFilter || diagramById.get(item.diagramId)?.notation === notationFilter) &&
    (!visibleDiagramFilter || item.diagramId === visibleDiagramFilter),
  );
  const validationLabel = formatValidationStatusRu(
    validation.state,
    validation.errorCount,
    validation.warningCount,
  );

  const activeErrorBanner =
    noticeBanner ?? (lastEditError ? formatEditErrorRu(lastEditError) : null);
  const handleToggleExplorer = () =>
    compactLayout ? setMobilePanel(mobilePanel === 'explorer' ? null : 'explorer') : toggleExplorer();
  const handleToggleInspector = () =>
    compactLayout ? setMobilePanel(mobilePanel === 'inspector' ? null : 'inspector') : toggleInspector();
  const handleToggleFrame = () => {
    if (activeDiagram) dispatchWithMark({
      kind: 'updateDiagram', diagram: activeDiagram.id, showFrame: !frameVisible,
    });
  };
  const handleUndo = () => {
    hasUserMutatedRef.current = true;
    undoRevision(clock, ids);
  };
  const handleRedo = () => {
    hasUserMutatedRef.current = true;
    redoRevision(clock, ids);
  };
  const canCreateChild = menuNode?.kind === 'activity' || menuNode?.kind === 'process' || menuNode?.kind === 'uow';
  return (
    <div
      data-testid="workbench-root"
      className="workbench-root flex h-dvh w-full flex-col overflow-hidden bg-slate-50 text-slate-900"
    >
      <header
        data-testid="workbench-toolbar"
        className="flex h-[48px] shrink-0 items-center gap-1.5 border-b border-slate-200 bg-white px-2 sm:gap-3 sm:px-3"
      >
        <Link href="/" aria-label={toolbar.openHome} className="workbench-button hidden! font-bold tracking-tight sm:inline-flex!">
          <span className="grid size-5 place-items-center rounded bg-blue-700 text-xs text-white" aria-hidden="true">C</span>
          <span className="hidden lg:inline">{WORKBENCH_COPY_RU.appName}</span>
        </Link>
        <div className="hidden h-5 w-px bg-slate-200 sm:block" />
        <span data-testid="toolbar-project-title" title={document.meta.title}
          className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-800">
          {document.meta.title}
        </span>
        <button type="button" data-testid="model-search-button" aria-label={WORKBENCH_COPY_RU.search.title}
          aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K" title={WORKBENCH_COPY_RU.search.title}
          onClick={() => searchDialogRef.current?.showModal()}
          className="workbench-button sm:border-slate-200 sm:bg-slate-50 lg:w-56 lg:justify-start!">
          <Search size={16} aria-hidden="true" />
          <span className="hidden flex-1 whitespace-nowrap text-left md:inline">{WORKBENCH_COPY_RU.search.title}</span>
          <kbd aria-hidden="true" className="hidden rounded border border-slate-200 bg-white px-1.5 font-mono text-[10px] lg:inline">Ctrl K</kbd>
        </button>
        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
          <button type="button" data-testid="undo-button" className="workbench-button"
            aria-label={toolbar.undo} title={toolbar.undo} aria-keyshortcuts="Control+Z Meta+Z"
            disabled={!canUndo || readOnlyMode} onClick={handleUndo}>
            <Undo2 size={16} aria-hidden="true" />
          </button>
          <button type="button" data-testid="redo-button" className="workbench-button"
            aria-label={toolbar.redo} title={toolbar.redo} aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z"
            disabled={!canRedo || readOnlyMode} onClick={handleRedo}>
            <Redo2 size={16} aria-hidden="true" />
          </button>
        </div>
        {repository && (
          <button type="button" data-testid="save-project-button" className="workbench-button workbench-button-primary"
            aria-label={toolbar.saveLocal} title={toolbar.saveLocal} aria-keyshortcuts="Control+S Meta+S"
            disabled={readOnlyMode} onClick={() => void handleSave()}>
            <Save size={16} aria-hidden="true" />
            <span className="hidden sm:inline">{toolbar.saveLocal}</span>
          </button>
        )}
      </header>

      <nav aria-label={menus.label} className="bpwin-menubar shrink-0">
        <button type="button" className="workbench-button" data-testid="file-actions-button"
          aria-haspopup="dialog" onClick={handleOpenFiles}>
          <FolderOpen size={15} aria-hidden="true" className="hidden sm:block" />
          {toolbar.files}
        </button>
        <WorkbenchMenu label={menus.edit} testId="edit-menu">
          <MenuCommand shortcut="Ctrl+Z" disabled={!canUndo || readOnlyMode} onClick={handleUndo}>{toolbar.undo}</MenuCommand>
          <MenuCommand shortcut="Ctrl+Shift+Z" disabled={!canRedo || readOnlyMode} onClick={handleRedo}>{toolbar.redo}</MenuCommand>
          <hr className="my-1 border-slate-200" />
          <MenuCommand shortcut="Ctrl+C" disabled={!selectedEntityId} onClick={handleCopySelection}>{WORKBENCH_COPY_RU.bpwin.menus.copy}</MenuCommand>
          <MenuCommand shortcut="Ctrl+V" disabled={!nodeClipboard || readOnlyMode} onClick={handlePasteClipboard}>{WORKBENCH_COPY_RU.bpwin.menus.paste}</MenuCommand>
          <MenuCommand shortcut="Del" disabled={!selectedEntityId || readOnlyMode} onClick={handleDeleteSelected}>
            {WORKBENCH_COPY_RU.inspector.deleteSelected}
          </MenuCommand>
          <hr className="my-1 border-slate-200" />
          <MenuCommand shortcut="Ctrl+G" testId="menu-goto-activity" onClick={() => setBpwinDialog({ kind: 'goToActivity' })}>
            {WORKBENCH_COPY_RU.bpwin.menus.goToActivity}
          </MenuCommand>
          <MenuCommand shortcut="Ctrl+K" onClick={() => searchDialogRef.current?.showModal()}>{WORKBENCH_COPY_RU.search.title}</MenuCommand>
        </WorkbenchMenu>
        <WorkbenchMenu label={menus.view} testId="view-menu">
          {placementPort && textMeasurementPort && (
            <MenuCommand shortcut="F12" disabled={readOnlyMode || nodeTreeOpen} onClick={() => void handleAutoLayout()}>
              {WORKBENCH_COPY_RU.bpwin.menus.redraw}
            </MenuCommand>
          )}
          <MenuCommand onClick={() => setStdToolbarOpen((v) => !v)}>
            {stdToolbarOpen ? `✓ ${WORKBENCH_COPY_RU.bpwin.menus.standardToolbar}` : WORKBENCH_COPY_RU.bpwin.menus.standardToolbar}
          </MenuCommand>
          <MenuCommand onClick={() => setToolboxOpen((v) => !v)}>
            {toolboxOpen ? `✓ ${WORKBENCH_COPY_RU.bpwin.menus.toolbox}` : WORKBENCH_COPY_RU.bpwin.menus.toolbox}
          </MenuCommand>
          <MenuCommand onClick={handleToggleExplorer}>{toolbar.explorerToggle}</MenuCommand>
          <MenuCommand onClick={handleToggleInspector}>{toolbar.inspectorToggle}</MenuCommand>
          <MenuCommand onClick={() => setStatusBarVisible((v) => !v)}>
            {statusBarVisible ? `✓ ${WORKBENCH_COPY_RU.bpwin.menus.statusBar}` : WORKBENCH_COPY_RU.bpwin.menus.statusBar}
          </MenuCommand>
          <MenuCommand disabled={readOnlyMode} onClick={handleToggleFrame}>{toolbar.frameToggle}</MenuCommand>
          <hr className="my-1 border-slate-200" />
          <MenuCommand testId="menu-zoom-dialog" disabled={nodeTreeOpen} onClick={() => setBpwinDialog({ kind: 'zoom' })}>
            {WORKBENCH_COPY_RU.bpwin.menus.zoom}
          </MenuCommand>
          <MenuCommand disabled={nodeTreeOpen} onClick={() => handleTriggerZoom({ kind: 'fitBorder' })}>
            {WORKBENCH_COPY_RU.bpwin.menus.zoomToBorder}
          </MenuCommand>
          <MenuCommand onClick={toggleStatusDrawer}>{WORKBENCH_COPY_RU.statusBar.detailsShort}</MenuCommand>
        </WorkbenchMenu>
        <WorkbenchMenu label={menus.diagram} testId="diagram-menu">
          <MenuCommand testId="menu-diagram-properties" onClick={() => setBpwinDialog({ kind: 'diagramProperties' })}>
            {WORKBENCH_COPY_RU.bpwin.menus.diagramProperties}
          </MenuCommand>
          <MenuCommand testId="menu-diagram-manager" onClick={() => setBpwinDialog({ kind: 'diagramManager' })}>
            {WORKBENCH_COPY_RU.bpwin.menus.diagramManager}
          </MenuCommand>
          <MenuCommand testId="menu-node-tree" onClick={() => setNodeTreeOpen((v) => !v)}>
            {nodeTreeOpen ? `✓ ${WORKBENCH_COPY_RU.bpwin.menus.nodeTree}` : WORKBENCH_COPY_RU.bpwin.menus.nodeTree}
          </MenuCommand>
          <hr className="my-1 border-slate-200" />
          {canCreateChild && menuNode && !menuDecomposition && (
            <div role="group" aria-label={menus.createChild}>
              <p className="px-3 py-1 text-[11px] font-medium text-slate-500">{menus.createChild}</p>
              <MenuCommand testId="menu-decompose-wizard" disabled={readOnlyMode}
                onClick={() => setBpwinDialog({ kind: 'decomposeWizard', parentNode: menuNode })}>
                {WORKBENCH_COPY_RU.bpwin.menus.decomposeWizard}
              </MenuCommand>
              {menuNode.kind === 'activity' && (
                <MenuCommand testId="menu-decompose-idef0" disabled={readOnlyMode}
                  onClick={() => handleDecompose(menuNode, 'icom')}>IDEF0</MenuCommand>
              )}
              {(menuNode.kind === 'activity' || menuNode.kind === 'process') && (
                <MenuCommand testId="menu-decompose-dfd" disabled={readOnlyMode}
                  onClick={() => handleDecompose(menuNode, menuNode.kind === 'activity' ? 'toDfd' : 'balance')}>DFD</MenuCommand>
              )}
              {(menuNode.kind === 'activity' || menuNode.kind === 'uow') && (
                <MenuCommand testId="menu-decompose-idef3" disabled={readOnlyMode}
                  onClick={() => handleDecompose(menuNode, menuNode.kind === 'activity' ? 'toIdef3' : 'scenario')}>IDEF3</MenuCommand>
              )}
            </div>
          )}
          {!canCreateChild && (
            <p className="px-3 py-1 text-[11px] text-slate-500">{menus.chooseBlock}</p>
          )}
          {menuDecomposition && (
            <MenuCommand onClick={() => navigateTo(menuDecomposition.child)}>{toolbar.goToChild}</MenuCommand>
          )}
          <MenuCommand disabled={!parentDiagramOfActive} onClick={() => {
            if (parentDiagramOfActive) navigateTo(parentDiagramOfActive.id, activeParentDec?.parentNode);
          }}>{toolbar.goToParent}</MenuCommand>
          <MenuCommand disabled={siblingDiagrams.length < 2} onClick={handleGoSibling}>{toolbar.goToSibling}</MenuCommand>
          {placementPort && textMeasurementPort && (
            <MenuCommand disabled={readOnlyMode || nodeTreeOpen} onClick={() => void handleAutoLayout()}>{toolbar.autoLayout}</MenuCommand>
          )}
          <MenuCommand onClick={() => revalidateModel(ids)}>{toolbar.validate}</MenuCommand>
        </WorkbenchMenu>
        <WorkbenchMenu label={WORKBENCH_COPY_RU.bpwin.menus.dictionary} testId="dictionary-menu">
          <MenuCommand testId="menu-dict-flows" onClick={() => setBpwinDialog({ kind: 'dictionaryEditor', initialTab: 'flows' })}>
            {WORKBENCH_COPY_RU.bpwin.menus.dictFlows}
          </MenuCommand>
          <MenuCommand testId="menu-dict-stores" onClick={() => setBpwinDialog({ kind: 'dictionaryEditor', initialTab: 'stores' })}>
            {WORKBENCH_COPY_RU.bpwin.menus.dictStores}
          </MenuCommand>
          <MenuCommand testId="menu-dict-externals" onClick={() => setBpwinDialog({ kind: 'dictionaryEditor', initialTab: 'externals' })}>
            {WORKBENCH_COPY_RU.bpwin.menus.dictExternals}
          </MenuCommand>
          <MenuCommand testId="menu-dict-activities" onClick={() => setBpwinDialog({ kind: 'dictionaryEditor', initialTab: 'activities' })}>
            {WORKBENCH_COPY_RU.bpwin.menus.dictActivities}
          </MenuCommand>
          <MenuCommand testId="menu-dict-other" onClick={() => setBpwinDialog({ kind: 'dictionaryEditor', initialTab: 'other' })}>
            {WORKBENCH_COPY_RU.bpwin.menus.dictOther}
          </MenuCommand>
        </WorkbenchMenu>
        <WorkbenchMenu label={WORKBENCH_COPY_RU.bpwin.menus.model} testId="model-menu">
          <MenuCommand testId="menu-model-properties" onClick={() => setBpwinDialog({ kind: 'modelProperties', initialTab: 'general' })}>
            {WORKBENCH_COPY_RU.bpwin.menus.modelProperties}
          </MenuCommand>
          <MenuCommand testId="menu-model-display" onClick={() => setBpwinDialog({ kind: 'modelProperties', initialTab: 'display' })}>
            Параметры отображения…
          </MenuCommand>
          <MenuCommand testId="menu-consistency-report" onClick={() => setBpwinDialog({ kind: 'consistencyReport' })}>
            {WORKBENCH_COPY_RU.bpwin.menus.consistencyReport}
          </MenuCommand>
          <hr className="my-1 border-slate-200" />
          <p className="px-3 py-1 text-[11px] font-medium text-slate-500">{WORKBENCH_COPY_RU.bpwin.menus.defaultArrowType}</p>
          {(['precedence', 'relational', 'objectFlow'] as const).map((k) => (
            <MenuCommand key={k} onClick={() => setDefaultIdef3RelationKind(k)}>
              {defaultIdef3RelationKind === k ? `✓ ${k}` : k}
            </MenuCommand>
          ))}
        </WorkbenchMenu>
        <WorkbenchMenu label={WORKBENCH_COPY_RU.bpwin.menus.tools} testId="tools-menu">
          <MenuCommand onClick={() => setBpwinDialog({ kind: 'consistencyReport' })}>
            {WORKBENCH_COPY_RU.bpwin.menus.consistencyReport}
          </MenuCommand>
          {createExporter && (
            <MenuCommand onClick={() => void handleExportPdf()}>{toolbar.exportPdf}</MenuCommand>
          )}
          {placementPort && textMeasurementPort && (
            <MenuCommand disabled={readOnlyMode || nodeTreeOpen} onClick={() => void handleAutoLayout()}>{toolbar.autoLayout}</MenuCommand>
          )}
        </WorkbenchMenu>
        <WorkbenchMenu label={menus.help} testId="help-menu">
          <MenuCommand testId="quick-start-command" onClick={() => helpDialogRef.current?.showModal()}>{menus.quickStart}</MenuCommand>
          {sampleDocumentFactory && (
            <MenuCommand onClick={() => void handleLoadSample()}>{toolbar.loadSample}</MenuCommand>
          )}
        </WorkbenchMenu>
      </nav>

      {stdToolbarOpen && (
        <StandardToolbar
          readOnly={readOnlyMode}
          canUndo={canUndo}
          canRedo={canRedo}
          hasSelection={Boolean(selectedEntityId)}
          hasNodeClipboard={Boolean(nodeClipboard && nodeClipboard.length > 0)}
          explorerOpen={explorerOpen}
          toolboxOpen={toolboxOpen}
          inspectorOpen={inspectorOpen}
          frameVisible={frameVisible}
          nodeTreeOpen={nodeTreeOpen}
          zoomPercent={zoomPercent}
          hasAutoLayout={Boolean(placementPort && textMeasurementPort)}
          canSave={Boolean(repository)}
          onNewProject={() => void handleNewProject()}
          onOpenFiles={handleOpenFiles}
          onSave={() => void handleSave()}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onCopySelection={handleCopySelection}
          onPasteClipboard={handlePasteClipboard}
          onDeleteSelection={handleDeleteSelected}
          onOpenDiagramManager={() => setBpwinDialog({ kind: 'diagramManager' })}
          onToggleNodeTree={() => setNodeTreeOpen((v) => !v)}
          onOpenGoToActivity={() => setBpwinDialog({ kind: 'goToActivity' })}
          onZoomToBorder={() => handleTriggerZoom({ kind: 'fitBorder' })}
          onOpenZoomDialog={() => setBpwinDialog({ kind: 'zoom' })}
          onToggleExplorer={handleToggleExplorer}
          onToggleToolbox={() => setToolboxOpen((v) => !v)}
          onToggleInspector={handleToggleInspector}
          onToggleFrame={handleToggleFrame}
          onOpenConsistencyReport={() => setBpwinDialog({ kind: 'consistencyReport' })}
          onAutoLayout={() => void handleAutoLayout()}
          onExportSvg={() => void handleExportFile({ format: 'svg', scope: { kind: 'diagram', diagramId: activeDiagramId } })}
          onExportPdf={() => void handleExportPdf()}
          onOpenSearch={() => searchDialogRef.current?.showModal()}
        />
      )}

      <input ref={fileInputRef} type="file" accept=".json,.bpw.json,application/json" hidden
        onChange={(event) => void handleImportFile(event)} />
      <dialog ref={fileDialogRef} data-testid="file-actions-dialog" aria-labelledby="file-actions-title"
        className="workbench-dialog w-[min(26rem,calc(100%-2rem))]">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2">
          <h1 id="file-actions-title" className="text-sm font-semibold">{toolbar.files}</h1>
          <form method="dialog">
            <button type="submit" className="workbench-button" aria-label={toolbar.closePanel}><X size={16} aria-hidden="true" /></button>
          </form>
        </div>
        <div className="p-2">
          <button type="button" data-testid="new-project-button" className="workbench-file-action"
            onClick={() => { fileDialogRef.current?.close(); void handleNewProject(); }}>
            <FilePlus2 size={16} aria-hidden="true" />{toolbar.newProject}
          </button>
          <button type="button" data-testid="import-json-button" className="workbench-file-action"
            onClick={() => { fileDialogRef.current?.close(); fileInputRef.current?.click(); }}>
            <FileUp size={16} aria-hidden="true" />{toolbar.importJson}
          </button>
          {repository && (
            <button type="button" className="workbench-file-action" disabled={readOnlyMode}
              onClick={() => { fileDialogRef.current?.close(); void handleSave(); }}>
              <Save size={16} aria-hidden="true" />{toolbar.saveLocal}
            </button>
          )}
          {sampleDocumentFactory && (
            <button type="button" data-testid="load-sample-button" className="workbench-file-action"
              onClick={() => { fileDialogRef.current?.close(); void handleLoadSample(); }}>
              <Sparkles size={16} aria-hidden="true" />{toolbar.loadSample}
            </button>
          )}
          {(savedProjects.length > 0 || projectListFailed) && (
            <section aria-label={toolbar.savedProjects} className="mt-2 border-y border-slate-200 py-2">
              <h2 className="mx-3 mb-1 text-xs font-semibold text-slate-500">{toolbar.savedProjects}</h2>
              {projectListFailed && <p role="status" className="mx-3 text-xs text-amber-900">{toolbar.projectListFailed}</p>}
              <ul className="max-h-36 overflow-auto">
                {savedProjects.map((project) => (
                  <li key={project.id} className="flex items-center gap-1">
                    <button type="button" className="workbench-file-action min-w-0 flex-1 justify-between"
                      disabled={project.id === document.id} data-testid={`open-saved-${project.id}`}
                      onClick={() => { fileDialogRef.current?.close(); void handleOpenSavedProject(project.id); }}>
                      <span className="flex min-w-0 items-center gap-2">
                        <FileText size={16} aria-hidden="true" className="shrink-0" />
                        <span className="truncate" title={project.title}>{project.title}</span>
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-slate-500">
                        r{project.revision} · {formatShortUpdatedAt(project.updatedAt)}
                      </span>
                    </button>
                    {repository && (
                      <button
                        type="button"
                        data-testid={`delete-saved-${project.id}`}
                        title={toolbar.deleteProject}
                        aria-label={`${toolbar.deleteProject}: ${project.title}`}
                        disabled={project.id === document.id || readOnlyMode}
                        onClick={() => void handleDeleteSavedProject(project)}
                        className="workbench-button shrink-0 text-slate-500 hover:text-red-700"
                      >
                        <Trash2 size={14} aria-hidden="true" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
          <h2 className="mx-3 mt-2 border-t border-slate-200 pt-2 text-xs font-semibold text-slate-500">{toolbar.downloads}</h2>
          <button type="button" data-testid="export-json-button" className="workbench-file-action"
            onClick={() => { fileDialogRef.current?.close(); void handleExportFile({ format: 'json', scope: { kind: 'project' } }); }}>
            <Download size={16} aria-hidden="true" />{toolbar.exportJson}
          </button>
          <button type="button" data-testid="export-svg-button" className="workbench-file-action"
            onClick={() => { fileDialogRef.current?.close(); if (activeDiagram) void handleExportFile({ format: 'svg', scope: { kind: 'diagram', diagramId: activeDiagram.id } }); }}>
            <FileCode2 size={16} aria-hidden="true" />{toolbar.exportSvg}
          </button>
          {createExporter && (
            <>
              <button type="button" data-testid="export-png-button" className="workbench-file-action"
                onClick={() => { fileDialogRef.current?.close(); if (activeDiagram) void handleExportFile({ format: 'png', scope: { kind: 'diagram', diagramId: activeDiagram.id } }); }}>
                <ImageIcon size={16} aria-hidden="true" />{toolbar.exportPng}
              </button>
              <button type="button" data-testid="export-pdf-button" className="workbench-file-action" disabled={pdfProgress !== null}
                onClick={() => { fileDialogRef.current?.close(); void handleExportPdf(); }}>
                <FileText size={16} aria-hidden="true" />{toolbar.exportPdf}
              </button>
            </>
          )}
        </div>
      </dialog>
      <dialog ref={importConflictDialogRef} data-testid="import-conflict-dialog" aria-labelledby="import-conflict-title"
        className="workbench-dialog w-[min(28rem,calc(100%-2rem))]">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5">
          <h1 id="import-conflict-title" className="text-sm font-semibold">{toolbar.importConflictTitle}</h1>
          <button type="button" className="workbench-button" aria-label={toolbar.closePanel}
            onClick={() => { importConflictDialogRef.current?.close(); setImportConflict(null); }}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        {importConflict && (
          <div className="space-y-3 p-4 text-xs text-slate-700">
            <p>{toolbar.importConflictBody}</p>
            <div className="space-y-1.5 rounded border border-slate-200 bg-slate-50 p-2.5">
              <div>
                <span className="font-semibold">{toolbar.importConflictExisting}:</span>{' '}
                {importConflict.existingSummary.title} (рев. {importConflict.existingSummary.revision})
              </div>
              <div>
                <span className="font-semibold">{toolbar.importConflictImported}:</span>{' '}
                {importConflict.importedDoc.meta.title} (рев. {importConflict.importedDoc.revision})
              </div>
            </div>
            <div className="flex flex-col gap-1.5 pt-1">
              <button
                type="button"
                data-testid="import-conflict-copy"
                onClick={() => void handleImportConflictCopy()}
                className="workbench-button workbench-button-primary w-full justify-center"
              >
                {toolbar.importConflictCopy}
              </button>
              <button
                type="button"
                data-testid="import-conflict-overwrite"
                onClick={() => void handleImportConflictOverwrite()}
                className="workbench-button w-full justify-center border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
              >
                {toolbar.importConflictOverwrite}
              </button>
              <button
                type="button"
                data-testid="import-conflict-cancel"
                onClick={() => { importConflictDialogRef.current?.close(); setImportConflict(null); }}
                className="workbench-button w-full justify-center border-slate-200"
              >
                {toolbar.importConflictCancel}
              </button>
            </div>
          </div>
        )}
      </dialog>
      <ModelSearch dialogRef={searchDialogRef} model={model} codes={displayCodes} onChoose={navigateTo} />
      <dialog ref={helpDialogRef} data-testid="quick-start-dialog" aria-labelledby="quick-start-title"
        className="workbench-dialog w-[min(34rem,calc(100%-2rem))]">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2">
          <h1 id="quick-start-title" className="text-sm font-semibold">{menus.quickStart}</h1>
          <form method="dialog">
            <button type="submit" className="workbench-button" aria-label={toolbar.closePanel}><X size={16} aria-hidden="true" /></button>
          </form>
        </div>
        <ol className="list-decimal space-y-3 py-4 pr-5 pl-9 text-sm text-slate-700">
          {menus.quickStartSteps.map((step) => <li key={step}>{step}</li>)}
        </ol>
      </dialog>

      <div className="flex h-10 shrink-0 items-center gap-1 border-b border-slate-200 bg-slate-50 px-2 sm:gap-2">
        <button type="button" data-testid="toggle-explorer-button" className="workbench-button"
          aria-label={toolbar.explorerToggle} title={toolbar.explorerToggle} aria-expanded={compactLayout ? mobilePanel === 'explorer' : explorerOpen}
          onClick={handleToggleExplorer}>
          <PanelLeft size={16} aria-hidden="true" />
        </button>
        <nav aria-label={toolbar.diagramPath} className="min-w-0 flex-1 overflow-x-auto" data-testid="diagram-path">
          <ol className="flex min-w-max items-center gap-1 text-xs">
            {diagramPath.map((diagram, index) => {
              const code = displayCodes?.diagramCodes.get(diagram.id) ?? diagram.notation;
              const active = diagram.id === activeDiagramId;
              return (
                <li key={diagram.id} className="flex items-center gap-1">
                  {index > 0 && <ChevronRight size={12} className="text-slate-400" aria-hidden="true" />}
                  {active ? (
                    <span aria-current="page" className="flex items-center gap-1.5 rounded-md bg-blue-100 px-2 py-1 text-blue-900">
                      <span className="font-mono font-semibold">{code}</span>
                      <span className="hidden max-w-[26ch] truncate font-medium md:inline" title={diagram.title}>{diagram.title}</span>
                    </span>
                  ) : (
                    <button type="button" data-testid={`diagram-path-${diagram.id}`} aria-label={`${code} ${diagram.title}`}
                      title={diagram.title} onClick={() => navigateTo(diagram.id)}
                      className="rounded px-1.5 py-1 font-mono text-slate-700 hover:bg-slate-200 focus-visible:outline-2 focus-visible:outline-blue-600">
                      {code}
                    </button>
                  )}
                </li>
              );
            })}
          </ol>
        </nav>
        <button type="button" data-testid="goto-parent-button" className="workbench-button hidden! sm:inline-flex!"
          aria-label={toolbar.goToParent} title={toolbar.goToParent} disabled={!parentDiagramOfActive}
          onClick={() => parentDiagramOfActive && navigateTo(parentDiagramOfActive.id, activeParentDec?.parentNode)}>
          <ArrowUp size={16} aria-hidden="true" />
        </button>
        <button type="button" data-testid="goto-child-button" className="workbench-button hidden! sm:inline-flex!"
          aria-label={toolbar.goToChild} title={toolbar.goToChild} disabled={!selectedChildDec}
          onClick={() => selectedChildDec && navigateTo(selectedChildDec.child)}>
          <ArrowDown size={16} aria-hidden="true" />
        </button>
        <button type="button" data-testid="toggle-frame-button" className="workbench-button"
          aria-label={toolbar.frameToggle} title={toolbar.frameToggle} aria-pressed={frameVisible} disabled={readOnlyMode}
          onClick={handleToggleFrame}>
          <Frame size={16} aria-hidden="true" />
          <span className="hidden lg:inline">KIT</span>
        </button>
        <button type="button" data-testid="validate-model-button" className="workbench-button"
          aria-label={toolbar.validate} title={toolbar.validate} onClick={() => revalidateModel(ids)}>
          <ShieldCheck size={16} aria-hidden="true" />
        </button>
        <button type="button" data-testid="toggle-inspector-button" className="workbench-button"
          aria-label={toolbar.inspectorToggle} title={toolbar.inspectorToggle}
          aria-expanded={compactLayout ? mobilePanel === 'inspector' : inspectorOpen}
          onClick={handleToggleInspector}>
          <PanelRight size={16} aria-hidden="true" />
        </button>
      </div>
      {contextBlock?.kind === 'activity' && !contextDecomposition && !readOnlyMode && (
        <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-blue-100 bg-blue-50/65 px-3 py-1.5">
          <span className="text-xs font-medium text-slate-700">{menus.startHint}</span>
          <WorkbenchMenu label={toolbar.decompose} testId="start-decompose-menu" emphasized>
            <MenuCommand testId="start-decompose-idef0" onClick={() => handleDecompose(contextBlock, 'icom')}>IDEF0</MenuCommand>
            <MenuCommand onClick={() => handleDecompose(contextBlock, 'toDfd')}>DFD</MenuCommand>
            <MenuCommand onClick={() => handleDecompose(contextBlock, 'toIdef3')}>IDEF3</MenuCommand>
          </WorkbenchMenu>
          {sampleDocumentFactory && (
            <button type="button" data-testid="start-open-sample" className="workbench-button text-blue-700"
              onClick={() => void handleLoadSample()}>{toolbar.loadSample}</button>
          )}
        </div>
      )}

      {/* Alerts / Read-Only / Recovery / PDF Progress Banners */}
      {readOnlyMode && (
        <div
          role="alert"
          data-testid="read-only-banner"
          className="flex shrink-0 items-center justify-between border-b border-amber-300 bg-amber-50 px-4 py-1.5 text-xs text-amber-900"
        >
          <span>{WORKBENCH_COPY_RU.banners.readOnlyOtherTab}</span>
          <button
            type="button"
            data-testid="take-over-writing-button"
            onClick={() => {
              tabLockRef.current?.takeOver();
            }}
            className="rounded border border-amber-400 bg-white px-2 py-0.5 font-medium text-amber-900"
          >
            {WORKBENCH_COPY_RU.banners.takeOverLock}
          </button>
        </div>
      )}

      {recoveryNotice && (
        <div
          role="status"
          data-testid="recovery-banner"
          className="flex shrink-0 items-center justify-between border-b border-blue-200 bg-blue-50 px-4 py-1.5 text-xs text-blue-900"
        >
          <span>{recoveryNotice}</span>
          <button
            type="button"
            onClick={() => setRecoveryNotice(null)}
            className="text-xs font-medium underline"
          >
            Закрыть
          </button>
        </div>
      )}

      {pdfProgress && (
        <div
          role="status"
          data-testid="pdf-export-progress"
          className="flex shrink-0 items-center justify-between border-b border-blue-200 bg-blue-50 px-4 py-1.5 text-xs text-blue-900"
        >
          <span className="flex items-center gap-2">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>
              {pdfProgress.stageLabel} ({pdfProgress.completed}/{pdfProgress.total})
            </span>
          </span>
          <button
            type="button"
            data-testid="cancel-pdf-export-button"
            onClick={() => pdfAbortRef.current?.abort()}
            className="rounded border border-blue-300 bg-white px-2 py-0.5 font-medium text-blue-900"
          >
            {WORKBENCH_COPY_RU.banners.cancelExport}
          </button>
        </div>
      )}

      {activeErrorBanner && (
        <div
          role="alert"
          data-testid="workbench-notice-banner"
          className="flex shrink-0 items-center justify-between border-b border-amber-200 bg-amber-50 px-4 py-1.5 text-xs text-amber-900"
        >
          <span>{activeErrorBanner}</span>
          <button
            type="button"
            onClick={() => setNoticeBanner(null)}
            className="text-xs font-medium underline"
          >
            Скрыть
          </button>
        </div>
      )}

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {compactLayout && mobilePanel && (
          <button type="button" aria-label={toolbar.closePanel} onClick={() => setMobilePanel(null)}
            className="absolute inset-0 z-30 bg-slate-950/25 lg:hidden" />
        )}
        {((!compactLayout && explorerOpen) || mobilePanel === 'explorer') && (
          <div className="absolute inset-y-0 left-0 z-40 flex max-w-[85%] shadow-lg lg:static lg:z-auto lg:shadow-none">
          <ExplorerPanel
            model={model}
            activeDiagram={activeDiagram}
            selectedEntityId={selectedEntityId}
            activeTab={explorerTab}
            diagnostics={validation.issues}
            onChangeTab={setExplorerTab}
            onSelectDiagram={navigateTo}
            onSelectNodeInDiagram={navigateTo}
            onSelectConcept={(cId) => {
              setSelectedEntity(cId);
              if (compactLayout) setMobilePanel('inspector');
            }}
            onInsertExistingActor={handleInsertExistingActor}
            onOpenNodeTree={() => setNodeTreeOpen(true)}
            onOpenDictionaryEditor={() => setBpwinDialog({ kind: 'dictionaryEditor', initialTab: 'flows' })}
            onOpenDecomposeWizard={(n) => setBpwinDialog({ kind: 'decomposeWizard', parentNode: n })}
            onCollapse={compactLayout ? () => setMobilePanel(null) : toggleExplorer}
          />
          </div>
        )}

        {activeDiagram && toolboxOpen && (
          <ToolboxPalette
            notation={activeDiagram.notation}
            activeTool={activeTool}
            selectedJunctionOp={selectedJunctionOp}
            defaultIdef3RelationKind={defaultIdef3RelationKind}
            hasAutoLayout={Boolean(placementPort && textMeasurementPort)}
            readOnly={readOnlyMode}
            canGoParent={Boolean(parentDiagramOfActive)}
            canGoOrDecomposeChild={Boolean(
              selectedChildDec ||
                (!readOnlyMode &&
                  (selectedNode ?? contextBlock) &&
                  ((selectedNode ?? contextBlock)!.kind === 'activity' ||
                    (selectedNode ?? contextBlock)!.kind === 'process' ||
                    (selectedNode ?? contextBlock)!.kind === 'uow')),
            )}
            canGoSibling={siblingDiagrams.length >= 2}
            onSelectTool={setActiveTool}
            onCreateBoundary={handleCreateBoundary}
            onChangeJunctionOp={setSelectedJunctionOp}
            onOpenJunctionPicker={() => setBpwinDialog({ kind: 'junctionPicker' })}
            onChangeDefaultIdef3RelationKind={setDefaultIdef3RelationKind}
            onAutoLayout={() => void handleAutoLayout()}
            onGoParent={() => {
              if (parentDiagramOfActive) navigateTo(parentDiagramOfActive.id, activeParentDec?.parentNode);
            }}
            onGoOrDecomposeChild={handleToolboxChild}
            onGoSibling={handleGoSibling}
            onOpenDictionary={() => setBpwinDialog({ kind: 'dictionaryEditor', initialTab: 'flows' })}
          />
        )}

        <main
          data-testid="workbench-canvas"
          aria-label={WORKBENCH_COPY_RU.canvas.regionLabel}
          className="relative min-w-0 flex-1 overflow-hidden"
        >
          {nodeTreeOpen ? (
            <NodeTreeView
              model={model}
              activeDiagramId={activeDiagramId}
              onSelectDiagram={navigateTo}
              onClose={() => setNodeTreeOpen(false)}
            />
          ) : (
            activeDiagram && (
              <DiagramCanvas
                key={openId}
                document={document}
                activeDiagram={activeDiagram}
                routes={routesByDiagram[activeDiagram.id]}
                diagnostics={validation.issues}
                selectedEntityId={selectedEntityId}
                selectedEntityIds={selectedEntityIds}
                activeTool={activeTool}
                readOnly={readOnlyMode}
                focusRequest={focusRequest}
                displayOptions={displayOptions}
                zoomRequest={zoomRequest}
                onZoomChange={setZoomPercent}
                onOpenObjectProperties={(id) => setBpwinDialog({ kind: 'objectProperties', entityId: id })}
                onOpenDecomposeWizard={(n) => setBpwinDialog({ kind: 'decomposeWizard', parentNode: n })}
                onOpenTunnelDialog={(target) => setBpwinDialog({ kind: 'tunnelEditor', target })}
                onCopySelection={handleCopySelection}
                onSelectEntity={setSelectedEntity}
              onSelectEntities={setSelectedEntities}
              onCommitNodeMove={(nodeId, nextBounds) => {
                dispatchWithMark({
                  kind: 'moveNodes',
                  diagram: activeDiagram.id,
                  bounds: { [nodeId]: nextBounds },
                });
              }}
              onCommitNodesMove={(boundsMap) => {
                dispatchWithMark({
                  kind: 'moveNodes',
                  diagram: activeDiagram.id,
                  bounds: boundsMap,
                });
              }}
              onCommitAnchorMove={(anchorId: BoundaryId | VertexId, point: Point) => {
                dispatchWithMark({
                  kind: 'moveAnchors',
                  diagram: activeDiagram.id,
                  anchors: { [anchorId]: point },
                });
              }}
              onOverlapRevert={() => setNoticeBanner(WORKBENCH_COPY_RU.canvas.overlapRevertedNotice)}
              onOpenDiagram={navigateTo}
              onPlaceToolAt={handleCreateNodeWithTool}
              onPermissiveConnect={handlePermissiveConnect}
              onReconnectEnd={(endId, nextAt, order) => {
                dispatchWithMark({
                  kind: 'reconnect',
                  diagram: activeDiagram.id,
                  end: endId,
                  at: nextAt,
                  order,
                });
              }}
              onCommitEdgeWaypoints={(relationId, waypoints) => {
                dispatchWithMark({
                  kind: 'updateRelation',
                  diagram: activeDiagram.id,
                  relation: relationId,
                  waypoints: [...waypoints],
                });
              }}
              onCommitEdgeLabelAt={(relationId, labelAt) => {
                dispatchWithMark({
                  kind: 'updateRelation',
                  diagram: activeDiagram.id,
                  relation: relationId,
                  labelAt,
                });
              }}
              onInlineRename={handleInlineRename}
              onTogglePinNode={(nodeId, pinned) => {
                dispatchWithMark({
                  kind: 'updateDiagram',
                  diagram: activeDiagram.id,
                  pinNodes: { [nodeId]: pinned },
                });
              }}
              onDeleteSelectionIds={handleDeleteSelectionIds}
              onDecomposeNode={handleDecompose}
              onCreateBoundaryAt={handleCreateBoundaryAt}
              onAutoLayout={
                placementPort && textMeasurementPort
                  ? () => void handleAutoLayout()
                  : undefined
              }
              onSetTunnelEnd={(endId, tunnelBelow) => {
                dispatchWithMark({
                  kind: 'setTunnel',
                  diagram: activeDiagram.id,
                  target: { end: endId, tunnelBelow },
                });
              }}
              onSetTunnelBoundary={(boundaryId, tunnelAbove) => {
                dispatchWithMark({
                  kind: 'setTunnel',
                  diagram: activeDiagram.id,
                  target: { boundary: boundaryId, tunnelAbove },
                });
              }}
            />
          ))}
          {!nodeTreeOpen && activeDiagram?.nodes.length === 0 && activeTool === 'select' && !readOnlyMode && (
            <div className="absolute inset-x-2 top-2 z-10 flex justify-center">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-blue-200 bg-white px-2.5 py-1 text-xs text-slate-700 shadow-sm">
                <span>{menus.emptyDiagram}</span>
                <button type="button" data-testid="empty-diagram-add-button" className="workbench-button text-blue-700"
                  onClick={() => setActiveTool(activeDiagram.notation === 'IDEF0'
                    ? 'addActivity' : activeDiagram.notation === 'DFD' ? 'addProcess' : 'addUow')}>
                  {activeDiagram.notation === 'IDEF0'
                    ? toolbar.addNode : activeDiagram.notation === 'DFD' ? toolbar.addProcess : toolbar.addUow}
                </button>
              </div>
            </div>
          )}
          {!nodeTreeOpen && activeTool !== 'select' && !readOnlyMode && (
            <div className="absolute inset-x-2 top-2 z-10 flex justify-center">
              <div role="status" className="flex max-w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-blue-200 bg-white px-2.5 py-1 text-xs text-slate-700 shadow-sm">
                <span>
                  {activeTool === 'connect'
                    ? toolbar.connect
                    : activeTool === 'tunnel'
                      ? 'Щёлкните по границе или стрелке на диаграмме для настройки туннеля'
                      : toolbar.place}
                </span>
                {activeTool !== 'connect' && activeTool !== 'tunnel' && (
                  <button type="button" data-testid="place-automatically-button" className="workbench-button text-blue-700"
                    onClick={() => handleCreateNodeWithTool()}>
                    {toolbar.placeAutomatically}
                  </button>
                )}
                <button type="button" className="workbench-button" title={toolbar.cancelTool}
                  aria-label={toolbar.cancelTool} onClick={() => setActiveTool('select')}>
                  <X size={14} aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </main>

        {((!compactLayout && inspectorOpen) || mobilePanel === 'inspector') && (
          <div className="absolute inset-y-0 right-0 z-40 flex max-w-[85%] shadow-lg lg:static lg:z-auto lg:shadow-none">
          <InspectorPanel
            document={document}
            model={model}
            activeDiagram={activeDiagram}
            selectedEntityId={selectedEntityId}
            readOnly={readOnlyMode}
            clock={clock}
            ids={ids}
            titleDraft={titleDraft}
            onTitleDraftChange={setTitleDraft}
            onCommitProjectTitle={handleTitleCommit}
            onDispatch={dispatchWithMark}
            onDecompose={(policy) => { if (selectedNode) handleDecompose(selectedNode, policy); }}
            onReplaceDecomposition={handleReplaceDecomposition}
            onDeleteDecomposition={handleDeleteDecomposition}
            onOpenDiagram={navigateTo}
            onDeleteSelected={handleDeleteSelected}
            onCollapse={compactLayout ? () => setMobilePanel(null) : toggleInspector}
          />
          </div>
        )}
      </div>

      {/* Persistent Status Bar & Expandable Diagnostics Drawer */}
      {statusBarVisible && (
      <footer
        data-testid="workbench-status-bar"
        aria-label={WORKBENCH_COPY_RU.statusBar.regionLabel}
        className="shrink-0 border-t border-[#E2E8F0] bg-[#FFFFFF]"
      >
        {statusDrawerOpen && (
          <div
            data-testid="status-bar-drawer"
            className="max-h-52 overflow-y-auto border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3"
          >
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-800">
                  {WORKBENCH_COPY_RU.statusBar.drawerTitle}
                </span>
                <span className="text-[11px] text-slate-500">
                  {WORKBENCH_COPY_RU.statusBar.scopeNote}
                </span>
              </div>
              <div className="flex items-center gap-1">
                {(['all', 'error', 'warning'] as const).map((filterKey) => (
                  <button
                    key={filterKey}
                    type="button"
                    data-testid={`status-filter-${filterKey}`}
                    onClick={() => setStatusFilter(filterKey)}
                    aria-pressed={statusFilter === filterKey}
                    className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                      statusFilter === filterKey
                        ? 'bg-[#2563EB] text-white'
                        : 'border border-[#E2E8F0] bg-[#FFFFFF] text-slate-700'
                    }`}
                  >
                    {filterKey === 'all'
                      ? WORKBENCH_COPY_RU.statusBar.filterAll
                      : filterKey === 'error'
                        ? WORKBENCH_COPY_RU.statusBar.filterErrors
                        : WORKBENCH_COPY_RU.statusBar.filterWarnings}
                  </button>
                ))}
              </div>
              <div className="flex min-w-0 flex-wrap gap-2">
                <select data-testid="status-filter-notation" aria-label={WORKBENCH_COPY_RU.statusBar.filterNotation}
                  className="max-w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                  value={notationFilter} onChange={(event) => {
                    setNotationFilter(event.target.value);
                    setDiagramFilter('');
                  }}>
                  <option value="">{WORKBENCH_COPY_RU.statusBar.allNotations}</option>
                  {(['IDEF0', 'DFD', 'IDEF3'] as const).map((notation) => <option key={notation}>{notation}</option>)}
                </select>
                <select data-testid="status-filter-diagram" aria-label={WORKBENCH_COPY_RU.statusBar.filterDiagram}
                  className="max-w-[min(22rem,100%)] rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                  value={visibleDiagramFilter} onChange={(event) => setDiagramFilter(event.target.value)}>
                  <option value="">{WORKBENCH_COPY_RU.statusBar.allDiagrams}</option>
                  {model?.diagrams.filter((diagram) => !notationFilter || diagram.notation === notationFilter).map((diagram) => (
                    <option key={diagram.id} value={diagram.id}>{displayCodes?.diagramCodes.get(diagram.id)} · {diagram.title}</option>
                  ))}
                </select>
              </div>
            </div>

            {filteredIssues.length === 0 ? (
              <p role="status" className="text-xs text-slate-600">{validation.issues.length
                ? WORKBENCH_COPY_RU.statusBar.noMatchingIssues : WORKBENCH_COPY_RU.statusBar.emptyDiagnostics}</p>
            ) : (
              <ul className="space-y-1 text-xs">
                {filteredIssues.map((entry: Diagnostic, index: number) => {
                  const diagCode = displayCodes?.diagramCodes.get(entry.diagramId) ?? entry.diagramId;
                  return (
                    <li key={`${entry.ruleId}-${entry.subject}-${index}`}>
                      <button
                        type="button"
                        data-testid={`diagnostic-item-${entry.ruleId}`}
                        onClick={() => {
                          openDiagnosticSubject(entry);
                          setFocusRequest({ diagramId: entry.diagramId, subject: entry.subject });
                          setMobilePanel(null);
                        }}
                        className="flex w-full items-center justify-between gap-3 rounded border border-[#E2E8F0] bg-[#FFFFFF] px-2.5 py-1.5 text-left hover:border-[#2563EB] hover:bg-blue-50/40"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          {entry.severity === 'error' ? (
                            <AlertCircle className="h-3.5 w-3.5 shrink-0 text-red-600" aria-hidden="true" />
                          ) : (
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
                          )}
                          <span className="font-mono text-[11px] font-semibold text-slate-600">
                            {entry.ruleId}
                          </span>
                          <span className="truncate text-slate-800">{formatDiagnosticMessageRu(entry)}</span>
                        </span>
                        <span className="shrink-0 rounded border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                          {diagCode}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        <div className="flex h-8 items-center justify-between gap-3 px-3 text-xs">
          <div className="flex min-w-0 items-center gap-2">
            {renderValidationIcon(validation.state)}
            <span data-testid="status-bar-label" className="shrink-0 font-medium text-slate-800" role="status">
              {validationLabel}
            </span>
            <span className="hidden text-slate-400 sm:inline">·</span>
            <span className="hidden font-mono text-[11px] text-slate-500 sm:inline">
              {WORKBENCH_COPY_RU.statusBar.revisionPrefix}: {validation.currentRevision}
            </span>
            {repository && (
              <>
                <span className="text-slate-400">·</span>
                <span data-testid="save-status-label" role="status" title={formatSaveStatusRu(saveStatus, saveError)}
                  className={`truncate text-[11px] ${saveError ? 'text-amber-900' : 'text-slate-500'}`}>
                  {formatSaveStatusRu(saveStatus, saveError)}
                </span>
              </>
            )}
          </div>

          <button
            type="button"
            data-testid="status-bar-toggle"
            aria-expanded={statusDrawerOpen}
            onClick={toggleStatusDrawer}
            className="inline-flex shrink-0 items-center gap-1 rounded px-2 py-0.5 text-xs font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-[#2563EB]"
          >
            <span className="hidden sm:inline">
              {statusDrawerOpen
                ? WORKBENCH_COPY_RU.statusBar.hideDetails
                : WORKBENCH_COPY_RU.statusBar.toggleDetails}
            </span>
            <span className="sm:hidden">{WORKBENCH_COPY_RU.statusBar.detailsShort}</span>
            {statusDrawerOpen ? (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </footer>
      )}

      {/* BPwin 4.1 Modal Dialogs */}
      <DecomposeWizardDialog
        open={bpwinDialog.kind === 'decomposeWizard'}
        parentNode={bpwinDialog.kind === 'decomposeWizard' ? bpwinDialog.parentNode : null}
        model={model}
        parentDiagramNotation={
          bpwinDialog.kind === 'decomposeWizard'
            ? model?.diagrams.find((d) =>
                d.nodes.some((n) => n.id === bpwinDialog.parentNode.id),
              )?.notation
            : activeDiagram?.notation
        }
        ids={ids}
        readOnly={readOnlyMode}
        onSubmit={(action, childId) => {
          if (dispatchWithMark(action)) navigateTo(childId);
        }}
        onClose={() => setBpwinDialog({ kind: 'none' })}
      />
      <GoToActivityDialog
        open={bpwinDialog.kind === 'goToActivity'}
        model={model}
        onSelectNode={(dId, nId) => navigateTo(dId, nId)}
        onClose={() => setBpwinDialog({ kind: 'none' })}
      />
      <DiagramManagerDialog
        open={bpwinDialog.kind === 'diagramManager'}
        model={model}
        activeDiagramId={activeDiagramId}
        readOnly={readOnlyMode}
        onGoToDiagram={(dId) => navigateTo(dId)}
        onDeleteDiagram={(d) => {
          const dec = model?.decompositions.find((item) => item.child === d.id);
          if (dec) handleDeleteDecomposition(dec);
        }}
        onClose={() => setBpwinDialog({ kind: 'none' })}
      />
      <ZoomDialog
        open={bpwinDialog.kind === 'zoom'}
        currentPercent={zoomPercent}
        onApplyZoom={handleTriggerZoom}
        onClose={() => setBpwinDialog({ kind: 'none' })}
      />
      <SelectJunctionTypeDialog
        open={bpwinDialog.kind === 'junctionPicker'}
        currentOp={selectedJunctionOp}
        onSelectOp={(op) => setSelectedJunctionOp(op)}
        onClose={() => setBpwinDialog({ kind: 'none' })}
      />
      <BorderArrowTunnelDialog
        open={bpwinDialog.kind === 'tunnelEditor'}
        target={bpwinDialog.kind === 'tunnelEditor' ? bpwinDialog.target : null}
        diagram={activeDiagram}
        onSetTunnelBoundary={(boundaryId, tunnelAbove) => {
          if (!activeDiagram) return;
          dispatchWithMark({
            kind: 'setTunnel',
            diagram: activeDiagram.id,
            target: { boundary: boundaryId, tunnelAbove },
          });
        }}
        onSetTunnelEnd={(endId, tunnelBelow) => {
          if (!activeDiagram) return;
          dispatchWithMark({
            kind: 'setTunnel',
            diagram: activeDiagram.id,
            target: { end: endId, tunnelBelow },
          });
        }}
        onClose={() => setBpwinDialog({ kind: 'none' })}
      />
      <ConsistencyReportDialog
        open={bpwinDialog.kind === 'consistencyReport'}
        model={model}
        issues={validation.issues}
        onSelectDiagnostic={openDiagnosticSubject}
        onRevalidate={() => revalidateModel(ids)}
        onClose={() => setBpwinDialog({ kind: 'none' })}
      />
      <ModelPropertiesDialog
        open={bpwinDialog.kind === 'modelProperties'}
        initialTab={
          bpwinDialog.kind === 'modelProperties' ? (bpwinDialog.initialTab ?? 'general') : 'general'
        }
        document={document}
        activeDiagram={activeDiagram}
        displayOptions={displayOptions}
        readOnly={readOnlyMode}
        onChangeDisplayOptions={setDisplayOptions}
        onDispatch={dispatchWithMark}
        onRenameProject={(next) => {
          hasUserMutatedRef.current = true;
          renameProject(next, clock, ids);
        }}
        onClose={() => setBpwinDialog({ kind: 'none' })}
      />
      <DiagramPropertiesDialog
        open={bpwinDialog.kind === 'diagramProperties'}
        activeDiagram={activeDiagram}
        document={document}
        readOnly={readOnlyMode}
        onDispatch={dispatchWithMark}
        onClose={() => setBpwinDialog({ kind: 'none' })}
      />
      <DictionaryEditorDialog
        open={bpwinDialog.kind === 'dictionaryEditor'}
        initialTab={
          bpwinDialog.kind === 'dictionaryEditor' ? (bpwinDialog.initialTab ?? 'flows') : 'flows'
        }
        model={model}
        ids={ids}
        readOnly={readOnlyMode}
        onDispatch={dispatchWithMark}
        onClose={() => setBpwinDialog({ kind: 'none' })}
      />
      <ObjectPropertiesDialog
        open={bpwinDialog.kind === 'objectProperties'}
        entityId={bpwinDialog.kind === 'objectProperties' ? bpwinDialog.entityId : null}
        activeDiagram={activeDiagram}
        model={model}
        readOnly={readOnlyMode}
        onDispatch={dispatchWithMark}
        onClose={() => setBpwinDialog({ kind: 'none' })}
      />
    </div>
  );
}
