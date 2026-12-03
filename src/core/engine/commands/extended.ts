import {
  err,
  ok,
  type Action,
  type BoundaryId,
  type BoundaryBinding,
  type DiagramId,
  type EditError,
  type End,
  type EntityId,
  type Node,
  type NodeId,
  type ProcessModel,
  type ProjectDocument,
  type ProjectionIds,
  type Relation,
  type Result,
  type VertexId,
} from '@/core/schema';
import {
  applyParentEndAddition,
  promoteBoundariesToAuthored,
  reconcileParentEndRemoval,
  reconcileSameParentEndUpdate,
} from '../reconcile';

export type ExtendedAction = Exclude<
  Action,
  {
    kind:
      | 'createNode'
      | 'connect'
      | 'reconnect'
      | 'moveNodes'
      | 'decompose'
      | 'replaceDecomposition'
      | 'pasteNodes'
      | 'createConcept'
      | 'deleteSelection'
      | 'deleteConcept';
  }
>;

export interface ExtendedMutationContext {
  readonly model: ProcessModel;
  readonly presentation: ProjectDocument['presentation'];
  readonly allocations: Map<string, ProjectionIds>;
  readonly usedAllocKeys: Set<string>;
  readonly touched: Set<EntityId>;
  readonly affectedDiagrams: Set<DiagramId>;
}

export type ExtendedMutationResult = Result<
  { readonly model: ProcessModel; readonly presentation: ProjectDocument['presentation'] } | 'unchanged',
  EditError
>;

function stripTunnelBelow(end: End): End {
  const { tunnelBelow: _, ...rest } = end;
  return rest;
}

export function applyExtendedAction(
  action: ExtendedAction,
  ctx: ExtendedMutationContext,
): ExtendedMutationResult {
  const { model, presentation, allocations, usedAllocKeys, touched, affectedDiagrams } = ctx;

  switch (action.kind) {
    case 'splitSegment': {
      const dIdx = model.diagrams.findIndex((d) => d.id === action.diagram);
      const diagram = model.diagrams[dIdx];
      if (!diagram) return err({ code: 'missing' });

      const relIdx = diagram.relations.findIndex((r) => r.id === action.segment);
      const targetRel = diagram.relations[relIdx];
      if (!targetRel || targetRel.kind !== 'segment') return err({ code: 'missing' });

      const netIdx = diagram.networks.findIndex((n) => n.id === targetRel.network);
      const network = diagram.networks[netIdx];
      if (!network) return err({ code: 'missing' });

      const nextConcept = action.newConceptId ?? targetRel.concept;

      let replacementSegment: Relation;
      let contSegment: Relation;
      let branchSegment: Relation;
      let addedEndForParent: { end: End; isFrom: boolean } | null = null;

      if (action.vertexKind === 'branch') {
        replacementSegment = {
          ...targetRel,
          to: { id: action.trunkVertexEndId, at: { vertex: action.vertexId }, order: 1 },
        };
        contSegment = {
          id: action.continuationRelationId,
          kind: 'segment',
          network: targetRel.network,
          concept: targetRel.concept,
          from: { id: action.continuationVertexEndId, at: { vertex: action.vertexId }, order: 1 },
          to: targetRel.to,
        };
        branchSegment = {
          id: action.branchRelationId,
          kind: 'segment',
          network: targetRel.network,
          concept: nextConcept,
          from: { id: action.branchFromEndId, at: { vertex: action.vertexId }, order: 2 },
          to: { id: action.branchToEndId, at: action.newEndpoint, order: 1 },
        };
        if ('node' in branchSegment.to.at) {
          addedEndForParent = { end: branchSegment.to, isFrom: false };
        }
      } else {
        contSegment = {
          id: action.continuationRelationId,
          kind: 'segment',
          network: targetRel.network,
          concept: targetRel.concept,
          from: targetRel.from,
          to: { id: action.continuationVertexEndId, at: { vertex: action.vertexId }, order: 1 },
        };
        branchSegment = {
          id: action.branchRelationId,
          kind: 'segment',
          network: targetRel.network,
          concept: nextConcept,
          from: { id: action.branchFromEndId, at: action.newEndpoint, order: 1 },
          to: { id: action.branchToEndId, at: { vertex: action.vertexId }, order: 2 },
        };
        replacementSegment = {
          ...targetRel,
          from: { id: action.trunkVertexEndId, at: { vertex: action.vertexId }, order: 1 },
        };
        if ('node' in branchSegment.from.at) {
          addedEndForParent = { end: branchSegment.from, isFrom: true };
        }
      }

      const nextNetworks = [...diagram.networks];
      nextNetworks[netIdx] = {
        ...network,
        vertices: [...network.vertices, { id: action.vertexId, kind: action.vertexKind }],
      };

      const nextRelations = [...diagram.relations];
      nextRelations.splice(relIdx, 1, replacementSegment, contSegment, branchSegment);

      const nextDiagrams = [...model.diagrams];
      nextDiagrams[dIdx] = {
        ...diagram,
        networks: nextNetworks,
        relations: nextRelations,
      };

      let nextModel: ProcessModel = {
        ...model,
        dictionary: [...model.dictionary, ...action.newConcepts],
        diagrams: nextDiagrams,
      };
      let nextPres: ProjectDocument['presentation'] = {
        ...presentation,
        anchors: {
          ...presentation.anchors,
          [action.vertexId]: action.vertexAnchor,
        },
      };

      if (addedEndForParent && 'node' in addedEndForParent.end.at) {
        const parentNodeId = addedEndForParent.end.at.node;
        const decIdx = nextModel.decompositions.findIndex((d) => d.parentNode === parentNodeId);
        if (decIdx !== -1) {
          const rec = applyParentEndAddition(
            nextModel,
            nextPres,
            decIdx,
            addedEndForParent.end,
            addedEndForParent.end.at.side,
            addedEndForParent.isFrom,
            nextConcept,
            allocations,
            usedAllocKeys,
            touched,
            affectedDiagrams,
          );
          if (!rec.ok) return rec;
          nextModel = rec.value.model;
          nextPres = rec.value.presentation;
        }
      }

      touched.add(action.segment);
      touched.add(action.vertexId);
      touched.add(action.branchRelationId);
      affectedDiagrams.add(action.diagram);
      return ok({ model: nextModel, presentation: nextPres });
    }

    case 'updateNode': {
      const dIdx = model.diagrams.findIndex((d) => d.id === action.diagram);
      const diagram = model.diagrams[dIdx];
      if (!diagram) return err({ code: 'missing' });

      const nIdx = diagram.nodes.findIndex((n) => n.id === action.node);
      const node = diagram.nodes[nIdx];
      if (!node) return err({ code: 'missing' });

      const p = action.patch;
      let nextNode: Node = node;

      if (node.kind === 'activity' || node.kind === 'process') {
        if (p.name !== undefined) nextNode = { ...node, name: p.name };
      } else if (node.kind === 'external' || node.kind === 'store') {
        if (p.concept !== undefined) nextNode = { ...node, concept: p.concept };
      } else if (node.kind === 'uow') {
        nextNode = {
          ...node,
          name: p.name ?? node.name,
          context: p.context ?? node.context,
          elaboration: p.elaboration ?? node.elaboration,
        };
      } else if (node.kind === 'junction') {
        nextNode = {
          ...node,
          op: p.op ?? node.op,
          intent: p.intent ?? node.intent,
        };
      } else if (node.kind === 'referent') {
        nextNode = {
          ...node,
          name: p.name ?? node.name,
          target: p.target ?? node.target,
        };
      }

      if (nextNode === node || JSON.stringify(nextNode) === JSON.stringify(node)) {
        return ok('unchanged' as const);
      }

      const nextNodes = [...diagram.nodes];
      nextNodes[nIdx] = nextNode;
      const nextDiagrams = [...model.diagrams];
      nextDiagrams[dIdx] = { ...diagram, nodes: nextNodes };
      touched.add(node.id);
      affectedDiagrams.add(action.diagram);
      return ok({ model: { ...model, diagrams: nextDiagrams }, presentation });
    }

    case 'updateConcept': {
      const cIdx = model.dictionary.findIndex((c) => c.id === action.concept);
      const concept = model.dictionary[cIdx];
      if (!concept) return err({ code: 'missing' });

      if (action.parts !== undefined && concept.kind !== 'flow') {
        return err({ code: 'invalidStructure' });
      }

      const nextConcept =
        concept.kind === 'flow'
          ? {
              ...concept,
              name: action.name ?? concept.name,
              definition: action.definition ?? concept.definition,
              parts: action.parts ?? concept.parts,
            }
          : {
              ...concept,
              name: action.name ?? concept.name,
              definition: action.definition ?? concept.definition,
            };

      if (JSON.stringify(nextConcept) === JSON.stringify(concept)) {
        return ok('unchanged' as const);
      }

      const nextDictionary = [...model.dictionary];
      nextDictionary[cIdx] = nextConcept;
      touched.add(concept.id);
      for (const d of model.diagrams) affectedDiagrams.add(d.id);
      return ok({ model: { ...model, dictionary: nextDictionary }, presentation });
    }

    case 'updateDiagram': {
      const dIdx = model.diagrams.findIndex((d) => d.id === action.diagram);
      const diagram = model.diagrams[dIdx];
      if (!diagram) return err({ code: 'missing' });

      let nextNodes = diagram.nodes;
      if (action.nodeOrder) {
        if (action.nodeOrder.length !== diagram.nodes.length) {
          return err({ code: 'invalidStructure' });
        }
        const byId = new Map(diagram.nodes.map((n) => [n.id, n]));
        const reordered: Node[] = [];
        const seen = new Set<NodeId>();
        for (const id of action.nodeOrder) {
          if (seen.has(id)) return err({ code: 'invalidStructure' });
          const item = byId.get(id);
          if (!item) return err({ code: 'missing' });
          seen.add(id);
          reordered.push(item);
        }
        nextNodes = reordered;
      }

      const nextDiagrams = [...model.diagrams];
      nextDiagrams[dIdx] = {
        ...diagram,
        title: action.title ?? diagram.title,
        nodes: nextNodes,
      };

      let nextPres = presentation;
      if (action.pinNodes) {
        const nextNodesPres = { ...nextPres.nodes };
        for (const [id, pinned] of Object.entries(action.pinNodes)) {
          const cur = nextNodesPres[id as NodeId];
          if (!cur || pinned === undefined) continue;
          nextNodesPres[id as NodeId] = { ...cur, pinned };
        }
        nextPres = { ...nextPres, nodes: nextNodesPres };
      }

      if (action.frame || action.showFrame !== undefined) {
        const curPage = nextPres.pages[action.diagram];
        if (curPage) {
          nextPres = {
            ...nextPres,
            pages: {
              ...nextPres.pages,
              [action.diagram]: {
                ...curPage,
                showFrame: action.showFrame ?? curPage.showFrame,
                frame: action.frame ? { ...curPage.frame, ...action.frame } : curPage.frame,
              },
            },
          };
        }
      }

      touched.add(action.diagram);
      affectedDiagrams.add(action.diagram);
      return ok({ model: { ...model, diagrams: nextDiagrams }, presentation: nextPres });
    }

    case 'updateModelMeta': {
      const nextModel: ProcessModel = {
        ...model,
        title: action.title ?? model.title,
        purpose: action.purpose ?? model.purpose,
        viewpoint: action.viewpoint ?? model.viewpoint,
        author: action.author ?? model.author,
      };
      if (JSON.stringify(nextModel) === JSON.stringify(model)) {
        return ok('unchanged' as const);
      }
      touched.add(model.id);
      for (const d of model.diagrams) affectedDiagrams.add(d.id);
      return ok({ model: nextModel, presentation });
    }

    case 'setTunnel': {
      const dIdx = model.diagrams.findIndex((d) => d.id === action.diagram);
      const diagram = model.diagrams[dIdx];
      if (!diagram) return err({ code: 'missing' });

      const tunnelTarget = action.target;
      if ('boundary' in tunnelTarget) {
        const bIdx = diagram.boundaries.findIndex((b) => b.id === tunnelTarget.boundary);
        const boundary = diagram.boundaries[bIdx];
        if (!boundary) return err({ code: 'missing' });

        const currentTunnel = Boolean(boundary.tunnelAbove);
        if (currentTunnel === tunnelTarget.tunnelAbove) return ok('unchanged' as const);

        const nextBoundary = tunnelTarget.tunnelAbove
          ? { ...boundary, origin: 'authored' as const, tunnelAbove: true as const }
          : (({ tunnelAbove: _, ...rest }) => ({ ...rest, origin: 'authored' as const }))(boundary);

        const nextBoundaries = [...diagram.boundaries];
        nextBoundaries[bIdx] = nextBoundary;
        const nextDiagrams = [...model.diagrams];
        nextDiagrams[dIdx] = { ...diagram, boundaries: nextBoundaries };

        let nextDecompositions = model.decompositions;
        if (tunnelTarget.tunnelAbove) {
          nextDecompositions = model.decompositions.map((dec) => {
            if (dec.child !== action.diagram) return dec;
            let decChanged = false;
            const nextBindings = dec.bindings.map((binding) => {
              if (binding.state === 'excluded' || binding.state === 'orphan') return binding;
              const remaining = binding.targets.filter(
                (t) => !('boundary' in t && t.boundary === boundary.id),
              );
              if (remaining.length === binding.targets.length) return binding;
              decChanged = true;
              touched.add(binding.id);
              return {
                id: binding.id,
                role: binding.role,
                order: binding.order,
                state: remaining.length === 0 ? ('pending' as const) : binding.state,
                parent: binding.parent,
                targets: remaining,
              };
            });
            return decChanged ? { ...dec, bindings: nextBindings } : dec;
          });
        }

        touched.add(boundary.id);
        affectedDiagrams.add(action.diagram);
        return ok({
          model: { ...model, diagrams: nextDiagrams, decompositions: nextDecompositions },
          presentation,
        });
      }

      const targetEndId = tunnelTarget.end;
      const wantTunnel = tunnelTarget.tunnelBelow;
      let foundRelIdx = -1;
      let isFromEnd = true;
      let foundEnd: End | null = null;

      for (let i = 0; i < diagram.relations.length; i += 1) {
        const r = diagram.relations[i]!;
        if (r.from.id === targetEndId) {
          foundRelIdx = i;
          isFromEnd = true;
          foundEnd = r.from;
          break;
        }
        if (r.to.id === targetEndId) {
          foundRelIdx = i;
          isFromEnd = false;
          foundEnd = r.to;
          break;
        }
      }

      if (foundRelIdx === -1 || !foundEnd) return err({ code: 'missing' });
      if (Boolean(foundEnd.tunnelBelow) === wantTunnel) return ok('unchanged' as const);

      const rel = diagram.relations[foundRelIdx]!;
      const nextEnd: End = wantTunnel ? { ...foundEnd, tunnelBelow: true } : stripTunnelBelow(foundEnd);
      const nextRel: Relation = isFromEnd ? { ...rel, from: nextEnd } : { ...rel, to: nextEnd };
      const nextRelations = [...diagram.relations];
      nextRelations[foundRelIdx] = nextRel;

      const nextDiagrams = [...model.diagrams];
      nextDiagrams[dIdx] = { ...diagram, relations: nextRelations };
      let nextModel: ProcessModel = { ...model, diagrams: nextDiagrams };
      let nextPres = presentation;

      const nextEndAt = nextEnd.at;
      if ('node' in nextEndAt) {
        const endNodeId = nextEndAt.node;
        const decIdx = nextModel.decompositions.findIndex((d) => d.parentNode === endNodeId);
        if (decIdx !== -1) {
          if (wantTunnel) {
            const removed = reconcileParentEndRemoval(
              nextModel,
              nextPres,
              targetEndId,
              touched,
              affectedDiagrams,
            );
            nextModel = removed.model;
            nextPres = removed.presentation;
          } else {
            const conceptId = rel.kind === 'segment' || rel.kind === 'dataFlow' ? rel.concept : null;
            const added = applyParentEndAddition(
              nextModel,
              nextPres,
              decIdx,
              nextEnd,
              nextEndAt.side,
              isFromEnd,
              conceptId,
              allocations,
              usedAllocKeys,
              touched,
              affectedDiagrams,
            );
            if (!added.ok) return added;
            nextModel = added.value.model;
            nextPres = added.value.presentation;
          }
        }
      }

      touched.add(targetEndId);
      touched.add(rel.id);
      affectedDiagrams.add(action.diagram);
      return ok({ model: nextModel, presentation: nextPres });
    }

    case 'createBoundary': {
      const dIdx = model.diagrams.findIndex((d) => d.id === action.diagram);
      const diagram = model.diagrams[dIdx];
      if (!diagram) return err({ code: 'missing' });

      const nextDiagrams = [...model.diagrams];
      nextDiagrams[dIdx] = {
        ...diagram,
        boundaries: [...diagram.boundaries, action.boundary],
      };
      const nextModel: ProcessModel = {
        ...model,
        dictionary: [...model.dictionary, ...action.newConcepts],
        diagrams: nextDiagrams,
      };
      const nextPres: ProjectDocument['presentation'] = {
        ...presentation,
        anchors: {
          ...presentation.anchors,
          [action.boundary.id]: action.anchor,
        },
      };
      touched.add(action.boundary.id);
      for (const c of action.newConcepts) touched.add(c.id);
      affectedDiagrams.add(action.diagram);
      return ok({ model: nextModel, presentation: nextPres });
    }

    case 'updateBoundary': {
      const dIdx = model.diagrams.findIndex((d) => d.id === action.diagram);
      const diagram = model.diagrams[dIdx];
      if (!diagram) return err({ code: 'missing' });

      const bIdx = diagram.boundaries.findIndex((b) => b.id === action.boundary);
      const boundary = diagram.boundaries[bIdx];
      if (!boundary) return err({ code: 'missing' });

      const nextBoundary = {
        ...boundary,
        side: action.side ?? boundary.side,
        order: action.order ?? boundary.order,
        concept: action.concept ?? boundary.concept,
        origin: 'authored' as const,
      };
      const nextBoundaries = [...diagram.boundaries];
      nextBoundaries[bIdx] = nextBoundary;
      const nextDiagrams = [...model.diagrams];
      nextDiagrams[dIdx] = { ...diagram, boundaries: nextBoundaries };

      const nextAnchors = action.anchor
        ? { ...presentation.anchors, [action.boundary]: action.anchor }
        : presentation.anchors;

      touched.add(action.boundary);
      affectedDiagrams.add(action.diagram);
      return ok({
        model: { ...model, diagrams: nextDiagrams },
        presentation: { ...presentation, anchors: nextAnchors },
      });
    }

    case 'moveAnchors': {
      const diagram = model.diagrams.find((d) => d.id === action.diagram);
      if (!diagram) return err({ code: 'missing' });

      const validIds = new Set<string>(diagram.boundaries.map((b) => b.id));
      for (const net of diagram.networks) {
        for (const v of net.vertices) validIds.add(v.id);
      }

      const nextAnchors = { ...presentation.anchors };
      const movedBoundaries = new Set<string>();
      let changed = false;
      for (const [id, pt] of Object.entries(action.anchors)) {
        if (!validIds.has(id)) return err({ code: 'missing' });
        if (!pt) continue;
        const prev = nextAnchors[id as BoundaryId | VertexId];
        if (prev && prev.x === pt.x && prev.y === pt.y) continue;
        nextAnchors[id as BoundaryId | VertexId] = pt;
        if (diagram.boundaries.some((b) => b.id === id)) {
          movedBoundaries.add(id);
        }
        touched.add(id as EntityId);
        changed = true;
      }

      if (!changed) return ok('unchanged' as const);
      const nextModel = promoteBoundariesToAuthored(model, action.diagram, movedBoundaries);
      affectedDiagrams.add(action.diagram);
      return ok({
        model: nextModel,
        presentation: { ...presentation, anchors: nextAnchors },
      });
    }

    case 'updateRelation': {
      const dIdx = model.diagrams.findIndex((d) => d.id === action.diagram);
      const diagram = model.diagrams[dIdx];
      if (!diagram) return err({ code: 'missing' });

      const rIdx = diagram.relations.findIndex((r) => r.id === action.relation);
      const rel = diagram.relations[rIdx];
      if (!rel) return err({ code: 'missing' });

      const oldConceptId = rel.kind === 'segment' || rel.kind === 'dataFlow' ? rel.concept : null;
      let nextRel: Relation = rel;
      if (rel.kind === 'segment' || rel.kind === 'dataFlow') {
        if (action.concept !== undefined) {
          nextRel = { ...rel, concept: action.concept };
        }
      } else {
        nextRel = {
          ...rel,
          label: action.label ?? rel.label,
          kind: action.nextKind ?? rel.kind,
        };
      }

      const nextRelations = [...diagram.relations];
      nextRelations[rIdx] = nextRel;
      const nextDiagrams = [...model.diagrams];
      nextDiagrams[dIdx] = { ...diagram, relations: nextRelations };
      let nextModel: ProcessModel = { ...model, diagrams: nextDiagrams };

      let nextPres = presentation;
      if (action.waypoints !== undefined || action.labelAt !== undefined) {
        const curRelPres = nextPres.relations[action.relation];
        const nextWaypoints = action.waypoints !== undefined ? action.waypoints : (curRelPres?.waypoints ?? []);
        const nextLabelAt = action.labelAt === null ? undefined : (action.labelAt !== undefined ? action.labelAt : curRelPres?.labelAt);
        nextPres = {
          ...nextPres,
          relations: {
            ...nextPres.relations,
            [action.relation]: {
              waypoints: nextWaypoints,
              ...(nextLabelAt ? { labelAt: nextLabelAt } : {}),
            },
          },
        };
      }

      const newConceptId =
        nextRel.kind === 'segment' || nextRel.kind === 'dataFlow' ? nextRel.concept : null;
      if (oldConceptId !== null && newConceptId !== null && oldConceptId !== newConceptId) {
        for (const [end, isFrom] of [
          [nextRel.from, true],
          [nextRel.to, false],
        ] as const) {
          if (!('node' in end.at)) continue;
          const reconciled = reconcileSameParentEndUpdate(
            nextModel,
            nextPres,
            end.at.node,
            {
              endId: end.id,
              isFrom,
              oldSide: end.at.side,
              newSide: end.at.side,
              oldOrder: end.order,
              newOrder: end.order,
              oldConceptId,
              newConceptId,
            },
            touched,
            affectedDiagrams,
          );
          nextModel = reconciled.model;
          nextPres = reconciled.presentation;
        }
      }

      touched.add(action.relation);
      affectedDiagrams.add(action.diagram);
      return ok({ model: nextModel, presentation: nextPres });
    }

    case 'reconcileBinding': {
      const decIdx = model.decompositions.findIndex((d) => d.id === action.decomposition);
      const dec = model.decompositions[decIdx];
      if (!dec) return err({ code: 'missing' });

      const bIdx = dec.bindings.findIndex((b) => b.id === action.binding);
      const binding = dec.bindings[bIdx];
      if (!binding) return err({ code: 'missing' });

      const res = action.resolution;
      let nextModel = model;
      let nextPres = presentation;

      if (res.mode === 'clearOrphan') {
        if (binding.state !== 'orphan') return err({ code: 'invalidStructure' });
        const nextDecs = [...nextModel.decompositions];
        nextDecs[decIdx] = {
          ...dec,
          bindings: dec.bindings.filter((b) => b.id !== binding.id),
        };
        touched.add(binding.id);
        affectedDiagrams.add(dec.child);
        return ok({ model: { ...nextModel, decompositions: nextDecs }, presentation: nextPres });
      }

      if (binding.state === 'orphan') {
        return err({ code: 'invalidStructure' });
      }

      if (res.mode === 'exclude') {
        const nextBinding: BoundaryBinding = {
          id: binding.id,
          role: binding.role,
          order: binding.order,
          state: 'excluded',
          parent: binding.parent,
          reason: res.reason,
        };
        const nextDecs = [...nextModel.decompositions];
        nextDecs[decIdx] = {
          ...dec,
          bindings: dec.bindings.map((b) => (b.id === binding.id ? nextBinding : b)),
        };
        touched.add(binding.id);
        affectedDiagrams.add(dec.child);
        return ok({ model: { ...nextModel, decompositions: nextDecs }, presentation: nextPres });
      }

      // Bind mode
      if (res.newBoundaries && res.newBoundaries.length > 0) {
        const childIdx = nextModel.diagrams.findIndex((d) => d.id === dec.child);
        const childDgm = nextModel.diagrams[childIdx];
        if (!childDgm) return err({ code: 'missing' });

        const nextAnchors = { ...nextPres.anchors };
        const addedBoundaries = res.newBoundaries.map((nb) => {
          nextAnchors[nb.boundary.id] = nb.anchor;
          touched.add(nb.boundary.id);
          return nb.boundary;
        });

        const nextDiagrams = [...nextModel.diagrams];
        nextDiagrams[childIdx] = {
          ...childDgm,
          boundaries: [...childDgm.boundaries, ...addedBoundaries],
        };
        nextModel = { ...nextModel, diagrams: nextDiagrams };
        nextPres = { ...nextPres, anchors: nextAnchors };
      }

      const nextBinding: BoundaryBinding = {
        id: binding.id,
        role: binding.role,
        order: binding.order,
        state: 'bound',
        parent: binding.parent,
        targets: res.targets,
      };
      const nextDecs = [...nextModel.decompositions];
      nextDecs[decIdx] = {
        ...dec,
        bindings: dec.bindings.map((b) => (b.id === binding.id ? nextBinding : b)),
      };
      touched.add(binding.id);
      affectedDiagrams.add(dec.child);
      return ok({ model: { ...nextModel, decompositions: nextDecs }, presentation: nextPres });
    }

    case 'applyAutoLayout': {
      const diagram = model.diagrams.find((d) => d.id === action.diagram);
      if (!diagram) return err({ code: 'missing' });

      const nextNodesPres = { ...presentation.nodes };
      const nodeIds = new Set(diagram.nodes.map((n) => n.id));
      for (const [nIdKey, rect] of Object.entries(action.bounds)) {
        const nId = nIdKey as NodeId;
        if (!nodeIds.has(nId) || !rect) continue;
        const prev = nextNodesPres[nId];
        nextNodesPres[nId] = {
          bounds: rect,
          pinned: prev?.pinned ?? false,
        };
        touched.add(nId);
      }

      const nextAnchors = { ...presentation.anchors };
      for (const [aIdKey, pt] of Object.entries(action.anchors)) {
        if (!pt) continue;
        nextAnchors[aIdKey as BoundaryId | VertexId] = pt;
        touched.add(aIdKey as EntityId);
      }

      const nextRelPres = { ...presentation.relations };
      if (action.relationWaypoints) {
        for (const [rIdKey, wps] of Object.entries(action.relationWaypoints)) {
          if (!wps) continue;
          const prev = nextRelPres[rIdKey as keyof typeof nextRelPres];
          nextRelPres[rIdKey as keyof typeof nextRelPres] = {
            waypoints: wps,
            ...(prev?.labelAt ? { labelAt: prev.labelAt } : {}),
          };
        }
      }

      affectedDiagrams.add(action.diagram);
      return ok({
        model,
        presentation: {
          ...presentation,
          nodes: nextNodesPres,
          anchors: nextAnchors,
          relations: nextRelPres,
        },
      });
    }
  }
}
