import { decodeUtf8 } from '@/core/generators/utf8';
import {
  apply,
  createFreshProjectDocument,
  renameProjectDocument,
} from '@/core/engine/dispatch';
import { diagramRoutingRequest, routeDiagramOrthogonal } from '@/core/layout/bounds';
import { hasAnchoredRouteBatch, type GeometryError, type PlacementPort, type PlacementRequest, type RoutePaths, type RoutingPort } from '@/core/ports/geometry';
import { matchesJob, type DiagramJob, type JobReply, type ModelJob } from '@/core/ports/jobs';
import { matchesMeasurement, type MeasuredText, type MeasurementPort, type TextSpec } from '@/core/ports/measurement';
import { hasExportScope, type ExportError, type ExportRequest, type ExportSnapshot, type FileArtifact, type PrepareScene } from '@/core/ports/export';
import { BPWIN_SYMBOLS } from '@/core/generators/symbols';
import { computeDefaultAnchorsForDiagram, DEFAULT_PLACEMENT_SETTINGS, fitsPlacement, measuredNodeSize } from '@/core/layout/placement';
import { buildDrawingScene, nodeTitle, sceneTextSpecs } from '@/core/generators/scene';
import type {
  CheckModelError,
  ClockPort,
  IdGeneratorPort,
  RepositoryPort,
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
  type NodeId,
  type OpenFileError,
  type ProjectDocument,
  type ProjectId,
  type ProjectionIds,
  type RepositoryError,
  type Result,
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
  const job = makeWorkbenchJob(doc, openIdRaw, ids, 'check');
  const reply = checkWholeModel(job, doc);
  return matchesJob(job, reply.job) ? reply : { job, result: err('failed') };
}


export function makeWorkbenchJob<Task extends 'check' | 'place' | 'route' | 'scene' | 'export'>(
  doc: ProjectDocument, openIdRaw: string, ids: IdGeneratorPort, task: Task,
) {
  return {
    openId: openIdSchema.parse(openIdRaw), projectId: doc.id,
    modelId: doc.models[0]?.id ?? modelIdSchema.parse('mdl_missing'),
    revision: doc.revision, jobId: jobIdSchema.parse(ids.nextId('job')), task,
  };
}

export function computeAllDiagramRoutes(
  doc: ProjectDocument, openIdRaw: string, ids: IdGeneratorPort,
): Record<string, RoutePaths> {
  return computeRoutesForDiagrams(doc, (doc.models[0]?.diagrams ?? []).map(d => d.id), openIdRaw, ids);
}

export function computeRoutesForDiagrams(
  doc: ProjectDocument, diagramIds: readonly DiagramId[], openIdRaw: string, ids: IdGeneratorPort,
  existingRoutes: Record<string, RoutePaths> = {},
): Record<string, RoutePaths> {
  const diagrams = doc.models[0]?.diagrams ?? [];
  const out: Record<string, RoutePaths> = Object.create(null);
  for (const diagram of diagrams) if (existingRoutes[diagram.id]) out[diagram.id] = existingRoutes[diagram.id]!;
  for (const diagram of diagrams.filter(d => diagramIds.includes(d.id))) {
    delete out[diagram.id];
    const job = { ...makeWorkbenchJob(doc, openIdRaw, ids, 'route'), diagramId: diagram.id };
    const request = diagramRoutingRequest(job, doc, diagram);
    const reply = routeDiagramOrthogonal(request);
    if (matchesJob(job, reply.job) && reply.result.ok && hasAnchoredRouteBatch(request, reply.result.value)) {
      out[diagram.id] = reply.result.value;
    }
  }
  return out;
}

async function measureForJob(
  port: MeasurementPort,
  job: DiagramJob<'place' | 'scene'>,
  specs: readonly TextSpec[],
  isCurrent: () => boolean,
): Promise<Result<MeasuredText[], 'cancelled' | 'unmeasured'>> {
  const requests = specs.map((spec, requestId) => ({ job, requestId, spec }));
  if (!isCurrent()) return err('cancelled');
  const results = await Promise.all(requests.map(async request => {
    try {
      return await port.measure(request);
    } catch {
      return null;
    }
  }));
  if (!isCurrent()) return err('cancelled');
  const measurements: MeasuredText[] = [];
  for (const [index, request] of requests.entries()) {
    const reply = results[index];
    if (!reply) return err('unmeasured');
    if (!matchesMeasurement(request, reply)) return err('cancelled');
    if (!reply.result.ok) return err(reply.result.error.code === 'cancelled' ? 'cancelled' : 'unmeasured');
    const metrics = reply.result.value;
    if (!Number.isFinite(metrics.width) || metrics.width < 0 || !Number.isFinite(metrics.height)
      || metrics.height <= 0 || !metrics.lines.length || metrics.lines.some(line =>
        ![line.baseline.x, line.baseline.y, line.advance].every(Number.isFinite) || line.advance < 0
        || (line.inkBounds !== null && (!Object.values(line.inkBounds).every(Number.isFinite)
          || line.inkBounds.width <= 0 || line.inkBounds.height <= 0)))) return err('unmeasured');
    measurements.push({ spec: request.spec, metrics });
  }
  return ok(measurements);
}

export async function buildAutoLayoutActionForDiagram(
  doc: ProjectDocument,
  job: DiagramJob<'place'>,
  placement: PlacementPort,
  textMeasurer: MeasurementPort,
  isCurrent: () => boolean,
): Promise<Result<Action, GeometryError>> {
  const model = doc.models.find(candidate => candidate.id === job.modelId);
  const diagram = model?.diagrams.find(d => d.id === job.diagramId);
  const cancelled = () => err<GeometryError>({ code: 'cancelled', subjects: [job.diagramId] });
  if (!model || !diagram || !isCurrent()) return cancelled();

  const names = new Map(model.dictionary.map(concept => [concept.id, concept.name]));
  const specs: TextSpec[] = diagram.nodes.map(node => ({
    text: nodeTitle(node, diagram, names),
    font: node.kind === 'junction' ? 'inter-semibold' : 'inter-regular',
    textSize: node.kind === 'junction' ? 15 : 12, lineHeight: node.kind === 'junction' ? 19 : 14,
    maxWidth: node.kind === 'junction' ? null : 180,
  }));
  const measured = await measureForJob(textMeasurer, job, specs, isCurrent);
  if (!measured.ok) return err({ code: measured.error, subjects: [diagram.id] });
  const request: PlacementRequest = {
    job, mode: 'auto', diagram,
    currentBounds: Object.fromEntries(diagram.nodes.flatMap(({ id }) => {
      const current = doc.presentation.nodes[id];
      return current ? [[id, current.bounds]] : [];
    })),
    measuredSizes: Object.fromEntries(diagram.nodes.map((node, index) => [
      node.id, measuredNodeSize(diagram, node, measured.value[index]!.metrics, BPWIN_SYMBOLS.nodes[node.kind].viewBox),
    ])),
    pinned: diagram.nodes.filter(node => doc.presentation.nodes[node.id]?.pinned).map(node => node.id),
    settings: DEFAULT_PLACEMENT_SETTINGS, seed: 42,
  };
  const reply = await placement.place(request).catch(() => null);
  if (!isCurrent()) return cancelled();
  if (!reply) return err({ code: 'noSpace', subjects: [diagram.id] });
  if (!matchesJob(job, reply.job)) return cancelled();
  if (!reply.result.ok) return reply.result;
  if (!fitsPlacement(request, reply.result.value)) return err({ code: 'noSpace', subjects: [diagram.id] });
  return ok({
    kind: 'applyAutoLayout', diagram: diagram.id, bounds: reply.result.value,
    anchors: computeDefaultAnchorsForDiagram(diagram, reply.result.value, doc.presentation.anchors,
      doc.presentation.pages[diagram.id]?.bounds),
  });
}

export function createScenePreparation(measurement: MeasurementPort, routing: RoutingPort, ids: IdGeneratorPort): PrepareScene {
  return async (frozenDoc, owner, diagramId, isCurrent) => {
    const cancelled = () => err<GeometryError>({ code: 'cancelled', subjects: [diagramId] });
    const diagram = frozenDoc.models.find(model => model.id === owner.modelId)?.diagrams.find(d => d.id === diagramId);
    if (!isCurrent()) return cancelled();
    if (!diagram) return err({ code: 'unroutable', subjects: [diagramId] });
    const routeJob = { ...owner, jobId: jobIdSchema.parse(ids.nextId('job')), task: 'route' as const, diagramId };
    const request = diagramRoutingRequest(routeJob, frozenDoc, diagram);
    const route = await routing.route(request).catch(() => null);
    if (!isCurrent()) return cancelled();
    if (!route) return err({ code: 'unroutable', subjects: [diagramId] });
    if (!matchesJob(routeJob, route.job)) return cancelled();
    if (!route.result.ok) return route.result;
    if (!hasAnchoredRouteBatch(request, route.result.value)) return err({ code: 'unroutable', subjects: [diagramId] });

    const job = { ...owner, jobId: jobIdSchema.parse(ids.nextId('job')), task: 'scene' as const, diagramId };
    const inputs = { job, frozenDoc, routes: route.result.value, symbols: BPWIN_SYMBOLS };
    const specs = sceneTextSpecs(inputs);
    if (!specs.ok) return specs;
    const measured = await measureForJob(measurement, job, specs.value, isCurrent);
    if (!measured.ok) return err({ code: measured.error, subjects: [diagramId] });
    const reply = buildDrawingScene({ ...inputs, measurements: measured.value });
    return isCurrent() && matchesJob(job, reply.job) ? reply.result : cancelled();
  };
}

export function makeExportJob(
  request: ExportRequest, doc: ProjectDocument, openId: string, ids: IdGeneratorPort,
): DiagramJob<'export'> | ModelJob<'export'> {
  const job = makeWorkbenchJob(doc, openId, ids, 'export');
  return request.scope.kind === 'diagram' ? { ...job, diagramId: request.scope.diagramId } : job;
}

export async function exportSnapshotWithPort(
  exporter: ExportSnapshot,
  request: ExportRequest,
  frozenDoc: ProjectDocument,
  job: DiagramJob<'export'> | ModelJob<'export'>,
): Promise<JobReply<FileArtifact, ExportError, DiagramJob<'export'> | ModelJob<'export'>>> {
  try {
    if (!hasExportScope(request, frozenDoc, job)) return { job, result: err({ code: 'invalidScope' }) };
    if (request.format === 'json' || request.format === 'pdf') {
      if (job.diagramId === undefined) return await exporter(request, frozenDoc, job);
    } else if (job.diagramId !== undefined) {
      return await exporter(request, frozenDoc, { ...job, diagramId: job.diagramId });
    }
    return { job, result: err({ code: 'invalidScope' }) };
  } catch {
    return { job, result: err({ code: 'renderFailed' }) };
  }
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
