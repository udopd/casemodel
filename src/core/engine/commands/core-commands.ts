import { createDefaultPagePresentation } from '../../layout/kit-frame';
import { err, ok, type Result } from '../../ports/result';
import type { Action, Change, Edit, EditError } from '../../schema/commands/actions';
import {
  asEntityId,
  type BoundaryId,
  type ConceptId,
  type DecompositionId,
  type DiagramId,
  type EndId,
  type EntityId,
  type NodeId,
  type RelationId,
  type VertexId,
} from '../../schema/common/ids';
import type { BoundaryBinding, DecompositionPolicy } from '../../schema/process/decomposition';
import type { Diagram, Endpoint, Node } from '../../schema/process/diagram';
import type { ProcessModel } from '../../schema/process/document';
import type { ProjectDocument } from '../../schema/project';
import { reconcileHierarchy } from '../reconcile';

function notationForPolicy(policy: DecompositionPolicy): Diagram['notation'] {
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

export function promoteBoundaryIfNeeded(
  diagram: Diagram,
  ep: Endpoint,
  touched: Set<EntityId>,
): void {
  if (!('boundary' in ep)) return;
  const idx = diagram.boundaries.findIndex((b) => b.id === ep.boundary);
  if (idx >= 0 && diagram.boundaries[idx]!.origin === 'generated') {
    diagram.boundaries[idx] = { ...diagram.boundaries[idx]!, origin: 'authored' };
    touched.add(ep.boundary);
  }
}

export function applyCoreAction(
  doc: ProjectDocument,
  edit: Edit,
  action: Extract<
    Action,
    | { kind: 'createNode' }
    | { kind: 'connect' }
    | { kind: 'reconnect' }
    | { kind: 'moveNodes' }
    | { kind: 'decompose' }
    | { kind: 'deleteSelection' }
    | { kind: 'deleteConcept' }
  >,
): Result<Change | 'unchanged', EditError> {
  const next: ProjectDocument = structuredClone(doc);
  const model: ProcessModel = next.models[0];
  const touched = new Set<EntityId>();
  const diagramsTouched = new Set<DiagramId>();

  const findDiagram = (id: DiagramId): Diagram | undefined =>
    model.diagrams.find((d) => d.id === id);

  switch (action.kind) {
    case 'createNode': {
      const diag = findDiagram(action.diagram);
      if (!diag) return err({ code: 'missing' });
      for (const c of action.newConcepts) {
        if (!model.dictionary.some((x) => x.id === c.id)) {
          model.dictionary.push(c);
          touched.add(c.id);
        }
      }
      diag.nodes.push(action.node);
      next.presentation.nodes[action.node.id] = {
        bounds: action.bounds,
        pinned: false,
      };
      touched.add(action.node.id);
      diagramsTouched.add(diag.id);
      break;
    }

    case 'connect': {
      const diag = findDiagram(action.diagram);
      if (!diag) return err({ code: 'missing' });
      for (const c of action.newConcepts) {
        if (!model.dictionary.some((x) => x.id === c.id)) {
          model.dictionary.push(c);
          touched.add(c.id);
        }
      }
      for (const net of action.newNetworks) {
        if (!diag.networks.some((n) => n.id === net.id)) {
          diag.networks.push(net);
          touched.add(net.id);
        }
      }
      for (const b of action.newBoundaries ?? []) {
        if (!diag.boundaries.some((x) => x.id === b.boundary.id)) {
          diag.boundaries.push(b.boundary);
          next.presentation.anchors[b.boundary.id] = b.anchor;
          touched.add(b.boundary.id);
        }
      }
      diag.relations.push(action.relation);
      if (action.endOffsets) {
        for (const [endId, off] of Object.entries(action.endOffsets)) {
          if (typeof off === 'number' && Number.isFinite(off)) {
            next.presentation.endOffsets[endId as EndId] = Math.min(0.92, Math.max(0.08, off));
          }
        }
      }
      promoteBoundaryIfNeeded(diag, action.relation.from.at, touched);
      promoteBoundaryIfNeeded(diag, action.relation.to.at, touched);
      touched.add(action.relation.id);
      diagramsTouched.add(diag.id);
      break;
    }

    case 'reconnect': {
      const diag = findDiagram(action.diagram);
      if (!diag) return err({ code: 'missing' });
      let found = false;
      for (const rel of diag.relations) {
        if (rel.from.id === action.end) {
          rel.from = { ...rel.from, at: action.at, order: action.order };
          found = true;
          touched.add(rel.id);
          break;
        }
        if (rel.to.id === action.end) {
          rel.to = { ...rel.to, at: action.at, order: action.order };
          found = true;
          touched.add(rel.id);
          break;
        }
      }
      if (!found) return err({ code: 'missing' });
      promoteBoundaryIfNeeded(diag, action.at, touched);
      diagramsTouched.add(diag.id);
      break;
    }

    case 'moveNodes': {
      const diag = findDiagram(action.diagram);
      if (!diag) return err({ code: 'missing' });
      let changed = false;
      for (const [nId, rect] of Object.entries(action.bounds) as [NodeId, typeof action.bounds[NodeId]][]) {
        const nodeExists = diag.nodes.some((n) => n.id === nId);
        if (!nodeExists) return err({ code: 'missing' });
        const prev = next.presentation.nodes[nId];
        if (
          !prev ||
          prev.bounds.x !== rect.x ||
          prev.bounds.y !== rect.y ||
          prev.bounds.width !== rect.width ||
          prev.bounds.height !== rect.height
        ) {
          next.presentation.nodes[nId] = {
            bounds: rect,
            pinned: action.pinMoved ?? prev?.pinned ?? false,
          };
          touched.add(nId);
          changed = true;
        }
      }
      if (!changed) return ok('unchanged');
      diagramsTouched.add(diag.id);
      break;
    }

    case 'decompose': {
      const parentDiag = model.diagrams.find((d) =>
        d.nodes.some((n) => n.id === action.parentNode),
      );
      if (!parentDiag) return err({ code: 'missing' });
      const parentNode = parentDiag.nodes.find((n) => n.id === action.parentNode);
      if (!parentNode) return err({ code: 'missing' });
      if (model.decompositions.some((dec) => dec.parentNode === action.parentNode)) {
        return err({ code: 'conflict' });
      }
      const childNotation = notationForPolicy(action.policy);
      if (parentNode.kind === 'activity') {
        // IDEF0 activity can decompose to IDEF0, DFD, or IDEF3
      } else if (parentNode.kind === 'process' && childNotation !== 'DFD') {
        return err({ code: 'invalidStructure' });
      } else if (parentNode.kind === 'uow' && childNotation !== 'IDEF3') {
        return err({ code: 'invalidStructure' });
      } else if (parentNode.kind !== 'process' && parentNode.kind !== 'uow') {
        return err({ code: 'invalidStructure' });
      }

      const initialNodes: Node[] = [];
      for (const item of action.initialNodes ?? []) {
        initialNodes.push(item.node);
        next.presentation.nodes[item.node.id] = {
          bounds: item.bounds,
          pinned: false,
        };
        touched.add(item.node.id);
      }

      const childDiag: Diagram = {
        id: action.child,
        notation: childNotation,
        title: action.title,
        nodes: initialNodes,
        relations: [],
        boundaries: [],
        networks: [],
      };
      model.diagrams.push(childDiag);
      model.decompositions.push({
        id: action.decomposition,
        parentNode: action.parentNode,
        child: action.child,
        policy: action.policy,
        bindings: [],
      });
      next.presentation.pages[childDiag.id] = createDefaultPagePresentation(
        action.title,
        '',
        model.author,
        edit.issuedAt.slice(0, 10),
        model.title,
      );
      touched.add(action.decomposition);
      touched.add(action.child);
      diagramsTouched.add(parentDiag.id);
      diagramsTouched.add(childDiag.id);
      break;
    }

    case 'deleteSelection': {
      const diag = findDiagram(action.diagram);
      if (!diag) return err({ code: 'missing' });

      const delNodes = new Set<NodeId>();
      const delRels = new Set<RelationId>();
      const delBoundaries = new Set<BoundaryId>();
      const delVertices = new Set<VertexId>();
      const delDecomps = new Set<DecompositionId>();

      for (const t of action.targets) {
        if ('node' in t) {
          if (!diag.nodes.some((n) => n.id === t.node)) return err({ code: 'missing' });
          delNodes.add(t.node);
        } else if ('relation' in t) {
          if (!diag.relations.some((r) => r.id === t.relation)) return err({ code: 'missing' });
          delRels.add(t.relation);
        } else if ('boundary' in t) {
          if (!diag.boundaries.some((b) => b.id === t.boundary)) return err({ code: 'missing' });
          delBoundaries.add(t.boundary);
        } else if ('vertex' in t) {
          const hasV = diag.networks.some((net) => net.vertices.some((v) => v.id === t.vertex));
          if (!hasV) return err({ code: 'missing' });
          delVertices.add(t.vertex);
        } else if ('decomposition' in t) {
          const dec = model.decompositions.find((d) => d.id === t.decomposition);
          if (!dec || !diag.nodes.some((n) => n.id === dec.parentNode)) {
            return err({ code: 'missing' });
          }
          delDecomps.add(t.decomposition);
        }
      }

      // Check children when restrict vs cascade
      const decompToCascade = new Set<DecompositionId>(delDecomps);
      for (const dec of model.decompositions) {
        if (delNodes.has(dec.parentNode)) {
          decompToCascade.add(dec.id);
        }
      }
      if (action.descendants === 'restrict' && decompToCascade.size > 0) {
        return err({ code: 'conflict' });
      }

      // Collect entire descendant subtree of diagrams and nodes to delete
      const delDiagrams = new Set<DiagramId>();
      const collectSubtree = (decId: DecompositionId): void => {
        const dec = model.decompositions.find((d) => d.id === decId);
        if (!dec) return;
        delDiagrams.add(dec.child);
        const childDiag = model.diagrams.find((d) => d.id === dec.child);
        if (childDiag) {
          for (const cn of childDiag.nodes) {
            delNodes.add(cn.id);
            const subDec = model.decompositions.find((d) => d.parentNode === cn.id);
            if (subDec) collectSubtree(subDec.id);
          }
        }
      };
      for (const decId of decompToCascade) {
        collectSubtree(decId);
      }

      // Collect all incident relations on deleted nodes/boundaries/vertices in active diagram
      for (const rel of diag.relations) {
        const hitsEndpoint = (ep: Endpoint): boolean => {
          if ('node' in ep) return delNodes.has(ep.node);
          if ('boundary' in ep) return delBoundaries.has(ep.boundary);
          return delVertices.has(ep.vertex);
        };
        if (hitsEndpoint(rel.from.at) || hitsEndpoint(rel.to.at)) {
          delRels.add(rel.id);
        }
      }

      // Remove relations, nodes, boundaries, vertices from active diagram
      diag.relations = diag.relations.filter((r) => {
        if (delRels.has(r.id)) {
          delete next.presentation.relations[r.id];
          delete next.presentation.styles[r.id];
          delete next.presentation.endOffsets[r.from.id];
          delete next.presentation.endOffsets[r.to.id];
          touched.add(r.id);
          return false;
        }
        return true;
      });

      diag.nodes = diag.nodes.filter((n) => {
        if (delNodes.has(n.id)) {
          delete next.presentation.nodes[n.id];
          delete next.presentation.styles[n.id];
          touched.add(n.id);
          return false;
        }
        return true;
      });

      diag.boundaries = diag.boundaries.filter((b) => {
        if (delBoundaries.has(b.id)) {
          delete next.presentation.anchors[b.id];
          delete next.presentation.styles[b.id];
          touched.add(b.id);
          return false;
        }
        return true;
      });

      for (const net of diag.networks) {
        net.vertices = net.vertices.filter((v) => {
          if (delVertices.has(v.id)) {
            delete next.presentation.anchors[v.id];
            delete next.presentation.styles[v.id];
            touched.add(v.id);
            return false;
          }
          return true;
        });
      }
      diag.networks = diag.networks.filter(
        (net) =>
          net.vertices.length > 0 ||
          diag.relations.some((r) => r.kind === 'segment' && r.network === net.id),
      );

      // Remove cascaded decompositions & diagrams + clean their presentation
      model.decompositions = model.decompositions.filter((dec) => {
        if (decompToCascade.has(dec.id) || delDiagrams.has(dec.child)) {
          touched.add(dec.id);
          return false;
        }
        return true;
      });

      model.diagrams = model.diagrams.filter((d) => {
        if (delDiagrams.has(d.id)) {
          for (const n of d.nodes) {
            delete next.presentation.nodes[n.id];
            delete next.presentation.styles[n.id];
          }
          for (const b of d.boundaries) {
            delete next.presentation.anchors[b.id];
            delete next.presentation.styles[b.id];
          }
          for (const net of d.networks) {
            for (const v of net.vertices) delete next.presentation.anchors[v.id];
          }
          for (const r of d.relations) {
            delete next.presentation.relations[r.id];
            delete next.presentation.styles[r.id];
            delete next.presentation.endOffsets[r.from.id];
            delete next.presentation.endOffsets[r.to.id];
          }
          delete next.presentation.pages[d.id];
          touched.add(d.id);
          return false;
        }
        return true;
      });

      // Clean surviving boundary bindings whose child targets were deleted
      for (const dec of model.decompositions) {
        if (dec.child !== diag.id) continue;
        dec.bindings = dec.bindings.flatMap<BoundaryBinding>((b) => {
          if (b.state === 'excluded') return [b];
          const remaining = b.targets.filter((t) => {
            if ('boundary' in t) return !delBoundaries.has(t.boundary);
            if ('node' in t) return !delNodes.has(t.node);
            return true;
          });
          if (remaining.length === b.targets.length) return [b];
          if (b.state === 'orphan') {
            return remaining.length === 0 ? [] : [{ ...b, targets: remaining }];
          }
          return [{ ...b, state: 'pending', targets: remaining }];
        });
      }

      // Mark surviving referents whose targets were deleted as unresolved
      for (const d of model.diagrams) {
        for (let i = 0; i < d.nodes.length; i += 1) {
          const n = d.nodes[i]!;
          if (n.kind !== 'referent') continue;
          if ('node' in n.target && delNodes.has(n.target.node)) {
            d.nodes[i] = { ...n, target: { unresolved: n.target.node } };
            touched.add(n.id);
            diagramsTouched.add(d.id);
          } else if ('diagram' in n.target && delDiagrams.has(n.target.diagram)) {
            d.nodes[i] = { ...n, target: { unresolved: n.target.diagram } };
            touched.add(n.id);
            diagramsTouched.add(d.id);
          }
        }
        if (d.notation === 'FEO' && d.sourceDiagramId && delDiagrams.has(d.sourceDiagramId)) {
          d.sourceDiagramId = model.root;
        }
        if (d.notation === 'NODE_TREE' && d.nodeTreeConfig && delNodes.has(d.nodeTreeConfig.rootNodeId)) {
          const rootAct = model.diagrams.find((x) => x.id === model.root)?.nodes[0];
          if (rootAct) {
            d.nodeTreeConfig = { ...d.nodeTreeConfig, rootNodeId: rootAct.id };
          }
        }
      }

      diagramsTouched.add(diag.id);
      break;
    }

    case 'deleteConcept': {
      const idx = model.dictionary.findIndex((c) => c.id === action.concept);
      if (idx < 0) return err({ code: 'missing' });

      const referrers = new Set<EntityId>();
      for (const c of model.dictionary) {
        if (c.kind === 'flow' && c.parts.includes(action.concept)) {
          referrers.add(asEntityId(c.id));
        }
      }
      for (const d of model.diagrams) {
        for (const n of d.nodes) {
          if ((n.kind === 'external' || n.kind === 'store') && n.concept === action.concept) {
            referrers.add(asEntityId(n.id));
          }
        }
        for (const b of d.boundaries) {
          if (b.concept === action.concept) referrers.add(asEntityId(b.id));
        }
        for (const r of d.relations) {
          if ((r.kind === 'segment' || r.kind === 'dataFlow') && r.concept === action.concept) {
            referrers.add(asEntityId(r.id));
          }
        }
      }
      if (referrers.size > 0) {
        return err({
          code: 'inUse',
          concept: action.concept,
          referrers: Array.from(referrers),
        });
      }
      model.dictionary.splice(idx, 1);
      delete next.presentation.styles[action.concept];
      touched.add(action.concept);
      break;
    }
  }

  // Reconcile parent-child boundaries across hierarchy
  const rec = reconcileHierarchy(
    model,
    next.presentation,
    edit.projections,
    touched,
    diagramsTouched,
  );
  if (!rec.ok) {
    return err({ code: 'invalidStructure' });
  }
  next.models[0] = rec.model;
  next.presentation = rec.presentation;
  next.revision += 1;
  next.meta.updatedAt = edit.issuedAt;

  return ok({
    next,
    touched: Array.from(touched),
    diagrams: Array.from(diagramsTouched),
  });
}

// Re-export unused helper types so strict builds stay clean
export type { ConceptId, EndId };
