import { childPolicies } from '../../schema/process/decomposition';
import { createDefaultPagePresentation } from '../../layout/kit-frame';
import { err, ok, type Result } from '../../ports/result';
import type { Action, Change, Edit, EditError } from '../../schema/commands/actions';
import {
  asEntityId,
  boundaryIdSchema,
  conceptIdSchema,
  diagramIdSchema,
  endIdSchema,
  networkIdSchema,
  nodeIdSchema,
  relationIdSchema,
  vertexIdSchema,
  type BoundaryId,
  type ConceptId,
  type DiagramId,
  type EndId,
  type EntityId,
  type NetworkId,
  type NodeId,
  type RelationId,
  type VertexId,
} from '../../schema/common/ids';
import type { DecompositionPolicy } from '../../schema/process/decomposition';
import type { Diagram, Endpoint, Node, Relation } from '../../schema/process/diagram';
import type { ProcessModel } from '../../schema/process/document';
import type { ProjectDocument } from '../../schema/project';
import { reconcileHierarchy } from '../reconcile';
import { promoteBoundaryIfNeeded } from './core-commands';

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

type ExtendedAction = Exclude<
  Action,
  | { kind: 'createNode' }
  | { kind: 'connect' }
  | { kind: 'reconnect' }
  | { kind: 'moveNodes' }
  | { kind: 'decompose' }
  | { kind: 'deleteSelection' }
  | { kind: 'deleteConcept' }
>;

export function applyExtendedAction(
  doc: ProjectDocument,
  edit: Edit,
  action: ExtendedAction,
): Result<Change | 'unchanged', EditError> {
  const next: ProjectDocument = structuredClone(doc);
  const model: ProcessModel = next.models[0];
  const touched = new Set<EntityId>();
  const diagramsTouched = new Set<DiagramId>();

  const findDiagram = (id: DiagramId): Diagram | undefined =>
    model.diagrams.find((d) => d.id === id);

  switch (action.kind) {
    case 'updateNode': {
      const diag = findDiagram(action.diagram);
      if (!diag) return err({ code: 'missing' });
      const idx = diag.nodes.findIndex((n) => n.id === action.node);
      if (idx < 0) return err({ code: 'missing' });
      const curr = diag.nodes[idx]!;
      const p = action.patch;

      if (curr.kind === 'activity' || curr.kind === 'process') {
        diag.nodes[idx] = {
          ...curr,
          name: p.name ?? curr.name,
          definition: p.definition !== undefined ? p.definition : curr.definition,
        };
      } else if (curr.kind === 'external' || curr.kind === 'store') {
        diag.nodes[idx] = {
          ...curr,
          concept: p.concept ?? curr.concept,
        };
      } else if (curr.kind === 'uow') {
        diag.nodes[idx] = {
          ...curr,
          name: p.name ?? curr.name,
          context: p.context ?? curr.context,
          elaboration: p.elaboration ?? curr.elaboration,
        };
      } else if (curr.kind === 'junction') {
        diag.nodes[idx] = {
          ...curr,
          op: p.op ?? curr.op,
          intent: p.intent ?? curr.intent,
        };
      } else if (curr.kind === 'referent') {
        diag.nodes[idx] = {
          ...curr,
          name: p.name ?? curr.name,
          referentType: p.referentType ?? curr.referentType,
          target: p.target ?? curr.target,
        };
      } else if (curr.kind === 'objectState') {
        diag.nodes[idx] = {
          ...curr,
          name: p.name ?? curr.name,
          stateCode: p.stateCode ?? curr.stateCode,
          definition: p.definition !== undefined ? p.definition : curr.definition,
        };
      } else if (curr.kind === 'note') {
        diag.nodes[idx] = {
          ...curr,
          text: p.text ?? curr.text,
        };
      }
      touched.add(curr.id);
      diagramsTouched.add(diag.id);
      break;
    }

    case 'updateRelation': {
      const diag = findDiagram(action.diagram);
      if (!diag) return err({ code: 'missing' });
      const idx = diag.relations.findIndex((r) => r.id === action.relation);
      if (idx < 0) return err({ code: 'missing' });
      const rel = diag.relations[idx]!;
      const p = action.patch;

      if (rel.kind === 'segment') {
        diag.relations[idx] = {
          ...rel,
          concept: p.concept ?? rel.concept,
          role: p.role ?? rel.role,
        };
      } else if (rel.kind === 'dataFlow') {
        diag.relations[idx] = {
          ...rel,
          concept: p.concept ?? rel.concept,
          arrowHead: p.arrowHead ?? rel.arrowHead,
        };
      } else {
        diag.relations[idx] = {
          ...rel,
          label: p.label ?? rel.label,
        };
      }

      if (
        p.waypoints !== undefined ||
        p.labelAt !== undefined ||
        p.showSquiggle !== undefined ||
        p.squiggleAnchor !== undefined
      ) {
        const prevRelPres = next.presentation.relations[rel.id] ?? { waypoints: [] };
        next.presentation.relations[rel.id] = {
          waypoints: p.waypoints ?? prevRelPres.waypoints,
          labelAt:
            p.labelAt === null
              ? undefined
              : p.labelAt !== undefined
                ? p.labelAt
                : prevRelPres.labelAt,
          showSquiggle:
            p.showSquiggle !== undefined ? p.showSquiggle : prevRelPres.showSquiggle,
          squiggleAnchor:
            p.squiggleAnchor === null
              ? undefined
              : p.squiggleAnchor !== undefined
                ? p.squiggleAnchor
                : prevRelPres.squiggleAnchor,
        };
      }

      touched.add(rel.id);
      diagramsTouched.add(diag.id);
      break;
    }

    case 'createConcept': {
      if (model.dictionary.some((c) => c.id === action.concept.id)) {
        return err({ code: 'conflict' });
      }
      model.dictionary.push(action.concept);
      touched.add(action.concept.id);
      break;
    }

    case 'updateConcept': {
      const idx = model.dictionary.findIndex((c) => c.id === action.concept);
      if (idx < 0) return err({ code: 'missing' });
      const c = model.dictionary[idx]!;
      if (c.kind === 'flow') {
        model.dictionary[idx] = {
          ...c,
          name: action.patch.name ?? c.name,
          definition: action.patch.definition ?? c.definition,
          parts: action.patch.parts ?? c.parts,
        };
      } else {
        model.dictionary[idx] = {
          ...c,
          name: action.patch.name ?? c.name,
          definition: action.patch.definition ?? c.definition,
        };
      }
      touched.add(c.id);
      break;
    }

    case 'updateDiagram': {
      const diag = findDiagram(action.diagram);
      if (!diag) return err({ code: 'missing' });
      if (action.patch.title !== undefined) {
        diag.title = action.patch.title;
      }
      if (action.patch.nodeTreeConfig !== undefined && diag.notation === 'NODE_TREE') {
        diag.nodeTreeConfig = action.patch.nodeTreeConfig;
      }
      const prevPage =
        next.presentation.pages[diag.id] ??
        createDefaultPagePresentation(
          diag.title,
          '',
          model.author,
          edit.issuedAt.slice(0, 10),
          model.title,
        );
      next.presentation.pages[diag.id] = {
        ...prevPage,
        showFrame: action.patch.showFrame ?? prevPage.showFrame,
        frameTemplate: action.patch.frameTemplate ?? prevPage.frameTemplate ?? 'kit-ru',
        frame: {
          ...prevPage.frame,
          ...(action.patch.frame ?? {}),
          title: action.patch.title ?? action.patch.frame?.title ?? prevPage.frame.title,
        },
      };
      touched.add(diag.id);
      diagramsTouched.add(diag.id);
      break;
    }

    case 'updateModelMeta': {
      if (action.patch.projectTitle !== undefined) next.meta.title = action.patch.projectTitle;
      if (action.patch.modelTitle !== undefined) model.title = action.patch.modelTitle;
      if (action.patch.purpose !== undefined) model.purpose = action.patch.purpose;
      if (action.patch.viewpoint !== undefined) model.viewpoint = action.patch.viewpoint;
      if (action.patch.author !== undefined) model.author = action.patch.author;
      touched.add(model.id);
      break;
    }

    case 'splitSegment': {
      const diag = findDiagram(action.diagram);
      if (!diag) return err({ code: 'missing' });
      const relIdx = diag.relations.findIndex((r) => r.id === action.relation);
      if (relIdx < 0) return err({ code: 'missing' });
      const rel = diag.relations[relIdx]!;
      if (rel.kind !== 'segment') return err({ code: 'invalidStructure' });

      for (const c of action.newConcepts ?? []) {
        if (!model.dictionary.some((x) => x.id === c.id)) {
          model.dictionary.push(c);
          touched.add(c.id);
        }
      }
      for (const b of action.newBoundaries ?? []) {
        if (!diag.boundaries.some((x) => x.id === b.boundary.id)) {
          diag.boundaries.push(b.boundary);
          next.presentation.anchors[b.boundary.id] = b.anchor;
          touched.add(b.boundary.id);
        }
      }

      const netIdx = diag.networks.findIndex((n) => n.id === rel.network);
      if (netIdx < 0) return err({ code: 'missing' });
      diag.networks[netIdx]!.vertices.push({
        id: action.newVertexId,
        kind: action.vertexKind,
      });
      next.presentation.anchors[action.newVertexId] = action.vertexPosition;

      const armConcept = action.newConcept ?? rel.concept;

      if (action.vertexKind === 'branch') {
        // Original trunk r retains rel.id and rel.from; its `to` moves to vertex
        // Wait: preserve original outer end IDs at both original endpoints!
        // Trunk: rel.from -> newToEnd (vertex)
        // Arm1 (carrying original rel.to? Or keep rel on trunk and split?)
        // Per CONTRACTS.md: "Splitting segment r from a to b retains r on the trunk,
        // inserts a branch vertex and creates arms to b and c. The original outer end IDs at a and b survive."
        const origTo = rel.to;
        diag.relations[relIdx] = {
          ...rel,
          to: {
            id: action.newToEndId,
            at: { vertex: action.newVertexId },
            order: 0,
          },
        };
        // Note: wait — we have two arms if splitting into a->v->(b,c) using two relations,
        // OR if we only pass one newRelationId, we either:
        // Keep trunk (a -> v), move b? No! Wait: if only 1 new relation is created,
        // then (a -> b) becomes trunk (a -> v) + ... wait: b still needs a relation!
        // Let's preserve BOTH a->v (trunk? no, b wouldn't have a relation unless rel stays from v->b and new is v->c? Then a->v needs a relation!).
        // Check: we have origFrom (at a), origTo (at b), newFromEndId, newToEndId, newEnd (at c).
        // If `rel` stays as trunk (origFrom -> newToEndId at v) and `newRelation` is (newFromEndId at v -> newEnd at c),
        // wait: what happens to origTo (at b)? We must NOT lose b!
        // We can deterministically derive the third internal relation ID if needed, OR:
        // Wait: look at the signature of splitSegment in actions.ts:
        // We can check if `rel` becomes `(origFrom -> v)` or `(v -> origTo)`:
        // If we create a deterministic helper relation ID `${action.newRelationId}_arm1` for (v -> origTo)
        // OR pass arm1Id! Wait: let's check validateStructure: IDs only need to be unique non-empty <=128 chars!
        // Even better:
        // Trunk `rel` = `origFrom -> newToEndId@v` (preserves `rel.id` and `origFrom`!)
        // Arm 1 (derived deterministic ID `${rel.id}_b`? wait, safer: `${action.newRelationId}_arm` and `${action.newFromEndId}_arm`)
        // Wait: why not check? If Arm 1 is `(newFromEndId@v -> origTo)` with relation id `${action.newRelationId}_b`?
        // No, let's check if `${action.newRelationId}_b` could ever collide or fail Zod:
        // relationIdSchema is `nonEmptyId = z.string().min(1).max(128)`!
        // So `${action.newRelationId}:b` (<= 128 chars) is 100% valid Zod and preserves BOTH `origFrom.id` (on trunk `rel`) AND `origTo.id` (on arm1)!
        const arm1FromEndId = `${action.newFromEndId}:b`.slice(0, 128) as typeof action.newFromEndId;
        const arm1RelId = `${action.newRelationId}:b`.slice(0, 128) as typeof action.newRelationId;
        diag.relations.push(
          {
            id: arm1RelId,
            kind: 'segment',
            network: rel.network,
            concept: rel.concept,
            role: rel.role,
            from: { id: arm1FromEndId, at: { vertex: action.newVertexId }, order: 0 },
            to: origTo,
          },
          {
            id: action.newRelationId,
            kind: 'segment',
            network: rel.network,
            concept: armConcept,
            role: rel.role,
            from: { id: action.newFromEndId, at: { vertex: action.newVertexId }, order: 1 },
            to: {
              id: `${action.newToEndId}:c`.slice(0, 128) as typeof action.newToEndId,
              at: action.newEnd,
              order: 0,
            },
          },
        );
        promoteBoundaryIfNeeded(diag, action.newEnd, touched);
      } else {
        // Join: origFrom -> v, newEnd -> v, v -> origTo (trunk retains rel.id and origTo? Or origFrom -> v)
        const origFrom = rel.from;
        diag.relations[relIdx] = {
          ...rel,
          from: {
            id: action.newFromEndId,
            at: { vertex: action.newVertexId },
            order: 0,
          },
        };
        const arm1ToEndId = `${action.newToEndId}:a`.slice(0, 128) as typeof action.newToEndId;
        const arm1RelId = `${action.newRelationId}:a`.slice(0, 128) as typeof action.newRelationId;
        diag.relations.push(
          {
            id: arm1RelId,
            kind: 'segment',
            network: rel.network,
            concept: rel.concept,
            role: rel.role,
            from: origFrom,
            to: { id: arm1ToEndId, at: { vertex: action.newVertexId }, order: 0 },
          },
          {
            id: action.newRelationId,
            kind: 'segment',
            network: rel.network,
            concept: armConcept,
            role: rel.role,
            from: {
              id: `${action.newFromEndId}:c`.slice(0, 128) as typeof action.newFromEndId,
              at: action.newEnd,
              order: 0,
            },
            to: { id: action.newToEndId, at: { vertex: action.newVertexId }, order: 1 },
          },
        );
        promoteBoundaryIfNeeded(diag, action.newEnd, touched);
      }

      touched.add(rel.id);
      touched.add(action.newVertexId);
      touched.add(action.newRelationId);
      if (action.endOffsets) {
        for (const [endId, off] of Object.entries(action.endOffsets)) {
          if (typeof off === 'number' && Number.isFinite(off)) {
            next.presentation.endOffsets[endId as EndId] = Math.min(0.92, Math.max(0.08, off));
          }
        }
      }
      diagramsTouched.add(diag.id);
      break;
    }

    case 'joinNetworks': {
      const diag = findDiagram(action.diagram);
      if (!diag) return err({ code: 'missing' });
      const targetNet = diag.networks.find((n) => n.id === action.targetNetwork);
      const sourceIdx = diag.networks.findIndex((n) => n.id === action.sourceNetwork);
      if (!targetNet || sourceIdx < 0 || action.targetNetwork === action.sourceNetwork) {
        return err({ code: 'missing' });
      }
      const sourceNet = diag.networks[sourceIdx]!;
      targetNet.vertices.push(...sourceNet.vertices);
      for (let i = 0; i < diag.relations.length; i += 1) {
        const r = diag.relations[i]!;
        if (r.kind === 'segment' && r.network === action.sourceNetwork) {
          diag.relations[i] = { ...r, network: action.targetNetwork };
          touched.add(r.id);
        }
      }
      diag.networks.splice(sourceIdx, 1);
      touched.add(action.targetNetwork);
      diagramsTouched.add(diag.id);
      break;
    }

    case 'setTunnel': {
      const diag = findDiagram(action.diagram);
      if (!diag) return err({ code: 'missing' });
      if ('end' in action.target) {
        const targetEndId = action.target.end;
        let found = false;
        for (const r of diag.relations) {
          if (r.from.id === targetEndId) {
            r.from = action.tunneled
              ? { ...r.from, tunnelBelow: true }
              : { id: r.from.id, at: r.from.at, order: r.from.order };
            found = true;
            touched.add(r.id);
            break;
          }
          if (r.to.id === targetEndId) {
            r.to = action.tunneled
              ? { ...r.to, tunnelBelow: true }
              : { id: r.to.id, at: r.to.at, order: r.to.order };
            found = true;
            touched.add(r.id);
            break;
          }
        }
        if (!found) return err({ code: 'missing' });
      } else {
        const targetBoundaryId = action.target.boundary;
        const bIdx = diag.boundaries.findIndex((b) => b.id === targetBoundaryId);
        if (bIdx < 0) return err({ code: 'missing' });
        const b = diag.boundaries[bIdx]!;
        diag.boundaries[bIdx] = action.tunneled
          ? { ...b, tunnelAbove: true, origin: 'authored' }
          : { id: b.id, side: b.side, order: b.order, concept: b.concept, origin: b.origin };
        if (action.tunneled) {
          // Detach live binding pointing at this boundary
          for (const dec of model.decompositions) {
            if (dec.child !== diag.id) continue;
            dec.bindings = dec.bindings.filter(
              (binding) =>
                binding.state === 'excluded' ||
                !binding.targets.some((t) => 'boundary' in t && t.boundary === targetBoundaryId),
            );
          }
        }
        touched.add(targetBoundaryId);
      }
      diagramsTouched.add(diag.id);
      break;
    }

    case 'createBoundary': {
      const diag = findDiagram(action.diagram);
      if (!diag) return err({ code: 'missing' });
      for (const c of action.newConcepts) {
        if (!model.dictionary.some((x) => x.id === c.id)) {
          model.dictionary.push(c);
          touched.add(c.id);
        }
      }
      diag.boundaries.push(action.boundary);
      next.presentation.anchors[action.boundary.id] = action.anchor;
      touched.add(action.boundary.id);
      diagramsTouched.add(diag.id);
      break;
    }

    case 'updateBoundary': {
      const diag = findDiagram(action.diagram);
      if (!diag) return err({ code: 'missing' });
      const idx = diag.boundaries.findIndex((b) => b.id === action.boundary);
      if (idx < 0) return err({ code: 'missing' });
      const b = diag.boundaries[idx]!;
      diag.boundaries[idx] = {
        ...b,
        side: action.patch.side ?? b.side,
        order: action.patch.order ?? b.order,
        concept: action.patch.concept ?? b.concept,
        origin: action.patch.origin ?? 'authored',
      };
      if (action.patch.anchor) {
        next.presentation.anchors[b.id] = action.patch.anchor;
      }
      touched.add(b.id);
      diagramsTouched.add(diag.id);
      break;
    }

    case 'moveAnchors': {
      const diag = findDiagram(action.diagram);
      if (!diag) return err({ code: 'missing' });
      for (const [id, pt] of Object.entries(action.anchors)) {
        next.presentation.anchors[id as keyof typeof next.presentation.anchors] = pt;
        touched.add(id as EntityId);
      }
      if (action.endOffsets) {
        for (const [eId, val] of Object.entries(action.endOffsets)) {
          next.presentation.endOffsets[eId as keyof typeof next.presentation.endOffsets] =
            Math.min(1, Math.max(0, val));
        }
      }
      diagramsTouched.add(diag.id);
      break;
    }

    case 'reconcileBinding': {
      const dec = model.decompositions.find((d) => d.id === action.decomposition);
      if (!dec) return err({ code: 'missing' });
      const bIdx = dec.bindings.findIndex((b) => b.id === action.binding);
      if (bIdx < 0) return err({ code: 'missing' });
      const curr = dec.bindings[bIdx]!;
      if (curr.state === 'orphan') return err({ code: 'conflict' });
      if (action.decision.state === 'excluded') {
        dec.bindings[bIdx] = {
          id: curr.id,
          role: curr.role,
          order: curr.order,
          state: 'excluded',
          parent: curr.parent,
          reason: action.decision.reason,
        };
      } else if (action.decision.state === 'bound') {
        if (action.decision.targets.length === 0) return err({ code: 'invalidStructure' });
        dec.bindings[bIdx] = {
          id: curr.id,
          role: curr.role,
          order: curr.order,
          state: 'bound',
          parent: curr.parent,
          targets: action.decision.targets,
        };
      } else {
        dec.bindings[bIdx] = {
          id: curr.id,
          role: curr.role,
          order: curr.order,
          state: 'pending',
          parent: curr.parent,
          targets: action.decision.targets,
        };
      }
      touched.add(curr.id);
      diagramsTouched.add(dec.child);
      break;
    }

    case 'replaceDecomposition': {
      const parentDiag = model.diagrams.find((d) =>
        d.nodes.some((n) => n.id === action.parentNode),
      );
      if (!parentDiag) return err({ code: 'missing' });
      const parent = parentDiag.nodes.find(n => n.id === action.parentNode);
      if (!parent || !childPolicies(parent.kind).includes(action.policy)) {
        return err({ code: 'invalidStructure' });
      }
      const existingIdx = model.decompositions.findIndex(
        (d) => d.parentNode === action.parentNode,
      );
      if (existingIdx >= 0) {
        const oldDec = model.decompositions[existingIdx]!;
        const delDiags = new Set<DiagramId>();
        const walkDel = (dId: DiagramId): void => {
          delDiags.add(dId);
          const d = model.diagrams.find((x) => x.id === dId);
          if (!d) return;
          for (const b of d.boundaries) delete next.presentation.anchors[b.id];
          for (const net of d.networks) {
            for (const v of net.vertices) delete next.presentation.anchors[v.id];
          }
          for (const r of d.relations) {
            delete next.presentation.relations[r.id];
            delete next.presentation.endOffsets[r.from.id];
            delete next.presentation.endOffsets[r.to.id];
            delete next.presentation.styles[asEntityId(r.id)];
          }
          for (const n of d.nodes) {
            delete next.presentation.nodes[n.id];
            delete next.presentation.styles[asEntityId(n.id)];
            const sub = model.decompositions.find((x) => x.parentNode === n.id);
            if (sub) walkDel(sub.child);
          }
        };
        walkDel(oldDec.child);
        model.decompositions = model.decompositions.filter(
          (x) => !delDiags.has(x.child) && x.id !== oldDec.id,
        );
        model.diagrams = model.diagrams.filter((d) => !delDiags.has(d.id));
        for (const dId of delDiags) delete next.presentation.pages[dId];
      }

      const newNotation = notationForPolicy(action.policy);
      model.diagrams.push({
        id: action.newChildId,
        notation: newNotation,
        title: action.title,
        nodes: [],
        relations: [],
        boundaries: [],
        networks: [],
      });
      model.decompositions.push({
        id: action.newDecompositionId,
        parentNode: action.parentNode,
        child: action.newChildId,
        policy: action.policy,
        bindings: [],
      });
      next.presentation.pages[action.newChildId] = createDefaultPagePresentation(
        action.title,
        '',
        model.author,
        edit.issuedAt.slice(0, 10),
        model.title,
      );
      touched.add(action.newDecompositionId);
      diagramsTouched.add(parentDiag.id);
      diagramsTouched.add(action.newChildId);
      break;
    }

    case 'applyAutoLayout': {
      const diag = findDiagram(action.diagram);
      if (!diag) return err({ code: 'missing' });
      for (const [nId, rect] of Object.entries(action.bounds) as [NodeId, typeof action.bounds[NodeId]][]) {
        if (!diag.nodes.some((n) => n.id === nId)) return err({ code: 'missing' });
        const prev = next.presentation.nodes[nId];
        next.presentation.nodes[nId] = {
          bounds: rect,
          pinned: prev?.pinned ?? false,
        };
        touched.add(nId);
      }
      diagramsTouched.add(diag.id);
      break;
    }

    case 'reorderNodes': {
      const diag = findDiagram(action.diagram);
      if (!diag) return err({ code: 'missing' });
      const nodeMap = new Map(diag.nodes.map((n) => [n.id, n]));
      const reordered: Node[] = [];
      for (const id of action.order) {
        const n = nodeMap.get(id);
        if (n) {
          reordered.push(n);
          nodeMap.delete(id);
        }
      }
      for (const n of nodeMap.values()) {
        reordered.push(n);
      }
      diag.nodes = reordered;
      diagramsTouched.add(diag.id);
      break;
    }

    case 'createFeoDiagram': {
      const src = findDiagram(action.sourceDiagram);
      if (!src) return err({ code: 'missing' });
      const newNodes: Node[] = src.nodes.map((n) => {
        const nid = action.nodeIdMap[n.id] ?? n.id;
        const srcBounds = next.presentation.nodes[n.id]?.bounds ?? {
          x: 200,
          y: 200,
          width: 168,
          height: 96,
        };
        next.presentation.nodes[nid] = { bounds: { ...srcBounds }, pinned: false };
        return { ...structuredClone(n), id: nid };
      });
      const newBoundaries = src.boundaries.map((b) => {
        const bid = action.boundaryIdMap[b.id] ?? b.id;
        const anc = next.presentation.anchors[b.id];
        if (anc) next.presentation.anchors[bid] = { ...anc };
        return { ...structuredClone(b), id: bid };
      });
      const newNetworks = src.networks.map((net) => {
        const netId = action.networkIdMap[net.id] ?? net.id;
        return {
          id: netId,
          vertices: net.vertices.map((v) => {
            const vid = action.vertexIdMap[v.id] ?? v.id;
            const anc = next.presentation.anchors[v.id];
            if (anc) next.presentation.anchors[vid] = { ...anc };
            return { ...v, id: vid };
          }),
        };
      });
      const remapEnd = (ep: Endpoint): Endpoint => {
        if ('node' in ep) return { node: action.nodeIdMap[ep.node] ?? ep.node, side: ep.side };
        if ('boundary' in ep) return { boundary: action.boundaryIdMap[ep.boundary] ?? ep.boundary };
        return { vertex: action.vertexIdMap[ep.vertex] ?? ep.vertex };
      };
      const newRelations: Relation[] = src.relations.map((r) => {
        const rid = action.relationIdMap[r.id] ?? r.id;
        const fromId = action.endIdMap[r.from.id] ?? r.from.id;
        const toId = action.endIdMap[r.to.id] ?? r.to.id;
        const relPres = next.presentation.relations[r.id];
        if (relPres) next.presentation.relations[rid] = structuredClone(relPres);
        const remapped = {
          ...structuredClone(r),
          id: rid,
          from: { ...r.from, id: fromId, at: remapEnd(r.from.at) },
          to: { ...r.to, id: toId, at: remapEnd(r.to.at) },
        };
        if (remapped.kind === 'segment') {
          remapped.network = action.networkIdMap[remapped.network] ?? remapped.network;
        }
        return remapped;
      });
      model.diagrams.push({
        id: action.newDiagramId,
        notation: 'FEO',
        title: action.title,
        sourceDiagramId: src.id,
        nodes: newNodes,
        relations: newRelations,
        boundaries: newBoundaries,
        networks: newNetworks,
      });
      const srcPage = next.presentation.pages[src.id];
      next.presentation.pages[action.newDiagramId] = srcPage
        ? {
            ...structuredClone(srcPage),
            frame: { ...srcPage.frame, title: action.title },
          }
        : createDefaultPagePresentation(
            action.title,
            '',
            model.author,
            edit.issuedAt.slice(0, 10),
            model.title,
          );
      touched.add(action.newDiagramId);
      diagramsTouched.add(action.newDiagramId);
      break;
    }

    case 'createNodeTreeDiagram': {
      model.diagrams.push({
        id: action.newDiagramId,
        notation: 'NODE_TREE',
        title: action.title,
        nodeTreeConfig: action.config,
        nodes: [],
        relations: [],
        boundaries: [],
        networks: [],
      });
      next.presentation.pages[action.newDiagramId] = createDefaultPagePresentation(
        action.title,
        '',
        model.author,
        edit.issuedAt.slice(0, 10),
        model.title,
      );
      touched.add(action.newDiagramId);
      diagramsTouched.add(action.newDiagramId);
      break;
    }

    case 'updateStyle': {
      const prev = next.presentation.styles[action.target] ?? {};
      next.presentation.styles[action.target] = {
        ...prev,
        ...action.style,
      };
      touched.add(action.target);
      break;
    }

    case 'pasteNodes': {
      const diag = findDiagram(action.diagram);
      if (!diag) return err({ code: 'missing' });
      for (const c of action.newConcepts) {
        if (!model.dictionary.some((x) => x.id === c.id)) {
          model.dictionary.push(c);
          touched.add(c.id);
        }
      }
      for (const item of action.nodes) {
        diag.nodes.push(item.node);
        next.presentation.nodes[item.node.id] = {
          bounds: item.bounds,
          pinned: false,
        };
        touched.add(item.node.id);
      }
      for (const net of action.networks) {
        diag.networks.push(net);
      }
      for (const rel of action.relations) {
        diag.relations.push(rel);
        touched.add(rel.id);
      }
      diagramsTouched.add(diag.id);
      break;
    }

    case 'upsertCostCenter': {
      const list = model.costCenters ?? [];
      const idx = list.findIndex((c) => c.id === action.costCenter.id);
      if (idx >= 0) list[idx] = action.costCenter;
      else list.push(action.costCenter);
      model.costCenters = list;
      touched.add(model.id);
      break;
    }

    case 'deleteCostCenter': {
      model.costCenters = (model.costCenters ?? []).filter((c) => c.id !== action.id);
      for (const d of model.diagrams) {
        for (const n of d.nodes) {
          if ((n.kind === 'activity' || n.kind === 'process' || n.kind === 'uow') && n.abc) {
            delete n.abc.costs[action.id];
          }
        }
      }
      touched.add(model.id);
      break;
    }

    case 'updateAbcSettings': {
      model.abcSettings = action.settings;
      touched.add(model.id);
      break;
    }

    case 'updateNodeAbc': {
      const diag = findDiagram(action.diagram);
      if (!diag) return err({ code: 'missing' });
      const idx = diag.nodes.findIndex((n) => n.id === action.node);
      if (idx < 0) return err({ code: 'missing' });
      const curr = diag.nodes[idx]!;
      if (curr.kind !== 'activity' && curr.kind !== 'process' && curr.kind !== 'uow') {
        return err({ code: 'invalidStructure' });
      }
      diag.nodes[idx] = { ...curr, abc: action.abc };
      touched.add(curr.id);
      diagramsTouched.add(diag.id);
      break;
    }

    case 'upsertRoleGroup': {
      const groups = model.roleGroups ?? [];
      const idx = groups.findIndex((g) => g.id === action.group.id);
      if (idx >= 0) groups[idx] = action.group;
      else groups.push(action.group);
      model.roleGroups = groups;
      touched.add(model.id);
      break;
    }

    case 'upsertRole': {
      const roles = model.roles ?? [];
      const idx = roles.findIndex((r) => r.id === action.role.id);
      if (idx >= 0) roles[idx] = action.role;
      else roles.push(action.role);
      model.roles = roles;
      touched.add(model.id);
      break;
    }

    case 'deleteRole': {
      model.roles = (model.roles ?? []).filter((r) => r.id !== action.id);
      for (const d of model.diagrams) {
        if (d.swimLaneRoleIds) {
          d.swimLaneRoleIds = d.swimLaneRoleIds.filter((id) => id !== action.id);
        }
        for (const n of d.nodes) {
          if (
            (n.kind === 'activity' || n.kind === 'process' || n.kind === 'uow') &&
            n.roleId === action.id
          ) {
            delete n.roleId;
          }
        }
      }
      touched.add(model.id);
      break;
    }

    case 'setDiagramSwimLanes': {
      const diag = findDiagram(action.diagram);
      if (!diag) return err({ code: 'missing' });
      diag.swimLaneRoleIds = action.roleIds;
      touched.add(diag.id);
      diagramsTouched.add(diag.id);
      break;
    }

    case 'updateNodeRole': {
      const diag = findDiagram(action.diagram);
      if (!diag) return err({ code: 'missing' });
      const idx = diag.nodes.findIndex((n) => n.id === action.node);
      if (idx < 0) return err({ code: 'missing' });
      const curr = diag.nodes[idx]!;
      if (curr.kind !== 'activity' && curr.kind !== 'process' && curr.kind !== 'uow') {
        return err({ code: 'invalidStructure' });
      }
      diag.nodes[idx] = { ...curr, roleId: action.roleId ?? undefined };
      touched.add(curr.id);
      diagramsTouched.add(diag.id);
      break;
    }

    case 'upsertUdpDefinition': {
      const list = model.udpDefinitions ?? [];
      const idx = list.findIndex((u) => u.id === action.udp.id);
      if (idx >= 0) list[idx] = action.udp;
      else list.push(action.udp);
      model.udpDefinitions = list;
      touched.add(model.id);
      break;
    }

    case 'deleteUdpDefinition': {
      model.udpDefinitions = (model.udpDefinitions ?? []).filter((u) => u.id !== action.id);
      touched.add(model.id);
      break;
    }

    case 'setEntityUdps': {
      const t = action.target;
      if (t.kind === 'model') {
        model.udps = { ...(model.udps ?? {}), ...action.udps };
        touched.add(model.id);
      } else if (t.kind === 'concept') {
        const idx = model.dictionary.findIndex((c) => c.id === t.concept);
        if (idx < 0) return err({ code: 'missing' });
        const c = model.dictionary[idx]!;
        model.dictionary[idx] = { ...c, udps: { ...(c.udps ?? {}), ...action.udps } };
        touched.add(c.id);
      } else if (t.kind === 'node') {
        const diag = findDiagram(t.diagram);
        const idx = diag?.nodes.findIndex((n) => n.id === t.node) ?? -1;
        if (!diag || idx < 0) return err({ code: 'missing' });
        const n = diag.nodes[idx]!;
        if (n.kind !== 'activity' && n.kind !== 'process' && n.kind !== 'uow') {
          return err({ code: 'invalidStructure' });
        }
        diag.nodes[idx] = { ...n, udps: { ...(n.udps ?? {}), ...action.udps } };
        touched.add(n.id);
        diagramsTouched.add(diag.id);
      } else {
        const diag = findDiagram(t.diagram);
        const idx = diag?.relations.findIndex((r) => r.id === t.relation) ?? -1;
        if (!diag || idx < 0) return err({ code: 'missing' });
        const r = diag.relations[idx]!;
        if (r.kind !== 'segment' && r.kind !== 'dataFlow') return err({ code: 'invalidStructure' });
        diag.relations[idx] = { ...r, udps: { ...(r.udps ?? {}), ...action.udps } };
        touched.add(r.id);
        diagramsTouched.add(diag.id);
      }
      break;
    }

    case 'updateUowElaboration': {
      const diag = findDiagram(action.diagram);
      if (!diag) return err({ code: 'missing' });
      const idx = diag.nodes.findIndex((n) => n.id === action.node);
      if (idx < 0) return err({ code: 'missing' });
      const curr = diag.nodes[idx]!;
      if (curr.kind !== 'uow') return err({ code: 'invalidStructure' });
      diag.nodes[idx] = {
        ...curr,
        elaboration: action.details.description || curr.elaboration,
        elaborationDetails: action.details,
      };
      touched.add(curr.id);
      diagramsTouched.add(diag.id);
      break;
    }

    case 'setDfdStyle': {
      const diag = findDiagram(action.diagram);
      if (!diag) return err({ code: 'missing' });
      diag.dfdStyle = action.style;
      touched.add(diag.id);
      diagramsTouched.add(diag.id);
      break;
    }

    case 'createTextOnlyDiagram': {
      model.diagrams.push({
        id: action.newDiagramId,
        notation: 'TEXT_ONLY',
        title: action.title,
        expositionText: action.text,
        nodes: [],
        relations: [],
        boundaries: [],
        networks: [],
      });
      next.presentation.pages[action.newDiagramId] = createDefaultPagePresentation(
        action.title,
        '',
        model.author,
        edit.issuedAt.slice(0, 10),
        model.title,
      );
      touched.add(action.newDiagramId);
      diagramsTouched.add(action.newDiagramId);
      break;
    }

    case 'updateExpositionText': {
      const diag = findDiagram(action.diagram);
      if (!diag) return err({ code: 'missing' });
      diag.expositionText = action.text;
      touched.add(diag.id);
      diagramsTouched.add(diag.id);
      break;
    }

    case 'updateEndOffset': {
      next.presentation.endOffsets[action.end] = Math.min(0.92, Math.max(0.08, action.offset));
      touched.add(action.end);
      break;
    }

    case 'mergeSubtreeModel': {
      const parentDiag = model.diagrams.find((d) =>
        d.nodes.some((n) => n.id === action.parentNode),
      );
      if (!parentDiag) return err({ code: 'missing' });
      if (model.decompositions.some((dec) => dec.parentNode === action.parentNode)) {
        return err({ code: 'conflict' });
      }
      const srcModel = action.sourceDoc.models[0];
      const srcRoot = srcModel.diagrams.find((d) => d.id === srcModel.root);
      const srcA0 = srcRoot?.nodes[0];
      const srcA0Dec = srcA0
        ? srcModel.decompositions.find((dec) => dec.parentNode === srcA0.id)
        : undefined;
      if (!srcA0Dec) return err({ code: 'invalidStructure' });

      const pfx = action.idPrefix;
      const mapDiag = (id: DiagramId): DiagramId => diagramIdSchema.parse(`${pfx}_${id}`.slice(0, 128));
      const mapNode = (id: NodeId): NodeId => nodeIdSchema.parse(`${pfx}_${id}`.slice(0, 128));
      const mapRel = (id: RelationId): RelationId => relationIdSchema.parse(`${pfx}_${id}`.slice(0, 128));
      const mapEnd = (id: EndId): EndId => endIdSchema.parse(`${pfx}_${id}`.slice(0, 128));
      const mapBnd = (id: BoundaryId): BoundaryId => boundaryIdSchema.parse(`${pfx}_${id}`.slice(0, 128));
      const mapNet = (id: NetworkId): NetworkId => networkIdSchema.parse(`${pfx}_${id}`.slice(0, 128));
      const mapVtx = (id: VertexId): VertexId => vertexIdSchema.parse(`${pfx}_${id}`.slice(0, 128));
      const mapCon = (id: ConceptId): ConceptId => conceptIdSchema.parse(`${pfx}_${id}`.slice(0, 128));

      for (const c of srcModel.dictionary) {
        const cid = mapCon(c.id);
        if (c.kind === 'flow') {
          model.dictionary.push({ ...c, id: cid, parts: c.parts.map(mapCon) });
        } else {
          model.dictionary.push({ ...c, id: cid });
        }
      }

      const remapEp = (ep: Endpoint): Endpoint => {
        if ('node' in ep) return { node: mapNode(ep.node), side: ep.side };
        if ('boundary' in ep) return { boundary: mapBnd(ep.boundary) };
        return { vertex: mapVtx(ep.vertex) };
      };

      const subDiags = srcModel.diagrams.filter((d) => d.id !== srcModel.root);
      for (const sd of subDiags) {
        const newDiagId = mapDiag(sd.id);
        model.diagrams.push({
          ...structuredClone(sd),
          id: newDiagId,
          nodes: sd.nodes.map((n) => {
            const nid = mapNode(n.id);
            const pres = action.sourceDoc.presentation.nodes[n.id];
            if (pres) next.presentation.nodes[nid] = structuredClone(pres);
            if (n.kind === 'external' || n.kind === 'store') {
              return { ...n, id: nid, concept: mapCon(n.concept) };
            }
            if (n.kind === 'referent') {
              return {
                ...n,
                id: nid,
                target:
                  'node' in n.target
                    ? { node: mapNode(n.target.node) }
                    : 'diagram' in n.target
                      ? { diagram: mapDiag(n.target.diagram) }
                      : n.target,
              };
            }
            return { ...structuredClone(n), id: nid };
          }),
          boundaries: sd.boundaries.map((b) => {
            const bid = mapBnd(b.id);
            const anc = action.sourceDoc.presentation.anchors[b.id];
            if (anc) next.presentation.anchors[bid] = { ...anc };
            return { ...b, id: bid, concept: mapCon(b.concept) };
          }),
          networks: sd.networks.map((net) => ({
            id: mapNet(net.id),
            vertices: net.vertices.map((v) => {
              const vid = mapVtx(v.id);
              const anc = action.sourceDoc.presentation.anchors[v.id];
              if (anc) next.presentation.anchors[vid] = { ...anc };
              return { ...v, id: vid };
            }),
          })),
          relations: sd.relations.map((r) => {
            const rid = mapRel(r.id);
            const remapped: Relation = {
              ...structuredClone(r),
              id: rid,
              from: { ...r.from, id: mapEnd(r.from.id), at: remapEp(r.from.at) },
              to: { ...r.to, id: mapEnd(r.to.id), at: remapEp(r.to.at) },
            };
            if (remapped.kind === 'segment') {
              remapped.network = mapNet(remapped.network);
              remapped.concept = mapCon(remapped.concept);
            } else if (remapped.kind === 'dataFlow') {
              remapped.concept = mapCon(remapped.concept);
            }
            return remapped;
          }),
        });
        next.presentation.pages[newDiagId] = createDefaultPagePresentation(
          sd.title,
          '',
          model.author,
          edit.issuedAt.slice(0, 10),
          model.title,
        );
        diagramsTouched.add(newDiagId);
      }

      model.decompositions.push({
        id: action.decompositionId,
        parentNode: action.parentNode,
        child: mapDiag(srcA0Dec.child),
        policy: srcA0Dec.policy,
        bindings: [],
      });
      for (const dec of srcModel.decompositions) {
        if (dec.id === srcA0Dec.id) continue;
        model.decompositions.push({
          id: `${pfx}_${dec.id}`.slice(0, 128) as typeof dec.id,
          parentNode: mapNode(dec.parentNode),
          child: mapDiag(dec.child),
          policy: dec.policy,
          bindings: [],
        });
      }
      touched.add(action.decompositionId);
      diagramsTouched.add(parentDiag.id);
      break;
    }

    case 'upsertEntity': {
      const list = model.entities ?? [];
      const idx = list.findIndex((e) => e.id === action.entity.id);
      if (idx >= 0) list[idx] = action.entity;
      else list.push(action.entity);
      model.entities = list;
      touched.add(model.id);
      break;
    }

    case 'deleteEntity': {
      model.entities = (model.entities ?? []).filter((e) => e.id !== action.entityId);
      touched.add(model.id);
      break;
    }

    case 'upsertResource': {
      const list = model.resources ?? [];
      const idx = list.findIndex((r) => r.id === action.resource.id);
      if (idx >= 0) list[idx] = action.resource;
      else list.push(action.resource);
      model.resources = list;
      touched.add(model.id);
      break;
    }

    case 'deleteResource': {
      model.resources = (model.resources ?? []).filter((r) => r.id !== action.resourceId);
      touched.add(model.id);
      break;
    }

    case 'setNodeDataUsage': {
      const diag = findDiagram(action.diagram);
      if (!diag) return err({ code: 'missing' });
      const idx = diag.nodes.findIndex((n) => n.id === action.node);
      if (idx < 0) return err({ code: 'missing' });
      const n = diag.nodes[idx]!;
      if (n.kind !== 'activity' && n.kind !== 'process' && n.kind !== 'uow') {
        return err({ code: 'invalidStructure' });
      }
      diag.nodes[idx] = { ...n, dataUsage: action.dataUsage };
      touched.add(n.id);
      diagramsTouched.add(diag.id);
      break;
    }

    case 'setRelationEntities': {
      const diag = findDiagram(action.diagram);
      if (!diag) return err({ code: 'missing' });
      const idx = diag.relations.findIndex((r) => r.id === action.relation);
      if (idx < 0) return err({ code: 'missing' });
      const rel = diag.relations[idx]!;
      if (rel.kind !== 'segment' && rel.kind !== 'dataFlow') {
        return err({ code: 'invalidStructure' });
      }
      diag.relations[idx] = { ...rel, arrowEntityIds: action.entityIds };
      touched.add(rel.id);
      diagramsTouched.add(diag.id);
      break;
    }

    case 'createOrgChartDiagram': {
      const nodes: Node[] = [];
      const relations: Relation[] = [];
      for (const u of action.units) {
        nodes.push({
          id: u.id,
          kind: 'orgUnit',
          name: u.name,
          roleId: u.roleId,
        });
        next.presentation.nodes[u.id] = { bounds: u.bounds, pinned: false };
        if (u.parentUnitId && u.linkId && u.fromEndId && u.toEndId) {
          relations.push({
            id: u.linkId,
            kind: 'orgLink',
            label: '',
            from: { id: u.fromEndId, at: { node: u.parentUnitId, side: 'bottom' }, order: 0 },
            to: { id: u.toEndId, at: { node: u.id, side: 'top' }, order: 0 },
          });
        }
      }
      model.diagrams.push({
        id: action.newDiagramId,
        notation: 'ORG_CHART',
        title: action.title,
        nodes,
        relations,
        boundaries: [],
        networks: [],
      });
      next.presentation.pages[action.newDiagramId] = createDefaultPagePresentation(
        action.title,
        '',
        model.author,
        edit.issuedAt.slice(0, 10),
        model.title,
      );
      touched.add(action.newDiagramId);
      diagramsTouched.add(action.newDiagramId);
      break;
    }

    case 'updateModelExtendedMeta': {
      if (action.patch.status !== undefined) model.status = action.patch.status;
      if (action.patch.scope !== undefined) model.scope = action.patch.scope;
      if (action.patch.timeFrame !== undefined) model.timeFrame = action.patch.timeFrame;
      if (action.patch.source !== undefined) model.source = action.patch.source;
      if (action.patch.displayOptions !== undefined) {
        model.displayOptions = { ...(model.displayOptions ?? {}), ...action.patch.displayOptions };
      }
      touched.add(model.id);
      break;
    }

    case 'importActivityCostsCsv': {
      for (const upd of action.updates) {
        const diag = findDiagram(upd.diagramId);
        if (!diag) continue;
        const idx = diag.nodes.findIndex((n) => n.id === upd.nodeId);
        if (idx < 0) continue;
        const curr = diag.nodes[idx]!;
        if (curr.kind !== 'activity' && curr.kind !== 'process' && curr.kind !== 'uow') continue;
        const prevAbc = curr.abc ?? { frequency: 1, duration: 0, costs: {} };
        diag.nodes[idx] = {
          ...curr,
          abc: {
            frequency: upd.frequency ?? prevAbc.frequency,
            duration: upd.duration ?? prevAbc.duration,
            costs: { ...prevAbc.costs, ...upd.costs },
            overrideChildren: prevAbc.overrideChildren,
          },
        };
        touched.add(curr.id);
        diagramsTouched.add(diag.id);
      }
      break;
    }
  }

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
