import { encodeUtf8, decodeUtf8 } from '@/core/generators/utf8';
import {
  apply,
  createFreshProjectDocument,
  renameProjectDocument,
} from '@/core/engine/dispatch';
import { DEFAULT_LAYOUT_SETTINGS, routeDiagramOrthogonal } from '@/core/layout/bounds';
import { computeDefaultAnchorsForDiagram } from '@/core/layout/placement';
import { buildDrawingScene, sceneToPortableSvg } from '@/core/generators/scene';
import type {
  CheckModelError,
  ClockPort,
  WorkbenchExportPort,
  IdGeneratorPort,
  WorkbenchPlacementPort,
  RepositoryPort,
  TextMeasurementPort,
  WholeModelCheckValue,
} from '@/core/ports';
import {
  bindingIdSchema,
  boundaryIdSchema,
  err,
  jobIdSchema,
  modelIdSchema,
  ok,
  openIdSchema,
  type Action,
  type Change,
  type DiagramId,
  type Edit,
  type EditError,
  type ExportError,
  type ExportRequest,
  type FileArtifact,
  type Job,
  type JobReply,
  type NodeId,
  type OpenFileError,
  type ProjectDocument,
  type ProjectId,
  type ProjectionIds,
  type RepositoryError,
  type Result,
  type RoutePaths,
  type SavedProjectReceipt,
  type UInt,
} from '@/core/schema';
import { checkWholeModel } from '@/core/validators/check-model';
import { decodeProjectDocument } from '@/core/validators/structure';

export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

export interface CreateProjectInput {
  readonly title: string;
  readonly contextActivityName: string;
  readonly author: string;
  readonly frameDateLabel: string;
}

export interface WorkbenchApplicationPorts {
  readonly clock: ClockPort;
  readonly ids: IdGeneratorPort;
}

/**
 * Creates a fresh local-first process model document rooted at IDEF0 A-0 / A0.
 */
export function createNewProject(
  ports: WorkbenchApplicationPorts,
  input: CreateProjectInput,
): ProjectDocument {
  return createFreshProjectDocument({
    projectIdRaw: ports.ids.nextId('prj'),
    modelIdRaw: ports.ids.nextId('mdl'),
    rootDiagramIdRaw: ports.ids.nextId('dgm'),
    contextActivityIdRaw: ports.ids.nextId('nod'),
    createdAt: ports.clock.nowIso(),
    title: input.title,
    contextActivityName: input.contextActivityName,
    author: input.author,
    frameDateLabel: input.frameDateLabel,
  });
}

function findNodeDecomposition(doc: ProjectDocument, nodeId: NodeId) {
  return doc.models[0]?.decompositions.find((d) => d.parentNode === nodeId) ?? null;
}

/**
 * Generates required ProjectionIds for actions that add new incidences to decomposed nodes.
 */
export function allocateProjectionsForAction(
  doc: ProjectDocument,
  action: Action,
  ids: IdGeneratorPort,
): ProjectionIds[] {
  const model = doc.models[0];
  if (!model) return [];

  if (action.kind === 'connect') {
    const out: ProjectionIds[] = [];
    for (const end of [action.relation.from, action.relation.to]) {
      const endAt = end.at;
      if (!('node' in endAt) || end.tunnelBelow) continue;
      const dec = findNodeDecomposition(doc, endAt.node);
      if (!dec || dec.policy === 'scenario') continue;
      out.push({
        decomposition: dec.id,
        parentEnd: end.id,
        binding: bindingIdSchema.parse(ids.nextId('bndg')),
        boundary: dec.policy === 'icom' ? boundaryIdSchema.parse(ids.nextId('bnd')) : undefined,
      });
    }
    return out;
  }

  if (action.kind === 'splitSegment') {
    if (!('node' in action.newEndpoint)) return [];
    const targetNode = action.newEndpoint.node;
    const dec = findNodeDecomposition(doc, targetNode);
    if (!dec || dec.policy === 'scenario') return [];
    const endId =
      action.vertexKind === 'branch' ? action.branchToEndId : action.branchFromEndId;
    return [
      {
        decomposition: dec.id,
        parentEnd: endId,
        binding: bindingIdSchema.parse(ids.nextId('bndg')),
        boundary: dec.policy === 'icom' ? boundaryIdSchema.parse(ids.nextId('bnd')) : undefined,
      },
    ];
  }

  if (action.kind === 'setTunnel') {
    if (!('end' in action.target) || action.target.tunnelBelow) return [];
    const diagram = model.diagrams.find((d) => d.id === action.diagram);
    if (!diagram) return [];
    const targetEndId = action.target.end;
    const rel = diagram.relations.find(
      (r) => r.from.id === targetEndId || r.to.id === targetEndId,
    );
    const end = rel?.from.id === targetEndId ? rel.from : rel?.to;
    if (!end || !('node' in end.at)) return [];
    const dec = findNodeDecomposition(doc, end.at.node);
    if (!dec || dec.policy === 'scenario') return [];
    return [
      {
        decomposition: dec.id,
        parentEnd: end.id,
        binding: bindingIdSchema.parse(ids.nextId('bndg')),
        boundary: dec.policy === 'icom' ? boundaryIdSchema.parse(ids.nextId('bnd')) : undefined,
      },
    ];
  }

  if (action.kind === 'reconnect') {
    if (!('node' in action.at)) return [];
    const targetNode = action.at.node;
    const dec = findNodeDecomposition(doc, targetNode);
    if (!dec || dec.policy === 'scenario') return [];
    const diagram = model.diagrams.find((d) => d.id === action.diagram);
    const existingRel = diagram?.relations.find(
      (r) => r.from.id === action.end || r.to.id === action.end,
    );
    const existingEnd =
      existingRel?.from.id === action.end ? existingRel.from : existingRel?.to;
    if (!existingEnd || existingEnd.tunnelBelow) return [];
    const oldNode = 'node' in existingEnd.at ? existingEnd.at.node : null;
    if (oldNode === targetNode) return [];

    return [
      {
        decomposition: dec.id,
        parentEnd: action.end,
        binding: bindingIdSchema.parse(ids.nextId('bndg')),
        boundary: dec.policy === 'icom' ? boundaryIdSchema.parse(ids.nextId('bnd')) : undefined,
      },
    ];
  }

  if (action.kind === 'decompose') {
    if (action.policy === 'scenario') return [];
    const parentDiagram = model.diagrams.find((d) =>
      d.nodes.some((n) => n.id === action.parentNode),
    );
    if (!parentDiagram) return [];

    const out: ProjectionIds[] = [];
    for (const rel of parentDiagram.relations) {
      for (const end of [rel.from, rel.to]) {
        if ('node' in end.at && end.at.node === action.parentNode && !end.tunnelBelow) {
          out.push({
            decomposition: action.decomposition,
            parentEnd: end.id,
            binding: bindingIdSchema.parse(ids.nextId('bndg')),
            boundary:
              action.policy === 'icom' ? boundaryIdSchema.parse(ids.nextId('bnd')) : undefined,
          });
        }
      }
    }
    return out;
  }

  if (action.kind === 'replaceDecomposition') {
    if (action.policy === 'scenario') return [];
    const oldDec = model.decompositions.find((d) => d.id === action.decomposition);
    if (!oldDec) return [];
    const parentDiagram = model.diagrams.find((d) =>
      d.nodes.some((n) => n.id === oldDec.parentNode),
    );
    if (!parentDiagram) return [];

    const out: ProjectionIds[] = [];
    for (const rel of parentDiagram.relations) {
      for (const end of [rel.from, rel.to]) {
        if ('node' in end.at && end.at.node === oldDec.parentNode && !end.tunnelBelow) {
          out.push({
            decomposition: action.newDecomposition,
            parentEnd: end.id,
            binding: bindingIdSchema.parse(ids.nextId('bndg')),
            boundary:
              action.policy === 'icom' ? boundaryIdSchema.parse(ids.nextId('bnd')) : undefined,
          });
        }
      }
    }
    return out;
  }

  return [];
}

/**
 * Executes an atomic domain edit through the pure dispatcher.
 */
export function applyWorkbenchAction(
  doc: ProjectDocument,
  openIdRaw: string,
  action: Action,
  ports: WorkbenchApplicationPorts,
): Result<Change | 'unchanged', EditError> {
  const model = doc.models[0];
  if (!model) {
    return err({ code: 'missing' });
  }

  const edit: Edit = {
    base: {
      openId: openIdSchema.parse(openIdRaw),
      projectId: doc.id,
      modelId: model.id,
      revision: doc.revision,
    },
    action,
    issuedAt: ports.clock.nowIso(),
    projections: allocateProjectionsForAction(doc, action, ports.ids),
  };

  return apply(doc, edit);
}

/**
 * Renames the active project document via the pure domain engine.
 */
export function renameWorkbenchTitle(
  doc: ProjectDocument,
  nextTitle: string,
  clock: ClockPort,
): ProjectDocument {
  return renameProjectDocument(doc, nextTitle, clock.nowIso());
}

/**
 * Runs a whole-model validation check on a frozen document snapshot.
 */
export function runModelValidationCheck(
  doc: ProjectDocument,
  openIdRaw: string,
  ids: IdGeneratorPort,
): JobReply<WholeModelCheckValue, CheckModelError> {
  const model = doc.models[0];
  const job: Job = {
    openId: openIdSchema.parse(openIdRaw),
    projectId: doc.id,
    modelId: model?.id ?? modelIdSchema.parse('mdl_missing'),
    revision: doc.revision,
    jobId: jobIdSchema.parse(ids.nextId('job')),
    task: 'check',
  };
  return checkWholeModel(job, doc);
}

/**
 * Computes orthogonal routes for a single diagram using its page geometry and endOffsets.
 */
export function computeDiagramRoutes(
  doc: ProjectDocument,
  diagramId: DiagramId,
  openIdRaw: string,
  ids: IdGeneratorPort,
): RoutePaths {
  const model = doc.models[0];
  const diagram = model?.diagrams.find((d) => d.id === diagramId);
  if (!model || !diagram) return {};

  const manualWaypoints: Record<string, readonly { readonly x: number; readonly y: number }[]> = {};
  for (const rel of diagram.relations) {
    const rp = doc.presentation.relations[rel.id];
    if (rp && rp.waypoints.length > 0) {
      manualWaypoints[rel.id] = rp.waypoints;
    }
  }

  const page = doc.presentation.pages[diagram.id];
  const reply = routeDiagramOrthogonal(
    {
      openId: openIdSchema.parse(openIdRaw),
      projectId: doc.id,
      modelId: model.id,
      revision: doc.revision,
      jobId: jobIdSchema.parse(ids.nextId('job')),
      task: 'route',
      diagramId: diagram.id,
    },
    diagram,
    doc.presentation.nodes
      ? Object.fromEntries(
          Object.entries(doc.presentation.nodes).map(([k, v]) => [k, v?.bounds]),
        )
      : {},
    doc.presentation.anchors,
    manualWaypoints,
    DEFAULT_LAYOUT_SETTINGS.obstacleMargin,
    page?.bounds,
    page?.showFrame,
    doc.presentation.endOffsets,
  );
  return reply.result.ok ? reply.result.value : {};
}

/**
 * Incrementally computes orthogonal routes only for the specified diagram IDs,
 * preserving existing routes for unaffected diagrams and pruning deleted ones.
 */
export function computeRoutesForDiagrams(
  doc: ProjectDocument,
  diagramIds: readonly DiagramId[],
  openIdRaw: string,
  ids: IdGeneratorPort,
  existingRoutes: Record<string, RoutePaths> = {},
): Record<string, RoutePaths> {
  const model = doc.models[0];
  if (!model) return {};

  const validIds = new Set(model.diagrams.map((d) => d.id));
  const out: Record<string, RoutePaths> = {};
  for (const [key, routes] of Object.entries(existingRoutes)) {
    if (validIds.has(key as DiagramId)) {
      out[key] = routes;
    }
  }

  const targets = new Set(diagramIds);
  for (const diagramId of targets) {
    if (!validIds.has(diagramId)) continue;
    out[diagramId] = computeDiagramRoutes(doc, diagramId, openIdRaw, ids);
  }
  return out;
}

/**
 * Computes orthogonal routes for every diagram in the document.
 */
export function computeAllDiagramRoutes(
  doc: ProjectDocument,
  openIdRaw: string,
  ids: IdGeneratorPort,
): Record<string, RoutePaths> {
  const model = doc.models[0];
  if (!model) return {};
  return computeRoutesForDiagrams(
    doc,
    model.diagrams.map((d) => d.id),
    openIdRaw,
    ids,
  );
}

/**
 * Computes deterministic auto-layout action using injected WorkbenchPlacementPort + TextMeasurementPort.
 */
export async function buildAutoLayoutActionForDiagram(
  doc: ProjectDocument,
  diagramId: DiagramId,
  placement: WorkbenchPlacementPort,
  textMeasurer: TextMeasurementPort,
  openIdRaw: string,
  ids: IdGeneratorPort,
): Promise<Action | null> {
  const model = doc.models[0];
  const diagram = model?.diagrams.find((d) => d.id === diagramId);
  if (!model || !diagram) return null;

  const conceptNames = new Map(model.dictionary.map((c) => [c.id, c.name]));
  const currentBounds = Object.fromEntries(
    diagram.nodes.map((n) => [n.id, doc.presentation.nodes[n.id]?.bounds]),
  );
  const pins = Object.fromEntries(
    diagram.nodes.map((n) => [n.id, doc.presentation.nodes[n.id]?.pinned ?? false]),
  );
  const measuredSizes = Object.fromEntries(
    diagram.nodes.map((n) => {
      const label =
        n.kind === 'external' || n.kind === 'store'
          ? (conceptNames.get(n.concept) ?? n.concept)
          : n.kind === 'junction'
            ? n.op
            : n.kind === 'activity' || n.kind === 'process' || n.kind === 'uow' || n.kind === 'referent'
              ? n.name
              : '';
      return [n.id, textMeasurer.measureText(label, 'inter-regular', 12, 180)];
    }),
  );

  const job: Job = {
    openId: openIdSchema.parse(openIdRaw),
    projectId: doc.id,
    modelId: model.id,
    revision: doc.revision,
    jobId: jobIdSchema.parse(ids.nextId('job')),
    task: 'place',
    diagramId,
  };

  const placedReply = await placement.place(
    job,
    'auto',
    diagram,
    currentBounds,
    measuredSizes,
    pins,
    DEFAULT_LAYOUT_SETTINGS,
    42,
  );
  if (!placedReply.result.ok) return null;

  const pageBounds = doc.presentation.pages[diagramId]?.bounds ?? {
    x: 0,
    y: 0,
    width: 1020,
    height: 640,
  };
  const nextAnchors = computeDefaultAnchorsForDiagram(
    diagram,
    placedReply.result.value,
    doc.presentation.anchors,
    pageBounds,
  );

  return {
    kind: 'applyAutoLayout',
    diagram: diagramId,
    bounds: placedReply.result.value,
    anchors: nextAnchors,
  };
}

/**
 * Decodes and validates an imported .bpw.json byte buffer before replacing the open project.
 */
export function openImportedBytes(
  boundedBytes: Uint8Array,
  maxBytes: number = MAX_IMPORT_BYTES,
): Result<ProjectDocument, OpenFileError> {
  if (boundedBytes.byteLength === 0 || boundedBytes.byteLength > maxBytes) {
    return err('tooLarge');
  }

  let text: string;
  try {
    text = decodeUtf8(boundedBytes);
  } catch {
    return err('invalidJson');
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(text) as unknown;
  } catch {
    return err('invalidJson');
  }

  return decodeProjectDocument(parsedJson);
}

/**
 * Serializes a frozen ProjectDocument snapshot to a portable .bpw.json artifact.
 */
export function exportProjectJsonArtifact(doc: ProjectDocument): FileArtifact {
  const serialized = `${JSON.stringify(doc, null, 2)}\n`;
  const bytes = encodeUtf8(serialized);
  const safeBase = sanitizeFilename(doc.meta.title) || 'casemodel-project';
  return {
    bytes,
    filename: `${safeBase}.bpw.json`,
    mimeType: 'application/json',
  };
}

/**
 * Builds a standalone portable SVG artifact for a single diagram from a frozen snapshot.
 */
export function exportDiagramSvgArtifact(
  doc: ProjectDocument,
  diagramId: DiagramId,
  openIdRaw: string,
  ids: IdGeneratorPort,
): Result<FileArtifact, ExportError> {
  const model = doc.models[0];
  const diagram = model?.diagrams.find((d) => d.id === diagramId);
  if (!model || !diagram) {
    return err({ code: 'invalidScope' });
  }

  const routes = computeDiagramRoutes(doc, diagramId, openIdRaw, ids);
  const sceneReply = buildDrawingScene(
    {
      openId: openIdSchema.parse(openIdRaw),
      projectId: doc.id,
      modelId: model.id,
      revision: doc.revision,
      jobId: jobIdSchema.parse(ids.nextId('job')),
      task: 'scene',
      diagramId,
    },
    doc,
    diagramId,
    {},
    routes,
    { profile: 'bpwin-ru' },
  );

  if (!sceneReply.result.ok) {
    if (sceneReply.result.error.code === 'cancelled') {
      return err({ code: 'cancelled' });
    }
    return err({ code: 'geometry', cause: sceneReply.result.error });
  }

  const svg = sceneToPortableSvg(sceneReply.result.value);
  const safeBase = sanitizeFilename(diagram.title) || 'diagram';
  return ok({
    bytes: encodeUtf8(svg),
    filename: `${safeBase}.svg`,
    mimeType: 'image/svg+xml',
    revision: doc.revision,
  });
}

/**
 * Executes an ExportRequest on a frozen document snapshot through an injected WorkbenchExportPort.
 */
export async function exportSnapshotWithPort(
  exporter: WorkbenchExportPort,
  request: ExportRequest,
  frozenDoc: ProjectDocument,
  openIdRaw: string,
  ids: IdGeneratorPort,
): Promise<JobReply<FileArtifact, ExportError>> {
  const modelId = frozenDoc.models[0]?.id ?? modelIdSchema.parse('mdl_missing');
  const job: Job = {
    openId: openIdSchema.parse(openIdRaw),
    projectId: frozenDoc.id,
    modelId,
    revision: frozenDoc.revision,
    jobId: jobIdSchema.parse(ids.nextId('job')),
    task: 'export',
  };
  return exporter.exportSnapshot(request, frozenDoc, job);
}

/**
 * Loads a project from repository with automatic backup-slot recovery when the active slot is corrupt.
 */
export async function loadOrRecoverFromRepository(
  repo: RepositoryPort,
  projectId: ProjectId,
): Promise<
  | { readonly ok: true; readonly doc: ProjectDocument; readonly storedRevision: UInt; readonly recovered: boolean }
  | { readonly ok: false; readonly error: RepositoryError | OpenFileError }
> {
  const activeRes = await repo.load(projectId);
  if (activeRes.ok) {
    const decoded = decodeProjectDocument(activeRes.value.raw);
    if (decoded.ok) {
      return {
        ok: true,
        doc: decoded.value,
        storedRevision: activeRes.value.storedRevision,
        recovered: false,
      };
    }
  } else if (activeRes.error !== 'corrupt') {
    return { ok: false, error: activeRes.error };
  }

  const recRes = await repo.recover(projectId);
  if (!recRes.ok) {
    return { ok: false, error: recRes.error };
  }
  const decodedRec = decodeProjectDocument(recRes.value.raw);
  if (!decodedRec.ok) {
    return { ok: false, error: decodedRec.error };
  }
  return {
    ok: true,
    doc: decodedRec.value,
    storedRevision: recRes.value.storedRevision,
    recovered: true,
  };
}

function sanitizeFilename(raw: string): string {
  return raw
    .trim()
    .replace(/[<>:"/\\|?*]+/g, '-')
    .replace(/\s+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

/**
 * Saves a document revision through the injected RepositoryPort.
 */
export async function saveDocumentSnapshot(
  repository: RepositoryPort,
  doc: ProjectDocument,
  expectedStoredRevision: UInt | null,
): Promise<Result<SavedProjectReceipt, RepositoryError>> {
  return repository.save(doc, expectedStoredRevision);
}
