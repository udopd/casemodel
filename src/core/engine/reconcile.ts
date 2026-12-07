import { defaultBoundaryAnchor } from '../layout/kit-frame';
import type { ProjectionIds } from '../schema/commands/actions';
import type {
  BoundaryId,
  ConceptId,
  DiagramId,
  EndId,
  EntityId,
  NodeId,
} from '../schema/common/ids';
import type { Side, UInt } from '../schema/common/primitives';
import type {
  BindingRole,
  BoundaryBinding,
  Decomposition,
} from '../schema/process/decomposition';
import type { Boundary, Diagram, End } from '../schema/process/diagram';
import type { ProcessModel } from '../schema/process/document';
import type { Presentation } from '../schema/presentation';

const SIDE_TO_ROLE: Record<Side, 'I' | 'C' | 'O' | 'M'> = {
  left: 'I',
  top: 'C',
  right: 'O',
  bottom: 'M',
};

const ROLE_TO_SIDE: Record<BindingRole, Side> = {
  I: 'left',
  C: 'top',
  O: 'right',
  M: 'bottom',
  in: 'left',
  out: 'right',
};

interface ParentIncidence {
  end: End;
  role: BindingRole;
  side: Side;
  concept: ConceptId;
  order: UInt;
  suppressed: boolean;
}

function collectParentIncidences(
  parentDiagram: Diagram,
  parentNode: NodeId,
): ParentIncidence[] {
  const list: ParentIncidence[] = [];
  for (const rel of parentDiagram.relations) {
    if (rel.kind === 'segment') {
      if ('node' in rel.from.at && rel.from.at.node === parentNode) {
        list.push({
          end: rel.from,
          role: SIDE_TO_ROLE[rel.from.at.side],
          side: rel.from.at.side,
          concept: rel.concept,
          order: rel.from.order,
          suppressed: Boolean(rel.from.tunnelBelow),
        });
      }
      if ('node' in rel.to.at && rel.to.at.node === parentNode) {
        list.push({
          end: rel.to,
          role: SIDE_TO_ROLE[rel.to.at.side],
          side: rel.to.at.side,
          concept: rel.concept,
          order: rel.to.order,
          suppressed: Boolean(rel.to.tunnelBelow),
        });
      }
    } else if (rel.kind === 'dataFlow') {
      if ('node' in rel.from.at && rel.from.at.node === parentNode) {
        list.push({
          end: rel.from,
          role: 'out',
          side: 'right',
          concept: rel.concept,
          order: rel.from.order,
          suppressed: Boolean(rel.from.tunnelBelow),
        });
      }
      if ('node' in rel.to.at && rel.to.at.node === parentNode) {
        list.push({
          end: rel.to,
          role: 'in',
          side: 'left',
          concept: rel.concept,
          order: rel.to.order,
          suppressed: Boolean(rel.to.tunnelBelow),
        });
      }
    }
  }
  list.sort((a, b) =>
    a.order !== b.order ? a.order - b.order : a.end.id.localeCompare(b.end.id),
  );
  return list;
}

function isBoundaryUsed(childDiagram: Diagram, boundaryId: BoundaryId): boolean {
  return childDiagram.relations.some(
    (r) =>
      ('boundary' in r.from.at && r.from.at.boundary === boundaryId) ||
      ('boundary' in r.to.at && r.to.at.boundary === boundaryId),
  );
}

export function reconcileHierarchy(
  model: ProcessModel,
  presentation: Presentation,
  projections: ProjectionIds[],
  touched: Set<EntityId>,
  diagramsTouched: Set<DiagramId>,
): { ok: true; model: ProcessModel; presentation: Presentation } | { ok: false } {
  const nextModel: ProcessModel = structuredClone(model);
  const nextPres: Presentation = structuredClone(presentation);

  const diagramMap = new Map<DiagramId, Diagram>();
  const nodeDiagramMap = new Map<NodeId, DiagramId>();
  for (const d of nextModel.diagrams) {
    diagramMap.set(d.id, d);
    for (const n of d.nodes) {
      nodeDiagramMap.set(n.id, d.id);
    }
  }

  const decompByParentDiagram = new Map<DiagramId, Decomposition[]>();
  for (const dec of nextModel.decompositions) {
    const pDiag = nodeDiagramMap.get(dec.parentNode);
    if (!pDiag) continue;
    const arr = decompByParentDiagram.get(pDiag) ?? [];
    arr.push(dec);
    decompByParentDiagram.set(pDiag, arr);
  }

  const projMap = new Map<string, ProjectionIds>();
  const usedProj = new Set<string>();
  for (const p of projections) {
    const k = `${p.decomposition}::${p.parentEnd}`;
    if (projMap.has(k)) return { ok: false };
    projMap.set(k, p);
  }

  const queue: DiagramId[] = [nextModel.root];
  const visited = new Set<DiagramId>();

  while (queue.length > 0) {
    const dId = queue.shift()!;
    if (visited.has(dId)) continue;
    visited.add(dId);

    const parentDiag = diagramMap.get(dId);
    if (!parentDiag) continue;

    const childDecomps = decompByParentDiagram.get(dId) ?? [];
    for (const dec of childDecomps) {
      queue.push(dec.child);
      if (dec.policy === 'scenario') continue;

      const childDiag = diagramMap.get(dec.child);
      if (!childDiag) continue;

      const incidences = collectParentIncidences(parentDiag, dec.parentNode);
      const incByEnd = new Map<EndId, ParentIncidence>();
      for (const inc of incidences) incByEnd.set(inc.end.id, inc);

      const newBindings: BoundaryBinding[] = [];
      const handledEnds = new Set<EndId>();

      // Reconcile existing bindings
      for (const b of dec.bindings) {
        if (b.state === 'orphan') {
          newBindings.push(b);
          continue;
        }
        const inc = incByEnd.get(b.parent);
        handledEnds.add(b.parent);

        if (!inc) {
          // Parent end was deleted
          if (b.state === 'excluded' || b.targets.length === 0) {
            touched.add(b.id);
            diagramsTouched.add(childDiag.id);
            continue;
          }
          // Check if targets are purely unused generated boundaries
          const keptTargets = b.targets.filter((t) => {
            if (!('boundary' in t)) return true;
            const bnd = childDiag.boundaries.find((x) => x.id === t.boundary);
            if (!bnd) return false;
            if (bnd.origin === 'generated' && !isBoundaryUsed(childDiag, bnd.id)) {
              childDiag.boundaries = childDiag.boundaries.filter((x) => x.id !== bnd.id);
              delete nextPres.anchors[bnd.id];
              touched.add(bnd.id);
              return false;
            }
            return true;
          });
          if (keptTargets.length > 0) {
            newBindings.push({
              id: b.id,
              role: b.role,
              order: b.order,
              state: 'orphan',
              formerEnd: b.parent,
              targets: keptTargets,
            });
            touched.add(b.id);
            diagramsTouched.add(childDiag.id);
          }
          continue;
        }

        if (inc.suppressed) {
          // tunnelBelow enabled on parent end
          if (b.state === 'excluded' || b.targets.length === 0) {
            touched.add(b.id);
            diagramsTouched.add(childDiag.id);
            continue;
          }
          const keptTargets = b.targets.filter((t) => {
            if (!('boundary' in t)) return true;
            const bnd = childDiag.boundaries.find((x) => x.id === t.boundary);
            if (!bnd) return false;
            if (bnd.origin === 'generated' && !isBoundaryUsed(childDiag, bnd.id)) {
              childDiag.boundaries = childDiag.boundaries.filter((x) => x.id !== bnd.id);
              delete nextPres.anchors[bnd.id];
              touched.add(bnd.id);
              return false;
            }
            return true;
          });
          if (keptTargets.length > 0) {
            newBindings.push({
              id: b.id,
              role: inc.role,
              order: inc.order,
              state: 'pending',
              parent: b.parent,
              targets: keptTargets,
            });
            touched.add(b.id);
            diagramsTouched.add(childDiag.id);
          }
          continue;
        }

        if (b.state === 'excluded') {
          newBindings.push({
            ...b,
            role: inc.role,
            order: inc.order,
          });
          continue;
        }

        // Active bound or pending binding
        if (dec.policy === 'icom' || dec.policy === 'balance') {
          let divergent = false;
          for (const t of b.targets) {
            if (!('boundary' in t)) continue;
            const bndIdx = childDiag.boundaries.findIndex((x) => x.id === t.boundary);
            if (bndIdx < 0) continue;
            const bnd = childDiag.boundaries[bndIdx]!;
            if (bnd.tunnelAbove) continue;

            if (bnd.origin === 'generated') {
              if (
                bnd.side !== inc.side ||
                bnd.order !== inc.order ||
                bnd.concept !== inc.concept
              ) {
                childDiag.boundaries[bndIdx] = {
                  ...bnd,
                  side: inc.side,
                  order: inc.order,
                  concept: inc.concept,
                };
                touched.add(bnd.id);
                diagramsTouched.add(childDiag.id);
              }
            } else {
              // authored boundary: preserve user fields; mark pending if role/concept disagrees
              if (bnd.side !== inc.side || bnd.concept !== inc.concept) {
                divergent = true;
              }
            }
          }
          newBindings.push({
            id: b.id,
            role: inc.role,
            order: inc.order,
            state: divergent ? 'pending' : b.state,
            parent: b.parent,
            targets: b.targets,
          });
        } else {
          // Hybrid toDfd / toIdef3
          const roleChanged = b.role !== inc.role;
          newBindings.push({
            id: b.id,
            role: inc.role,
            order: inc.order,
            state: roleChanged && b.state === 'bound' ? 'pending' : b.state,
            parent: b.parent,
            targets: b.targets,
          });
        }
      }

      // Create new bindings for newly added unsuppressed parent ends
      for (const inc of incidences) {
        if (inc.suppressed || handledEnds.has(inc.end.id)) continue;
        const k = `${dec.id}::${inc.end.id}`;
        const alloc = projMap.get(k);
        if (!alloc || !alloc.binding) return { ok: false };
        usedProj.add(k);

        if (dec.policy === 'icom' || dec.policy === 'balance') {
          if (!alloc.boundary) return { ok: false };
          const targetSide = ROLE_TO_SIDE[inc.role];
          const sameSideCount = childDiag.boundaries.filter((x) => x.side === targetSide).length;
          const newBnd: Boundary = {
            id: alloc.boundary,
            side: targetSide,
            order: inc.order,
            concept: inc.concept,
            origin: 'generated',
          };
          childDiag.boundaries.push(newBnd);
          nextPres.anchors[newBnd.id] = defaultBoundaryAnchor(
            targetSide,
            sameSideCount,
            sameSideCount + 1,
          );
          newBindings.push({
            id: alloc.binding,
            role: inc.role,
            order: inc.order,
            state: 'bound',
            parent: inc.end.id,
            targets: [{ boundary: newBnd.id }],
          });
          touched.add(newBnd.id);
          touched.add(alloc.binding);
          diagramsTouched.add(childDiag.id);
        } else {
          // Hybrid toDfd / toIdef3 starts pending with 0 targets
          newBindings.push({
            id: alloc.binding,
            role: inc.role,
            order: inc.order,
            state: 'pending',
            parent: inc.end.id,
            targets: [],
          });
          touched.add(alloc.binding);
          diagramsTouched.add(childDiag.id);
        }
      }

      dec.bindings = newBindings;
    }
  }

  // Ensure no surplus unused projections were supplied
  if (usedProj.size !== projMap.size) {
    return { ok: false };
  }

  return { ok: true, model: nextModel, presentation: nextPres };
}

/**
 * Helper used by the application layer to discover which (decomposition, parentEnd) pairs
 * require fresh BindingId/BoundaryId allocations before calling applyEdit.
 */
export function computeNeededProjections(
  model: ProcessModel,
  diagramId: DiagramId,
  candidateEndIds?: { parentNode: NodeId; endId: EndId }[],
): { decomposition: Decomposition['id']; parentEnd: EndId; needsBoundary: boolean }[] {
  const needed: { decomposition: Decomposition['id']; parentEnd: EndId; needsBoundary: boolean }[] = [];
  const diag = model.diagrams.find((d) => d.id === diagramId);
  if (!diag) return needed;

  for (const dec of model.decompositions) {
    if (dec.policy === 'scenario') continue;
    const isChildOfDiag = diag.nodes.some((n) => n.id === dec.parentNode);
    if (!isChildOfDiag) continue;

    const existingParents = new Set(
      dec.bindings
        .filter((b) => b.state !== 'orphan')
        .map((b) => (b as { parent: EndId }).parent),
    );
    const inc = collectParentIncidences(diag, dec.parentNode);
    for (const item of inc) {
      if (!item.suppressed && !existingParents.has(item.end.id)) {
        needed.push({
          decomposition: dec.id,
          parentEnd: item.end.id,
          needsBoundary: dec.policy === 'icom' || dec.policy === 'balance',
        });
      }
    }
    if (candidateEndIds) {
      for (const cand of candidateEndIds) {
        if (cand.parentNode === dec.parentNode && !existingParents.has(cand.endId)) {
          if (!needed.some((n) => n.decomposition === dec.id && n.parentEnd === cand.endId)) {
            needed.push({
              decomposition: dec.id,
              parentEnd: cand.endId,
              needsBoundary: dec.policy === 'icom' || dec.policy === 'balance',
            });
          }
        }
      }
    }
  }

  return needed;
}
