import {
  diagramIdSchema,
  editSchema,
  err,
  modelIdSchema,
  nodeIdSchema,
  ok,
  projectIdSchema,
  type BoundaryBinding,
  type Change,
  type Decomposition,
  type Diagram,
  type DiagramId,
  type Edit,
  type EditError,
  type End,
  type EndId,
  type Endpoint,
  type EntityId,
  type ISODateTime,
  type Node,
  type NodeId,
  type Notation,
  type ProcessModel,
  type ProjectDocument,
  type ProjectionIds,
  type Rect,
  type Relation,
  type RelationId,
  type Result,
  type VertexId,
} from '@/core/schema';
import { CURRENT_SCHEMA_VERSION, SUPPORTED_FORMAT_ID } from '@/core/schema/migrations';
import { validateStructure } from '@/core/validators/structure';
import { applyExtendedAction } from './commands/extended';
import {
  applyParentEndAddition,
  collectParentNodeIncidences,
  isPolicyAllowedForNode,
  promoteBoundariesToAuthored,
  reconcileParentEndRemoval,
  reconcileSameParentEndUpdate,
} from './reconcile';

export interface CreateFreshProjectSeed {
  readonly projectIdRaw: string;
  readonly modelIdRaw: string;
  readonly rootDiagramIdRaw: string;
  readonly contextActivityIdRaw: string;
  readonly createdAt: ISODateTime;
  readonly title: string;
  readonly contextActivityName: string;
  readonly author: string;
  readonly frameDateLabel: string;
}

/**
 * Creates a fresh local-first ProjectDocument initialized with IDEF0 A-0 and one A0 activity.
 */
export function createFreshProjectDocument(seed: CreateFreshProjectSeed): ProjectDocument {
  const projectId = projectIdSchema.parse(seed.projectIdRaw);
  const modelId = modelIdSchema.parse(seed.modelIdRaw);
  const rootDiagramId = diagramIdSchema.parse(seed.rootDiagramIdRaw);
  const contextActivityId = nodeIdSchema.parse(seed.contextActivityIdRaw);

  return {
    format: SUPPORTED_FORMAT_ID,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    appVersion: '0.1.0',
    id: projectId,
    revision: 1,
    meta: {
      title: seed.title,
      createdAt: seed.createdAt,
      updatedAt: seed.createdAt,
    },
    models: [
      {
        kind: 'process',
        id: modelId,
        title: seed.title,
        purpose: '',
        viewpoint: '',
        author: seed.author,
        root: rootDiagramId,
        diagrams: [
          {
            id: rootDiagramId,
            notation: 'IDEF0',
            title: seed.contextActivityName,
            nodes: [{ id: contextActivityId, kind: 'activity', name: seed.contextActivityName }],
            relations: [],
            boundaries: [],
            networks: [],
          },
        ],
        decompositions: [],
        dictionary: [],
      },
    ],
    presentation: {
      nodes: {
        [contextActivityId]: {
          bounds: { x: 380, y: 240, width: 220, height: 110 },
          pinned: false,
        },
      },
      anchors: {},
      endOffsets: {},
      relations: {},
      styles: {},
      pages: {
        [rootDiagramId]: {
          bounds: { x: 0, y: 0, width: 1020, height: 640 },
          showFrame: true,
          frame: {
            usedAt: 'CASEMODEL',
            author: seed.author,
            date: seed.frameDateLabel,
            revision: '1',
            lifecycleStatus: 'working',
            notes: [],
            node: 'A-0',
            title: seed.title,
            number: 'A-0',
            template: 'ru',
          },
        },
      },
    },
  };
}

function notationForPolicy(policy: Decomposition['policy']): Notation {
  switch (policy) {
    case 'icom':
      return 'IDEF0';
    case 'toDfd':
    case 'balance':
      return 'DFD';
    case 'toIdef3':
    case 'scenario':
      return 'IDEF3';
  }
}

function isNodeAllowedInNotation(node: Node, notation: Notation): boolean {
  if (notation === 'IDEF0') return node.kind === 'activity';
  if (notation === 'DFD') return node.kind === 'process' || node.kind === 'external' || node.kind === 'store';
  return node.kind === 'uow' || node.kind === 'junction' || node.kind === 'referent';
}

function buildProjectionLookup(projections: ProjectionIds[]): Result<Map<string, ProjectionIds>, EditError> {
  const map = new Map<string, ProjectionIds>();
  for (const item of projections) {
    const key = `${item.decomposition}::${item.parentEnd}`;
    if (map.has(key)) {
      return err({ code: 'invalidStructure' });
    }
    map.set(key, item);
  }
  return ok(map);
}

/**
 * Applies a single atomic domain edit against a ProjectDocument snapshot.
 * Enforces structural integrity while permitting notation-invalid drafts.
 */
export function apply(doc: ProjectDocument, edit: Edit): Result<Change | 'unchanged', EditError> {
  const parsedEdit = editSchema.safeParse(edit);
  if (!parsedEdit.success) {
    return err({ code: 'invalidStructure' });
  }

  const model = doc.models[0];
  if (!model || edit.base.projectId !== doc.id || edit.base.modelId !== model.id) {
    return err({ code: 'missing' });
  }
  if (edit.base.revision !== doc.revision) {
    return err({ code: 'stale' });
  }

  const allocLookupRes = buildProjectionLookup(edit.projections);
  if (!allocLookupRes.ok) return allocLookupRes;
  const allocations = allocLookupRes.value;
  const usedAllocKeys = new Set<string>();

  const touched = new Set<EntityId>();
  const affectedDiagrams = new Set<DiagramId>();

  let nextModel: ProcessModel = model;
  let nextPresentation: ProjectDocument['presentation'] = doc.presentation;

  switch (edit.action.kind) {
    case 'createNode': {
      if (allocations.size > 0) return err({ code: 'invalidStructure' });
      const { diagram: diagramId, node, bounds, newConcepts } = edit.action;
      const dIdx = nextModel.diagrams.findIndex((d) => d.id === diagramId);
      const diagram = nextModel.diagrams[dIdx];
      if (!diagram) return err({ code: 'missing' });
      if (!isNodeAllowedInNotation(node, diagram.notation)) {
        return err({ code: 'invalidStructure' });
      }

      const nextDict = [...nextModel.dictionary, ...newConcepts];
      const nextDiagrams = [...nextModel.diagrams];
      nextDiagrams[dIdx] = { ...diagram, nodes: [...diagram.nodes, node] };

      nextModel = { ...nextModel, dictionary: nextDict, diagrams: nextDiagrams };
      nextPresentation = {
        ...nextPresentation,
        nodes: {
          ...nextPresentation.nodes,
          [node.id]: { bounds, pinned: false },
        },
      };
      touched.add(node.id);
      for (const c of newConcepts) touched.add(c.id);
      affectedDiagrams.add(diagramId);
      break;
    }

    case 'connect': {
      const { diagram: diagramId, relation, newConcepts, newNetworks } = edit.action;
      if (relation.from.id === relation.to.id) {
        return err({ code: 'invalidStructure' });
      }
      const dIdx = nextModel.diagrams.findIndex((d) => d.id === diagramId);
      const diagram = nextModel.diagrams[dIdx];
      if (!diagram) return err({ code: 'missing' });

      const nextDict = [...nextModel.dictionary, ...newConcepts];
      const nextDiagrams = [...nextModel.diagrams];
      nextDiagrams[dIdx] = {
        ...diagram,
        networks: [...diagram.networks, ...newNetworks],
        relations: [...diagram.relations, relation],
      };

      nextModel = { ...nextModel, dictionary: nextDict, diagrams: nextDiagrams };
      const touchedBoundaries = new Set<string>();
      if ('boundary' in relation.from.at) touchedBoundaries.add(relation.from.at.boundary);
      if ('boundary' in relation.to.at) touchedBoundaries.add(relation.to.at.boundary);
      nextModel = promoteBoundariesToAuthored(nextModel, diagramId, touchedBoundaries);

      touched.add(relation.id);
      for (const c of newConcepts) touched.add(c.id);
      for (const n of newNetworks) touched.add(n.id);
      affectedDiagrams.add(diagramId);

      // Reconcile any decomposed parent node endpoints
      const conceptId =
        relation.kind === 'segment' || relation.kind === 'dataFlow' ? relation.concept : null;
      const endPairs: Array<{ end: End; isFrom: boolean }> = [
        { end: relation.from, isFrom: true },
        { end: relation.to, isFrom: false },
      ];
      for (const pair of endPairs) {
        if (!('node' in pair.end.at)) continue;
        const targetNodeId = pair.end.at.node;
        const decIdx = nextModel.decompositions.findIndex((d) => d.parentNode === targetNodeId);
        if (decIdx === -1) continue;

        const recResult = applyParentEndAddition(
          nextModel,
          nextPresentation,
          decIdx,
          pair.end,
          pair.end.at.side,
          pair.isFrom,
          conceptId,
          allocations,
          usedAllocKeys,
          touched,
          affectedDiagrams,
        );
        if (!recResult.ok) return recResult;
        nextModel = recResult.value.model;
        nextPresentation = recResult.value.presentation;
      }

      if (usedAllocKeys.size !== allocations.size) {
        return err({ code: 'invalidStructure' });
      }
      break;
    }

    case 'reconnect': {
      const { diagram: diagramId, end: endId, at, order } = edit.action;
      const dIdx = nextModel.diagrams.findIndex((d) => d.id === diagramId);
      const diagram = nextModel.diagrams[dIdx];
      if (!diagram) return err({ code: 'missing' });

      let foundRelIdx = -1;
      let isFromEnd = true;
      let prevEnd: End | null = null;

      for (let i = 0; i < diagram.relations.length; i += 1) {
        const rel = diagram.relations[i];
        if (!rel) continue;
        if (rel.from.id === endId) {
          foundRelIdx = i;
          isFromEnd = true;
          prevEnd = rel.from;
          break;
        }
        if (rel.to.id === endId) {
          foundRelIdx = i;
          isFromEnd = false;
          prevEnd = rel.to;
          break;
        }
      }

      if (foundRelIdx === -1 || !prevEnd) {
        return err({ code: 'missing' });
      }

      const rel = diagram.relations[foundRelIdx]!;
      const nextEnd: End = { ...prevEnd, at, order };
      const nextRel: Relation = isFromEnd ? { ...rel, from: nextEnd } : { ...rel, to: nextEnd };

      const nextRelations = [...diagram.relations];
      nextRelations[foundRelIdx] = nextRel;
      const nextDiagrams = [...nextModel.diagrams];
      nextDiagrams[dIdx] = { ...diagram, relations: nextRelations };
      nextModel = { ...nextModel, diagrams: nextDiagrams };
      if ('boundary' in at) {
        nextModel = promoteBoundariesToAuthored(nextModel, diagramId, new Set([at.boundary]));
      }

      const oldParentNode = 'node' in prevEnd.at ? prevEnd.at.node : null;
      const newParentNode = 'node' in at ? at.node : null;

      if (oldParentNode !== newParentNode) {
        if (oldParentNode !== null) {
          const removed = reconcileParentEndRemoval(
            nextModel,
            nextPresentation,
            endId,
            touched,
            affectedDiagrams,
          );
          nextModel = removed.model;
          nextPresentation = removed.presentation;
        }
        if (newParentNode !== null && 'node' in at) {
          const decIdx = nextModel.decompositions.findIndex((d) => d.parentNode === newParentNode);
          if (decIdx !== -1) {
            const conceptId = rel.kind === 'segment' || rel.kind === 'dataFlow' ? rel.concept : null;
            const added = applyParentEndAddition(
              nextModel,
              nextPresentation,
              decIdx,
              nextEnd,
              at.side,
              isFromEnd,
              conceptId,
              allocations,
              usedAllocKeys,
              touched,
              affectedDiagrams,
            );
            if (!added.ok) return added;
            nextModel = added.value.model;
            nextPresentation = added.value.presentation;
          }
        }
      } else if (newParentNode !== null && 'node' in at && 'node' in prevEnd.at) {
        const conceptId = rel.kind === 'segment' || rel.kind === 'dataFlow' ? rel.concept : null;
        const updated = reconcileSameParentEndUpdate(
          nextModel,
          nextPresentation,
          newParentNode,
          {
            endId,
            isFrom: isFromEnd,
            oldSide: prevEnd.at.side,
            newSide: at.side,
            oldOrder: prevEnd.order,
            newOrder: order,
            oldConceptId: conceptId,
            newConceptId: conceptId,
          },
          touched,
          affectedDiagrams,
        );
        nextModel = updated.model;
        nextPresentation = updated.presentation;
      }

      if (usedAllocKeys.size !== allocations.size) {
        return err({ code: 'invalidStructure' });
      }
      touched.add(rel.id);
      touched.add(endId);
      affectedDiagrams.add(diagramId);
      break;
    }

    case 'moveNodes': {
      if (allocations.size > 0) return err({ code: 'invalidStructure' });
      const { diagram: diagramId, bounds } = edit.action;
      const diagram = nextModel.diagrams.find((d) => d.id === diagramId);
      if (!diagram) return err({ code: 'missing' });

      const localNodeIds = new Set(diagram.nodes.map((n) => n.id));
      const nextNodesPres = { ...nextPresentation.nodes };
      let changedAny = false;

      for (const [nodeIdKey, nextRect] of Object.entries(bounds)) {
        const nodeId = nodeIdKey as NodeId;
        if (!localNodeIds.has(nodeId)) return err({ code: 'missing' });
        if (!nextRect) continue;

        const prevPres = nextNodesPres[nodeId];
        if (
          prevPres &&
          prevPres.bounds.x === nextRect.x &&
          prevPres.bounds.y === nextRect.y &&
          prevPres.bounds.width === nextRect.width &&
          prevPres.bounds.height === nextRect.height
        ) {
          continue;
        }
        nextNodesPres[nodeId] = {
          bounds: nextRect,
          pinned: prevPres?.pinned ?? false,
        };
        touched.add(nodeId);
        changedAny = true;
      }

      if (!changedAny) return ok('unchanged');
      nextPresentation = { ...nextPresentation, nodes: nextNodesPres };
      affectedDiagrams.add(diagramId);
      break;
    }

    case 'decompose': {
      const {
        parentNode: parentNodeId,
        decomposition: decId,
        child: childId,
        title,
        policy,
        initialNodes,
      } = edit.action;
      let parentDiagram: Diagram | null = null;
      let parentNode: Node | null = null;
      for (const d of nextModel.diagrams) {
        const found = d.nodes.find((n) => n.id === parentNodeId);
        if (found) {
          parentDiagram = d;
          parentNode = found;
          break;
        }
      }
      if (!parentDiagram || !parentNode) return err({ code: 'missing' });
      if (nextModel.decompositions.some((d) => d.parentNode === parentNodeId)) {
        return err({ code: 'conflict' });
      }
      if (!isPolicyAllowedForNode(parentNode, policy)) {
        return err({ code: 'invalidStructure' });
      }

      const childNotation = notationForPolicy(policy);
      const seededNodes: Node[] = [];
      const seededNodeBounds: Record<string, { bounds: Rect; pinned: boolean }> = {};
      if (initialNodes && initialNodes.length > 0) {
        const seenSeed = new Set<string>();
        for (const item of initialNodes) {
          if (!isNodeAllowedInNotation(item.node, childNotation) || seenSeed.has(item.node.id)) {
            return err({ code: 'invalidStructure' });
          }
          seenSeed.add(item.node.id);
          seededNodes.push(item.node);
          seededNodeBounds[item.node.id] = { bounds: item.bounds, pinned: false };
          touched.add(item.node.id);
        }
      }

      const childDiagram: Diagram = {
        id: childId,
        notation: childNotation,
        title,
        nodes: seededNodes,
        relations: [],
        boundaries: [],
        networks: [],
      };
      const newDecomposition: Decomposition = {
        id: decId,
        parentNode: parentNodeId,
        child: childId,
        policy,
        bindings: [],
      };

      const parentPage = nextPresentation.pages[parentDiagram.id];
      nextModel = {
        ...nextModel,
        diagrams: [...nextModel.diagrams, childDiagram],
        decompositions: [...nextModel.decompositions, newDecomposition],
      };
      nextPresentation = {
        ...nextPresentation,
        nodes: {
          ...nextPresentation.nodes,
          ...seededNodeBounds,
        },
        pages: {
          ...nextPresentation.pages,
          [childId]: {
            bounds: { x: 0, y: 0, width: 1020, height: 640 },
            showFrame: true,
            frame: {
              usedAt: parentPage?.frame.number ?? '',
              author: nextModel.author,
              date: parentPage?.frame.date ?? '',
              revision: '1',
              lifecycleStatus: parentPage?.frame.lifecycleStatus ?? 'working',
              notes: [],
              node: title,
              title,
              number: '',
              template: 'ru',
            },
          },
        },
      };

      const decIndex = nextModel.decompositions.length - 1;
      const incidences = collectParentNodeIncidences(parentDiagram, parentNodeId);
      for (const inc of incidences) {
        const added = applyParentEndAddition(
          nextModel,
          nextPresentation,
          decIndex,
          inc.end,
          inc.side,
          inc.isFrom,
          inc.conceptId,
          allocations,
          usedAllocKeys,
          touched,
          affectedDiagrams,
        );
        if (!added.ok) return added;
        nextModel = added.value.model;
        nextPresentation = added.value.presentation;
      }

      if (usedAllocKeys.size !== allocations.size) {
        return err({ code: 'invalidStructure' });
      }

      touched.add(decId);
      touched.add(childId);
      affectedDiagrams.add(parentDiagram.id);
      affectedDiagrams.add(childId);
      break;
    }

    case 'replaceDecomposition': {
      const { decomposition: oldDecId, newDecomposition: newDecId, child: childId, title, policy } = edit.action;
      const oldDec = nextModel.decompositions.find((d) => d.id === oldDecId);
      if (!oldDec) return err({ code: 'missing' });

      let parentDiagram: Diagram | null = null;
      let parentNode: Node | null = null;
      for (const d of nextModel.diagrams) {
        const found = d.nodes.find((n) => n.id === oldDec.parentNode);
        if (found) {
          parentDiagram = d;
          parentNode = found;
          break;
        }
      }
      if (!parentDiagram || !parentNode) return err({ code: 'missing' });
      if (!isPolicyAllowedForNode(parentNode, policy)) {
        return err({ code: 'invalidStructure' });
      }

      // Cascade delete old child subtree
      const deletedNodes = new Set<NodeId>();
      const deletedRelations = new Set<RelationId>();
      const deletedBoundaries = new Set<string>();
      const deletedVertices = new Set<string>();
      const deletedDecompositions = new Set<string>([oldDec.id]);
      const deletedDiagrams = new Set<DiagramId>();
      const removedEndIds = new Set<string>();

      const queue: Decomposition[] = [oldDec];
      while (queue.length > 0) {
        const curDec = queue.shift()!;
        if (deletedDiagrams.has(curDec.child)) continue;
        deletedDiagrams.add(curDec.child);
        affectedDiagrams.add(curDec.child);

        const dgm = nextModel.diagrams.find((d) => d.id === curDec.child);
        if (!dgm) continue;
        for (const n of dgm.nodes) {
          deletedNodes.add(n.id);
          for (const childDec of nextModel.decompositions) {
            if (childDec.parentNode === n.id) {
              deletedDecompositions.add(childDec.id);
              queue.push(childDec);
            }
          }
        }
        for (const b of dgm.boundaries) deletedBoundaries.add(b.id);
        for (const net of dgm.networks) {
          for (const v of net.vertices) deletedVertices.add(v.id);
        }
        for (const r of dgm.relations) {
          deletedRelations.add(r.id);
          removedEndIds.add(r.from.id);
          removedEndIds.add(r.to.id);
        }
      }

      nextModel = {
        ...nextModel,
        decompositions: nextModel.decompositions.filter((d) => !deletedDecompositions.has(d.id)),
        diagrams: nextModel.diagrams
          .filter((d) => !deletedDiagrams.has(d.id))
          .map((d) => ({
            ...d,
            nodes: d.nodes.map((n) => {
              if (n.kind !== 'referent') return n;
              if ('node' in n.target && deletedNodes.has(n.target.node)) {
                touched.add(n.id);
                affectedDiagrams.add(d.id);
                return { ...n, target: { unresolved: n.target.node } };
              }
              if ('diagram' in n.target && deletedDiagrams.has(n.target.diagram)) {
                touched.add(n.id);
                affectedDiagrams.add(d.id);
                return { ...n, target: { unresolved: n.target.diagram } };
              }
              return n;
            }),
          })),
      };

      const nextNodesPres = { ...nextPresentation.nodes };
      const nextAnchors = { ...nextPresentation.anchors };
      const nextEndOffsets = { ...nextPresentation.endOffsets };
      const nextRelPres = { ...nextPresentation.relations };
      const nextStyles = { ...nextPresentation.styles };
      const nextPages = { ...nextPresentation.pages };
      for (const nId of deletedNodes) { delete nextNodesPres[nId]; delete nextStyles[nId]; touched.add(nId); }
      for (const bId of deletedBoundaries) { delete nextAnchors[bId as keyof typeof nextAnchors]; delete nextStyles[bId as keyof typeof nextStyles]; }
      for (const vId of deletedVertices) { delete nextAnchors[vId as keyof typeof nextAnchors]; delete nextStyles[vId as keyof typeof nextStyles]; }
      for (const eId of removedEndIds) { delete nextEndOffsets[eId as EndId]; }
      for (const rId of deletedRelations) { delete nextRelPres[rId]; delete nextStyles[rId]; }
      for (const dId of deletedDiagrams) { delete nextPages[dId]; delete nextStyles[dId]; }

      const parentPage = nextPages[parentDiagram.id];
      const childNotation = notationForPolicy(policy);
      const childDiagram: Diagram = {
        id: childId,
        notation: childNotation,
        title,
        nodes: [],
        relations: [],
        boundaries: [],
        networks: [],
      };
      const newDecomposition: Decomposition = {
        id: newDecId,
        parentNode: parentNode.id,
        child: childId,
        policy,
        bindings: [],
      };

      nextModel = {
        ...nextModel,
        diagrams: [...nextModel.diagrams, childDiagram],
        decompositions: [...nextModel.decompositions, newDecomposition],
      };
      nextPresentation = {
        nodes: nextNodesPres,
        anchors: nextAnchors,
        endOffsets: nextEndOffsets,
        relations: nextRelPres,
        styles: nextStyles,
        pages: {
          ...nextPages,
          [childId]: {
            bounds: { x: 0, y: 0, width: 1020, height: 640 },
            showFrame: true,
            frame: {
              usedAt: parentPage?.frame.number ?? '',
              author: nextModel.author,
              date: parentPage?.frame.date ?? '',
              revision: '1',
              lifecycleStatus: parentPage?.frame.lifecycleStatus ?? 'working',
              notes: [],
              node: title,
              title,
              number: '',
              template: parentPage?.frame.template ?? 'ru',
            },
          },
        },
      };

      const decIndex = nextModel.decompositions.length - 1;
      const incidences = collectParentNodeIncidences(parentDiagram, parentNode.id);
      for (const inc of incidences) {
        const added = applyParentEndAddition(
          nextModel,
          nextPresentation,
          decIndex,
          inc.end,
          inc.side,
          inc.isFrom,
          inc.conceptId,
          allocations,
          usedAllocKeys,
          touched,
          affectedDiagrams,
        );
        if (!added.ok) return added;
        nextModel = added.value.model;
        nextPresentation = added.value.presentation;
      }

      if (usedAllocKeys.size !== allocations.size) {
        return err({ code: 'invalidStructure' });
      }

      touched.add(oldDecId);
      touched.add(newDecId);
      touched.add(childId);
      affectedDiagrams.add(parentDiagram.id);
      affectedDiagrams.add(childId);
      break;
    }

    case 'deleteSelection': {
      if (allocations.size > 0) return err({ code: 'invalidStructure' });
      const { diagram: diagramId, targets, descendants } = edit.action;
      if (targets.length === 0) return ok('unchanged');

      const diagram = nextModel.diagrams.find((d) => d.id === diagramId);
      if (!diagram) return err({ code: 'missing' });

      const localNodes = new Set(diagram.nodes.map((n) => n.id));
      const localRelations = new Set(diagram.relations.map((r) => r.id));
      const localBoundaries = new Set(diagram.boundaries.map((b) => b.id));
      const localVertices = new Set<VertexId>();
      for (const net of diagram.networks) {
        for (const v of net.vertices) localVertices.add(v.id);
      }

      const deletedNodes = new Set<NodeId>();
      const deletedRelations = new Set<RelationId>();
      const deletedBoundaries = new Set<string>();
      const deletedVertices = new Set<string>();
      const deletedDecompositions = new Set<string>();
      const deletedDiagrams = new Set<DiagramId>();

      for (const t of targets) {
        if ('node' in t) {
          if (!localNodes.has(t.node)) return err({ code: 'missing' });
          deletedNodes.add(t.node);
        } else if ('relation' in t) {
          if (!localRelations.has(t.relation)) return err({ code: 'missing' });
          deletedRelations.add(t.relation);
        } else if ('boundary' in t) {
          if (!localBoundaries.has(t.boundary)) return err({ code: 'missing' });
          deletedBoundaries.add(t.boundary);
        } else if ('vertex' in t) {
          if (!localVertices.has(t.vertex)) return err({ code: 'missing' });
          deletedVertices.add(t.vertex);
        } else if ('decomposition' in t) {
          const dec = nextModel.decompositions.find((d) => d.id === t.decomposition);
          if (!dec || !localNodes.has(dec.parentNode)) return err({ code: 'missing' });
          deletedDecompositions.add(dec.id);
        }
      }

      // Check decompositions affected directly or via deleted parent nodes
      const decQueue: Decomposition[] = [];
      for (const dec of nextModel.decompositions) {
        if (deletedDecompositions.has(dec.id) || deletedNodes.has(dec.parentNode)) {
          if (descendants === 'restrict') {
            return err({ code: 'conflict' });
          }
          deletedDecompositions.add(dec.id);
          decQueue.push(dec);
        }
      }

      // Cascade through entire child subtree
      while (decQueue.length > 0) {
        const dec = decQueue.shift()!;
        if (deletedDiagrams.has(dec.child)) continue;
        deletedDiagrams.add(dec.child);
        affectedDiagrams.add(dec.child);

        const childDgm = nextModel.diagrams.find((d) => d.id === dec.child);
        if (!childDgm) continue;
        for (const n of childDgm.nodes) {
          deletedNodes.add(n.id);
          for (const childDec of nextModel.decompositions) {
            if (childDec.parentNode === n.id) {
              deletedDecompositions.add(childDec.id);
              decQueue.push(childDec);
            }
          }
        }
        for (const b of childDgm.boundaries) deletedBoundaries.add(b.id);
        for (const net of childDgm.networks) {
          for (const v of net.vertices) deletedVertices.add(v.id);
        }
        for (const r of childDgm.relations) deletedRelations.add(r.id);
      }

      // Collect all incident relations and parent ends removed from surviving diagrams
      const removedParentEnds: EndId[] = [];
      const removedEndIds = new Set<string>();

      for (const dgm of nextModel.diagrams) {
        for (const rel of dgm.relations) {
          const touchesDeletedTarget =
            deletedDiagrams.has(dgm.id) ||
            deletedRelations.has(rel.id) ||
            endpointHitsDeleted(rel.from.at, deletedNodes, deletedBoundaries, deletedVertices) ||
            endpointHitsDeleted(rel.to.at, deletedNodes, deletedBoundaries, deletedVertices);

          if (touchesDeletedTarget) {
            deletedRelations.add(rel.id);
            removedEndIds.add(rel.from.id);
            removedEndIds.add(rel.to.id);
            if (!deletedDiagrams.has(dgm.id)) {
              if ('node' in rel.from.at && !deletedNodes.has(rel.from.at.node)) {
                removedParentEnds.push(rel.from.id);
              }
              if ('node' in rel.to.at && !deletedNodes.has(rel.to.at.node)) {
                removedParentEnds.push(rel.to.id);
              }
            }
          }
        }
      }

      // Remove deleted decompositions, diagrams, objects, and clean surviving referents
      nextModel = {
        ...nextModel,
        decompositions: nextModel.decompositions.filter((d) => !deletedDecompositions.has(d.id)),
        diagrams: nextModel.diagrams
          .filter((d) => !deletedDiagrams.has(d.id))
          .map((d) => ({
            ...d,
            nodes: d.nodes
              .filter((n) => !deletedNodes.has(n.id))
              .map((n) => {
                if (n.kind !== 'referent') return n;
                if ('node' in n.target && deletedNodes.has(n.target.node)) {
                  touched.add(n.id);
                  affectedDiagrams.add(d.id);
                  return { ...n, target: { unresolved: n.target.node } };
                }
                if ('diagram' in n.target && deletedDiagrams.has(n.target.diagram)) {
                  touched.add(n.id);
                  affectedDiagrams.add(d.id);
                  return { ...n, target: { unresolved: n.target.diagram } };
                }
                return n;
              }),
            boundaries: d.boundaries.filter((b) => !deletedBoundaries.has(b.id)),
            networks: d.networks.map((net) => ({
              ...net,
              vertices: net.vertices.filter((v) => !deletedVertices.has(v.id)),
            })),
            relations: d.relations.filter((r) => !deletedRelations.has(r.id)),
          })),
      };

      // Clean presentation entries for deleted objects
      const nextNodesPres = { ...nextPresentation.nodes };
      const nextAnchors = { ...nextPresentation.anchors };
      const nextEndOffsets = { ...nextPresentation.endOffsets };
      const nextRelPres = { ...nextPresentation.relations };
      const nextStyles = { ...nextPresentation.styles };
      const nextPages = { ...nextPresentation.pages };

      for (const nId of deletedNodes) {
        delete nextNodesPres[nId];
        delete nextStyles[nId];
        touched.add(nId);
      }
      for (const bId of deletedBoundaries) {
        delete nextAnchors[bId as keyof typeof nextAnchors];
        delete nextStyles[bId as keyof typeof nextStyles];
        touched.add(bId as EntityId);
      }
      for (const vId of deletedVertices) {
        delete nextAnchors[vId as keyof typeof nextAnchors];
        delete nextStyles[vId as keyof typeof nextStyles];
        touched.add(vId as EntityId);
      }
      for (const eId of removedEndIds) {
        delete nextEndOffsets[eId as EndId];
      }
      for (const rId of deletedRelations) {
        delete nextRelPres[rId];
        delete nextStyles[rId];
        touched.add(rId);
      }
      for (const dId of deletedDiagrams) {
        delete nextPages[dId];
        delete nextStyles[dId];
        touched.add(dId);
      }

      nextPresentation = {
        nodes: nextNodesPres,
        anchors: nextAnchors,
        endOffsets: nextEndOffsets,
        relations: nextRelPres,
        styles: nextStyles,
        pages: nextPages,
      };

      // Update surviving bindings if child targets were deleted
      nextModel = {
        ...nextModel,
        decompositions: nextModel.decompositions.flatMap((dec) => {
          const nextBindings: BoundaryBinding[] = [];
          for (const binding of dec.bindings) {
            if (binding.state === 'excluded') {
              nextBindings.push(binding);
              continue;
            }
            const keptTargets = binding.targets.filter((target) => {
              if ('boundary' in target) return !deletedBoundaries.has(target.boundary);
              return !deletedNodes.has(target.node);
            });
            if (keptTargets.length === binding.targets.length) {
              nextBindings.push(binding);
              continue;
            }
            touched.add(binding.id);
            affectedDiagrams.add(dec.child);
            if (binding.state === 'orphan') {
              if (keptTargets.length > 0) {
                nextBindings.push({ ...binding, targets: keptTargets });
              }
            } else {
              nextBindings.push({
                id: binding.id,
                role: binding.role,
                order: binding.order,
                state: 'pending',
                parent: binding.parent,
                targets: keptTargets,
              });
            }
          }
          return [{ ...dec, bindings: nextBindings }];
        }),
      };

      // Reconcile parent ends removed from surviving parent diagrams
      for (const endId of removedParentEnds) {
        const res = reconcileParentEndRemoval(
          nextModel,
          nextPresentation,
          endId,
          touched,
          affectedDiagrams,
        );
        nextModel = res.model;
        nextPresentation = res.presentation;
      }

      affectedDiagrams.add(diagramId);
      break;
    }

    case 'pasteNodes': {
      if (allocations.size > 0) return err({ code: 'invalidStructure' });
      const { diagram: diagramId, nodes: itemsToPaste, newConcepts } = edit.action;
      const dIdx = nextModel.diagrams.findIndex((d) => d.id === diagramId);
      const diagram = nextModel.diagrams[dIdx];
      if (!diagram) return err({ code: 'missing' });

      const existingNodeIds = new Set(diagram.nodes.map((n) => n.id));
      const existingConceptIds = new Set(nextModel.dictionary.map((c) => c.id));
      const nextConcepts = [...nextModel.dictionary];
      for (const c of newConcepts) {
        if (!existingConceptIds.has(c.id)) {
          existingConceptIds.add(c.id);
          nextConcepts.push(c);
          touched.add(c.id);
        }
      }

      const appendedNodes: Node[] = [];
      const nextBounds: Record<string, { bounds: Rect; pinned: boolean }> = {};
      for (const item of itemsToPaste) {
        if (!isNodeAllowedInNotation(item.node, diagram.notation)) {
          return err({ code: 'invalidStructure' });
        }
        if (existingNodeIds.has(item.node.id)) {
          return err({ code: 'conflict' });
        }
        existingNodeIds.add(item.node.id);
        appendedNodes.push(item.node);
        nextBounds[item.node.id] = { bounds: item.bounds, pinned: false };
        touched.add(item.node.id);
      }

      const nextDiagrams = [...nextModel.diagrams];
      nextDiagrams[dIdx] = { ...diagram, nodes: [...diagram.nodes, ...appendedNodes] };
      nextModel = { ...nextModel, dictionary: nextConcepts, diagrams: nextDiagrams };
      nextPresentation = {
        ...nextPresentation,
        nodes: { ...nextPresentation.nodes, ...nextBounds },
      };
      affectedDiagrams.add(diagramId);
      break;
    }

    case 'createConcept': {
      if (allocations.size > 0) return err({ code: 'invalidStructure' });
      const { concept } = edit.action;
      if (nextModel.dictionary.some((c) => c.id === concept.id)) {
        return err({ code: 'conflict' });
      }
      nextModel = { ...nextModel, dictionary: [...nextModel.dictionary, concept] };
      touched.add(concept.id);
      break;
    }

    case 'deleteConcept': {
      if (allocations.size > 0) return err({ code: 'invalidStructure' });
      const { concept: conceptId } = edit.action;
      if (!nextModel.dictionary.some((c) => c.id === conceptId)) {
        return err({ code: 'missing' });
      }

      const referrers: EntityId[] = [];
      const seenRef = new Set<string>();
      const addRef = (id: EntityId) => {
        if (!seenRef.has(id)) {
          seenRef.add(id);
          referrers.push(id);
        }
      };

      for (const c of nextModel.dictionary) {
        if (c.kind === 'flow' && c.parts.includes(conceptId)) {
          addRef(c.id);
        }
      }
      for (const dgm of nextModel.diagrams) {
        for (const n of dgm.nodes) {
          if ((n.kind === 'external' || n.kind === 'store') && n.concept === conceptId) {
            addRef(n.id);
          }
        }
        for (const b of dgm.boundaries) {
          if (b.concept === conceptId) addRef(b.id);
        }
        for (const r of dgm.relations) {
          if ((r.kind === 'segment' || r.kind === 'dataFlow') && r.concept === conceptId) {
            addRef(r.id);
          }
        }
      }

      if (referrers.length > 0) {
        return err({ code: 'inUse', concept: conceptId, referrers });
      }

      const nextStyles = { ...nextPresentation.styles };
      delete nextStyles[conceptId];
      nextModel = {
        ...nextModel,
        dictionary: nextModel.dictionary.filter((c) => c.id !== conceptId),
      };
      nextPresentation = { ...nextPresentation, styles: nextStyles };
      touched.add(conceptId);
      break;
    }

    default: {
      const extResult = applyExtendedAction(edit.action, {
        model: nextModel,
        presentation: nextPresentation,
        allocations,
        usedAllocKeys,
        touched,
        affectedDiagrams,
      });
      if (!extResult.ok) return extResult;
      if (extResult.value === 'unchanged') return ok('unchanged');
      nextModel = extResult.value.model;
      nextPresentation = extResult.value.presentation;
      if (usedAllocKeys.size !== allocations.size) {
        return err({ code: 'invalidStructure' });
      }
      break;
    }
  }

  const nextDoc: ProjectDocument = {
    ...doc,
    revision: doc.revision + 1,
    meta: {
      ...doc.meta,
      updatedAt: edit.issuedAt,
    },
    models: [nextModel],
    presentation: nextPresentation,
  };

  const validated = validateStructure(nextDoc);
  if (!validated.ok) {
    return err({ code: 'invalidStructure' });
  }

  return ok({
    next: validated.value,
    touched: [...touched],
    diagrams: [...affectedDiagrams],
  });
}

function endpointHitsDeleted(
  endpoint: Endpoint,
  deletedNodes: Set<NodeId>,
  deletedBoundaries: Set<string>,
  deletedVertices: Set<string>,
): boolean {
  if ('node' in endpoint) return deletedNodes.has(endpoint.node);
  if ('boundary' in endpoint) return deletedBoundaries.has(endpoint.boundary);
  return deletedVertices.has(endpoint.vertex);
}

/**
 * Updates project/model title metadata outside the closed S2 graph Action variants.
 */
export function renameProjectDocument(
  doc: ProjectDocument,
  nextTitle: string,
  issuedAt: ISODateTime,
): ProjectDocument {
  const trimmed = nextTitle.trim();
  const model = doc.models[0];
  if (!trimmed || !model || trimmed === doc.meta.title) {
    return doc;
  }

  return {
    ...doc,
    revision: doc.revision + 1,
    meta: {
      ...doc.meta,
      title: trimmed,
      updatedAt: issuedAt,
    },
    models: [{ ...model, title: trimmed }],
  };
}
