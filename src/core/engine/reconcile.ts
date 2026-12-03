import {
  KIT_DEFAULT_PAGE,
  KIT_SIDE_ANCHOR_INSET,
  KIT_WORK_BOTTOM_PAD,
  KIT_WORK_TOP,
} from '@/core/layout/kit-frame';
import {
  err,
  ok,
  type BindingRole,
  type Boundary,
  type BoundaryBinding,
  type ConceptId,
  type Decomposition,
  type Diagram,
  type DiagramId,
  type EditError,
  type End,
  type EndId,
  type EntityId,
  type Node,
  type NodeId,
  type Point,
  type ProcessModel,
  type ProjectDocument,
  type ProjectionIds,
  type Rect,
  type Result,
  type Side,
} from '@/core/schema';

export function sideToIcomRole(side: Side): 'I' | 'C' | 'O' | 'M' {
  switch (side) {
    case 'left':
      return 'I';
    case 'top':
      return 'C';
    case 'right':
      return 'O';
    case 'bottom':
      return 'M';
  }
}

export function resolveProjectionRole(
  policy: Decomposition['policy'],
  side: Side,
  isFrom: boolean,
): BindingRole {
  if (policy === 'balance') {
    return isFrom ? 'out' : 'in';
  }
  return sideToIcomRole(side);
}

export function defaultBoundaryAnchor(
  side: Side,
  index: number,
  pageBounds: Rect = KIT_DEFAULT_PAGE,
): Point {
  switch (side) {
    case 'left':
      return {
        x: KIT_SIDE_ANCHOR_INSET,
        y: Math.min(pageBounds.height - KIT_WORK_BOTTOM_PAD - 12, KIT_WORK_TOP + 36 + index * 64),
      };
    case 'right':
      return {
        x: pageBounds.width - KIT_SIDE_ANCHOR_INSET,
        y: Math.min(pageBounds.height - KIT_WORK_BOTTOM_PAD - 12, KIT_WORK_TOP + 36 + index * 64),
      };
    case 'top':
      return {
        x: Math.min(pageBounds.width - 72, 140 + index * 110),
        y: KIT_WORK_TOP + 12,
      };
    case 'bottom':
      return {
        x: Math.min(pageBounds.width - 72, 140 + index * 110),
        y: pageBounds.height - KIT_WORK_BOTTOM_PAD,
      };
  }
}

export function collectParentNodeIncidences(
  diagram: Diagram,
  nodeId: NodeId,
): Array<{ end: End; isFrom: boolean; side: Side; conceptId: ConceptId | null }> {
  const result: Array<{ end: End; isFrom: boolean; side: Side; conceptId: ConceptId | null }> = [];
  for (const rel of diagram.relations) {
    const conceptId = rel.kind === 'segment' || rel.kind === 'dataFlow' ? rel.concept : null;
    if ('node' in rel.from.at && rel.from.at.node === nodeId) {
      result.push({ end: rel.from, isFrom: true, side: rel.from.at.side, conceptId });
    }
    if ('node' in rel.to.at && rel.to.at.node === nodeId) {
      result.push({ end: rel.to, isFrom: false, side: rel.to.at.side, conceptId });
    }
  }
  return result;
}

export function isPolicyAllowedForNode(parentNode: Node, policy: Decomposition['policy']): boolean {
  if (parentNode.kind === 'activity') {
    return policy === 'icom' || policy === 'toDfd' || policy === 'toIdef3';
  }
  if (parentNode.kind === 'process') {
    return policy === 'balance';
  }
  if (parentNode.kind === 'uow') {
    return policy === 'scenario';
  }
  return false;
}

export function promoteBoundariesToAuthored(
  model: ProcessModel,
  diagramId: DiagramId,
  boundaryIds: ReadonlySet<string>,
): ProcessModel {
  if (boundaryIds.size === 0) return model;
  const dIdx = model.diagrams.findIndex((d) => d.id === diagramId);
  const diagram = model.diagrams[dIdx];
  if (!diagram) return model;

  let changed = false;
  const nextBoundaries = diagram.boundaries.map((b) => {
    if (boundaryIds.has(b.id) && b.origin === 'generated') {
      changed = true;
      return { ...b, origin: 'authored' as const };
    }
    return b;
  });
  if (!changed) return model;

  const nextDiagrams = [...model.diagrams];
  nextDiagrams[dIdx] = { ...diagram, boundaries: nextBoundaries };
  return { ...model, diagrams: nextDiagrams };
}

export function applyParentEndAddition(
  model: ProcessModel,
  presentation: ProjectDocument['presentation'],
  decIndex: number,
  parentEnd: End,
  side: Side,
  isFrom: boolean,
  conceptId: ConceptId | null,
  allocations: Map<string, ProjectionIds>,
  usedKeys: Set<string>,
  touched: Set<EntityId>,
  affectedDiagrams: Set<DiagramId>,
): Result<{ model: ProcessModel; presentation: ProjectDocument['presentation'] }, EditError> {
  const dec = model.decompositions[decIndex];
  if (!dec) return err({ code: 'missing' });

  if (dec.policy === 'scenario' || parentEnd.tunnelBelow) {
    return ok({ model, presentation });
  }

  const key = `${dec.id}::${parentEnd.id}`;
  const alloc = allocations.get(key);
  if (!alloc || !alloc.binding) {
    return err({ code: 'invalidStructure' });
  }
  usedKeys.add(key);

  const role = resolveProjectionRole(dec.policy, side, isFrom);

  if (dec.policy === 'icom') {
    if (!alloc.boundary || !conceptId) {
      return err({ code: 'invalidStructure' });
    }
    const childDiagramIdx = model.diagrams.findIndex((d) => d.id === dec.child);
    const childDiagram = model.diagrams[childDiagramIdx];
    if (!childDiagram) return err({ code: 'missing' });

    const sameSideCount = childDiagram.boundaries.filter((b) => b.side === side).length;
    const newBoundary: Boundary = {
      id: alloc.boundary,
      side,
      order: parentEnd.order,
      concept: conceptId,
      origin: 'generated',
    };
    const newBinding: BoundaryBinding = {
      id: alloc.binding,
      role,
      order: parentEnd.order,
      state: 'bound',
      parent: parentEnd.id,
      targets: [{ boundary: alloc.boundary }],
    };

    const nextDiagrams = [...model.diagrams];
    nextDiagrams[childDiagramIdx] = {
      ...childDiagram,
      boundaries: [...childDiagram.boundaries, newBoundary],
    };
    const nextDecs = [...model.decompositions];
    nextDecs[decIndex] = {
      ...dec,
      bindings: [...dec.bindings, newBinding],
    };

    const pageBounds = presentation.pages[dec.child]?.bounds ?? KIT_DEFAULT_PAGE;
    const nextPresentation: ProjectDocument['presentation'] = {
      ...presentation,
      anchors: {
        ...presentation.anchors,
        [alloc.boundary]: defaultBoundaryAnchor(side, sameSideCount, pageBounds),
      },
    };

    touched.add(alloc.boundary);
    touched.add(alloc.binding);
    affectedDiagrams.add(dec.child);

    return ok({
      model: { ...model, diagrams: nextDiagrams, decompositions: nextDecs },
      presentation: nextPresentation,
    });
  }

  const pendingBinding: BoundaryBinding = {
    id: alloc.binding,
    role,
    order: parentEnd.order,
    state: 'pending',
    parent: parentEnd.id,
    targets: [],
  };
  const nextDecs = [...model.decompositions];
  nextDecs[decIndex] = {
    ...dec,
    bindings: [...dec.bindings, pendingBinding],
  };
  touched.add(alloc.binding);
  affectedDiagrams.add(dec.child);

  return ok({ model: { ...model, decompositions: nextDecs }, presentation });
}

export function reconcileSameParentEndUpdate(
  model: ProcessModel,
  presentation: ProjectDocument['presentation'],
  parentNodeId: NodeId,
  params: {
    readonly endId: EndId;
    readonly isFrom: boolean;
    readonly oldSide: Side;
    readonly newSide: Side;
    readonly oldOrder: number;
    readonly newOrder: number;
    readonly oldConceptId: ConceptId | null;
    readonly newConceptId: ConceptId | null;
  },
  touched: Set<EntityId>,
  affectedDiagrams: Set<DiagramId>,
): { model: ProcessModel; presentation: ProjectDocument['presentation'] } {
  const decIdx = model.decompositions.findIndex((d) => d.parentNode === parentNodeId);
  if (decIdx === -1) return { model, presentation };

  const dec = model.decompositions[decIdx]!;
  const nextRole = resolveProjectionRole(dec.policy, params.newSide, params.isFrom);
  let nextModel = model;
  let nextPres = presentation;

  const childDiagramIdx = nextModel.diagrams.findIndex((d) => d.id === dec.child);
  const childDiagram = nextModel.diagrams[childDiagramIdx];
  if (!childDiagram) return { model, presentation };

  const updatedBoundaries = [...childDiagram.boundaries];
  const nextAnchors = { ...nextPres.anchors };
  let childBoundariesChanged = false;
  let anchorsChanged = false;

  const nextBindings = dec.bindings.map((binding) => {
    if (binding.state === 'orphan' || binding.parent !== params.endId) {
      return binding;
    }

    if (binding.state === 'excluded') {
      touched.add(binding.id);
      affectedDiagrams.add(dec.child);
      return { ...binding, role: nextRole, order: params.newOrder };
    }

    if (dec.policy === 'icom') {
      let diverged = false;
      for (const target of binding.targets) {
        if (!('boundary' in target)) continue;
        const bIdx = updatedBoundaries.findIndex((b) => b.id === target.boundary);
        const boundary = updatedBoundaries[bIdx];
        if (!boundary) continue;

        let nextSide = boundary.side;
        let nextOrder = boundary.order;
        let nextConcept = boundary.concept;

        if (boundary.side === params.oldSide) {
          nextSide = params.newSide;
        } else if (boundary.side !== params.newSide) {
          diverged = true;
        }

        if (boundary.order === params.oldOrder) {
          nextOrder = params.newOrder;
        } else if (boundary.order !== params.newOrder) {
          diverged = true;
        }

        if (params.newConceptId) {
          if (params.oldConceptId && boundary.concept === params.oldConceptId) {
            nextConcept = params.newConceptId;
          } else if (boundary.concept !== params.newConceptId) {
            diverged = true;
          }
        }

        if (
          nextSide !== boundary.side ||
          nextOrder !== boundary.order ||
          nextConcept !== boundary.concept
        ) {
          updatedBoundaries[bIdx] = {
            ...boundary,
            side: nextSide,
            order: nextOrder,
            concept: nextConcept,
          };
          childBoundariesChanged = true;
          touched.add(boundary.id);
          if (nextSide !== boundary.side) {
            const sideIdx = updatedBoundaries.filter((b, i) => i < bIdx && b.side === nextSide).length;
            const pageBounds = nextPres.pages[dec.child]?.bounds ?? KIT_DEFAULT_PAGE;
            nextAnchors[boundary.id] = defaultBoundaryAnchor(nextSide, sideIdx, pageBounds);
            anchorsChanged = true;
          }
        }
      }

      touched.add(binding.id);
      affectedDiagrams.add(dec.child);
      return {
        ...binding,
        role: nextRole,
        order: params.newOrder,
        state: diverged ? ('pending' as const) : binding.state,
      };
    }

    // Hybrid (toDfd / toIdef3) or DFD balance: reopen accepted binding on role/concept change
    const conceptChanged = params.oldConceptId !== params.newConceptId;
    const roleChanged = nextRole !== binding.role;
    const shouldReopen =
      (dec.policy === 'toDfd' || dec.policy === 'toIdef3') &&
      binding.state === 'bound' &&
      (conceptChanged || roleChanged);

    touched.add(binding.id);
    affectedDiagrams.add(dec.child);
    return {
      ...binding,
      role: nextRole,
      order: params.newOrder,
      state: shouldReopen ? ('pending' as const) : binding.state,
    };
  });

  if (childBoundariesChanged) {
    const nextDiagrams = [...nextModel.diagrams];
    nextDiagrams[childDiagramIdx] = { ...childDiagram, boundaries: updatedBoundaries };
    nextModel = { ...nextModel, diagrams: nextDiagrams };
  }
  if (anchorsChanged) {
    nextPres = { ...nextPres, anchors: nextAnchors };
  }

  const nextDecs = [...nextModel.decompositions];
  nextDecs[decIdx] = { ...dec, bindings: nextBindings };
  nextModel = { ...nextModel, decompositions: nextDecs };

  return { model: nextModel, presentation: nextPres };
}

export function reconcileParentEndRemoval(
  model: ProcessModel,
  presentation: ProjectDocument['presentation'],
  parentEndId: EndId,
  touched: Set<EntityId>,
  affectedDiagrams: Set<DiagramId>,
): { model: ProcessModel; presentation: ProjectDocument['presentation'] } {
  let nextModel = model;
  let nextPres = presentation;

  const boundariesToRemoveByDiagram = new Map<DiagramId, Set<string>>();

  const nextDecompositions = nextModel.decompositions.map((dec) => {
    const nextBindings: BoundaryBinding[] = [];
    for (const binding of dec.bindings) {
      if (binding.state === 'orphan' || binding.parent !== parentEndId) {
        nextBindings.push(binding);
        continue;
      }

      if (binding.state === 'excluded') {
        touched.add(binding.id);
        affectedDiagrams.add(dec.child);
        continue;
      }

      const childDiagram = nextModel.diagrams.find((d) => d.id === dec.child);
      if (!childDiagram) {
        nextBindings.push(binding);
        continue;
      }

      const survivingTargets = binding.targets.filter((target) => {
        if ('node' in target) return true;
        const boundary = childDiagram.boundaries.find((b) => b.id === target.boundary);
        if (!boundary) return false;
        const isUsed = childDiagram.relations.some(
          (r) =>
            ('boundary' in r.from.at && r.from.at.boundary === boundary.id) ||
            ('boundary' in r.to.at && r.to.at.boundary === boundary.id),
        );
        if (boundary.origin === 'generated' && !isUsed) {
          const set = boundariesToRemoveByDiagram.get(dec.child) ?? new Set<string>();
          set.add(boundary.id);
          boundariesToRemoveByDiagram.set(dec.child, set);
          touched.add(boundary.id);
          return false;
        }
        return true;
      });

      if (survivingTargets.length > 0) {
        nextBindings.push({
          id: binding.id,
          role: binding.role,
          order: binding.order,
          state: 'orphan',
          formerEnd: parentEndId,
          targets: survivingTargets,
        });
        touched.add(binding.id);
        affectedDiagrams.add(dec.child);
      } else {
        touched.add(binding.id);
        affectedDiagrams.add(dec.child);
      }
    }
    return { ...dec, bindings: nextBindings };
  });

  if (boundariesToRemoveByDiagram.size > 0) {
    const nextAnchors = { ...nextPres.anchors };
    const nextStyles = { ...nextPres.styles };
    const nextDiagrams = nextModel.diagrams.map((diagram) => {
      const toRemove = boundariesToRemoveByDiagram.get(diagram.id);
      if (!toRemove) return diagram;
      for (const bId of toRemove) {
        delete nextAnchors[bId as keyof typeof nextAnchors];
        delete nextStyles[bId as keyof typeof nextStyles];
      }
      return {
        ...diagram,
        boundaries: diagram.boundaries.filter((b) => !toRemove.has(b.id)),
      };
    });
    nextModel = { ...nextModel, diagrams: nextDiagrams, decompositions: nextDecompositions };
    nextPres = { ...nextPres, anchors: nextAnchors, styles: nextStyles };
  } else {
    nextModel = { ...nextModel, decompositions: nextDecompositions };
  }

  return { model: nextModel, presentation: nextPres };
}
