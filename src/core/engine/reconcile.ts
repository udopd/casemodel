import {
  err,
  ok,
  type BindingRole,
  type Boundary,
  type BoundaryBinding,
  type ConceptId,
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
  type Result,
  type Side,
  type Decomposition,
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

export function defaultBoundaryAnchor(side: Side, index: number): Point {
  const offset = 120 + index * 70;
  switch (side) {
    case 'left':
      return { x: 40, y: offset };
    case 'top':
      return { x: offset, y: 60 };
    case 'right':
      return { x: 960, y: offset };
    case 'bottom':
      return { x: offset, y: 560 };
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

    const nextPresentation: ProjectDocument['presentation'] = {
      ...presentation,
      anchors: {
        ...presentation.anchors,
        [alloc.boundary]: defaultBoundaryAnchor(side, childDiagram.boundaries.length),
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
