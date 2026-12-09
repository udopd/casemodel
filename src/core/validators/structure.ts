import type { Result } from '../ports/result';
import { err, ok } from '../ports/result';
import type {
  ConceptId,
  DiagramId,
  EndId,
  NodeId,
  VertexId,
} from '../schema/common/ids';
import { migrateToLatest } from '../schema/migrations';
import type { OpenFileError } from '../schema/persistence/repository';
import { rootNotationSchema, type Concept, type Diagram, type Endpoint, type Node } from '../schema/process/diagram';
import { projectDocumentSchema, type ProjectDocument } from '../schema/project';

function endpointTargetsValid(
  ep: Endpoint,
  nodeIds: Set<NodeId>,
  boundaryIds: Set<string>,
  vertexNet: Map<VertexId, string>,
  expectedNetwork?: string,
): boolean {
  if ('node' in ep) {
    return nodeIds.has(ep.node);
  }
  if ('boundary' in ep) {
    return boundaryIds.has(ep.boundary);
  }
  const net = vertexNet.get(ep.vertex);
  if (!net) return false;
  if (expectedNetwork && net !== expectedNetwork) return false;
  return true;
}

function isNodeAllowedInNotation(node: Node, notation: Diagram['notation']): boolean {
  if (node.kind === 'note') return true;
  switch (notation) {
    case 'IDEF0':
    case 'FEO':
      return node.kind === 'activity';
    case 'DFD':
      return node.kind === 'process' || node.kind === 'external' || node.kind === 'store';
    case 'IDEF3':
      return node.kind === 'uow' || node.kind === 'junction' || node.kind === 'referent';
    case 'IDEF3_OSTN':
      return node.kind === 'objectState' || node.kind === 'junction' || node.kind === 'referent';
    case 'NODE_TREE':
      return node.kind === 'activity' || node.kind === 'process' || node.kind === 'uow';
    case 'TEXT_ONLY':
      return false;
    case 'ORG_CHART':
      return node.kind === 'orgUnit';
  }
}

export function validateStructure(doc: ProjectDocument): boolean {
  const model = doc.models[0];
  if (!model) return false;

  const seenIds = new Set<string>();
  const registerId = (id: string): boolean => {
    if (seenIds.has(id)) return false;
    seenIds.add(id);
    return true;
  };

  if (!registerId(doc.id)) return false;
  if (!registerId(model.id)) return false;

  const conceptMap = new Map<ConceptId, Concept>();
  for (const c of model.dictionary) {
    if (!registerId(c.id)) return false;
    conceptMap.set(c.id, c);
  }

  // Check acyclic flow composition
  for (const c of model.dictionary) {
    if (c.kind === 'flow') {
      for (const partId of c.parts) {
        const part = conceptMap.get(partId);
        if (!part || part.kind !== 'flow') return false;
      }
    }
  }
  const visiting = new Set<ConceptId>();
  const visited = new Set<ConceptId>();
  const hasConceptCycle = (id: ConceptId): boolean => {
    if (visited.has(id)) return false;
    if (visiting.has(id)) return true;
    visiting.add(id);
    const c = conceptMap.get(id);
    if (c && c.kind === 'flow') {
      for (const part of c.parts) {
        if (hasConceptCycle(part)) return true;
      }
    }
    visiting.delete(id);
    visited.add(id);
    return false;
  };
  for (const c of model.dictionary) {
    if (hasConceptCycle(c.id)) return false;
  }

  const diagramMap = new Map<DiagramId, Diagram>();
  const allNodeMap = new Map<NodeId, { diagramId: DiagramId; node: Node }>();
  const endOwnerMap = new Map<EndId, { diagramId: DiagramId; nodeId?: NodeId }>();
  const diagramBoundaryMap = new Map<DiagramId, Set<string>>();
  const diagramNodeMap = new Map<DiagramId, Set<NodeId>>();

  for (const d of model.diagrams) {
    if (!registerId(d.id)) return false;
    diagramMap.set(d.id, d);

    const nodeIds = new Set<NodeId>();
    const boundaryIds = new Set<string>();
    const vertexNet = new Map<VertexId, string>();
    const netIds = new Set<string>();

    for (const n of d.nodes) {
      if (!registerId(n.id)) return false;
      if (!isNodeAllowedInNotation(n, d.notation)) return false;
      if (n.kind === 'external' || n.kind === 'store') {
        const c = conceptMap.get(n.concept);
        if (!c || c.kind !== n.kind) return false;
      }
      if (!doc.presentation.nodes[n.id]) return false;
      nodeIds.add(n.id);
      allNodeMap.set(n.id, { diagramId: d.id, node: n });
    }

    for (const b of d.boundaries) {
      if (!registerId(b.id)) return false;
      if (d.notation !== 'IDEF0' && d.notation !== 'DFD' && d.notation !== 'FEO') {
        return false;
      }
      const c = conceptMap.get(b.concept);
      if (!c || c.kind !== 'flow') return false;
      boundaryIds.add(b.id);
    }

    for (const net of d.networks) {
      if (!registerId(net.id)) return false;
      if (d.notation !== 'IDEF0' && d.notation !== 'FEO') return false;
      netIds.add(net.id);
      for (const v of net.vertices) {
        if (!registerId(v.id)) return false;
        vertexNet.set(v.id, net.id);
      }
    }

    for (const rel of d.relations) {
      if (!registerId(rel.id)) return false;
      if (!registerId(rel.from.id)) return false;
      if (!registerId(rel.to.id)) return false;
      if (rel.from.id === rel.to.id) return false;

      if (rel.kind === 'segment') {
        if (d.notation !== 'IDEF0' && d.notation !== 'FEO') return false;
        if (!netIds.has(rel.network)) return false;
        const c = conceptMap.get(rel.concept);
        if (!c || c.kind !== 'flow') return false;
      } else if (rel.kind === 'dataFlow') {
        if (d.notation !== 'DFD') return false;
        const c = conceptMap.get(rel.concept);
        if (!c || c.kind !== 'flow') return false;
      } else if (rel.kind === 'stateTransition') {
        if (d.notation !== 'IDEF3_OSTN') return false;
      } else if (rel.kind === 'orgLink') {
        if (d.notation !== 'ORG_CHART') return false;
      } else {
        if (
          d.notation !== 'IDEF3' &&
          d.notation !== 'IDEF3_OSTN' &&
          !(d.notation === 'NODE_TREE' && rel.kind === 'relational')
        ) {
          return false;
        }
      }

      const expectedNet = rel.kind === 'segment' ? rel.network : undefined;
      if (!endpointTargetsValid(rel.from.at, nodeIds, boundaryIds, vertexNet, expectedNet)) {
        return false;
      }
      if (!endpointTargetsValid(rel.to.at, nodeIds, boundaryIds, vertexNet, expectedNet)) {
        return false;
      }

      endOwnerMap.set(rel.from.id, {
        diagramId: d.id,
        nodeId: 'node' in rel.from.at ? rel.from.at.node : undefined,
      });
      endOwnerMap.set(rel.to.id, {
        diagramId: d.id,
        nodeId: 'node' in rel.to.at ? rel.to.at.node : undefined,
      });
    }

    diagramBoundaryMap.set(d.id, boundaryIds);
    diagramNodeMap.set(d.id, nodeIds);
  }

  // Root check
  const root = diagramMap.get(model.root);
  if (!root || !rootNotationSchema.safeParse(root.notation).success) return false;

  // Referent & FEO & NodeTree target checks
  for (const d of model.diagrams) {
    if (d.notation === 'FEO' && d.sourceDiagramId && !diagramMap.has(d.sourceDiagramId)) {
      return false;
    }
    if (d.notation === 'NODE_TREE' && d.nodeTreeConfig && !allNodeMap.has(d.nodeTreeConfig.rootNodeId)) {
      return false;
    }
    for (const n of d.nodes) {
      if (n.kind === 'referent') {
        if ('node' in n.target && !allNodeMap.has(n.target.node)) return false;
        if ('diagram' in n.target && !diagramMap.has(n.target.diagram)) return false;
      }
    }
  }

  // Decomposition hierarchy checks
  const childCount = new Map<DiagramId, number>();
  const parentNodesWithDecomp = new Set<NodeId>();
  const childrenByParentDiagram = new Map<DiagramId, DiagramId[]>();

  for (const dec of model.decompositions) {
    if (!registerId(dec.id)) return false;
    const parentInfo = allNodeMap.get(dec.parentNode);
    if (!parentInfo) return false;
    const parentDiagram = diagramMap.get(parentInfo.diagramId);
    if (!parentDiagram || parentDiagram.notation === 'FEO' || parentDiagram.notation === 'NODE_TREE') {
      return false;
    }
    if (
      parentInfo.node.kind !== 'activity' &&
      parentInfo.node.kind !== 'process' &&
      parentInfo.node.kind !== 'uow'
    ) {
      return false;
    }
    if (parentNodesWithDecomp.has(dec.parentNode)) return false;
    parentNodesWithDecomp.add(dec.parentNode);

    const childDiag = diagramMap.get(dec.child);
    if (
      !childDiag ||
      childDiag.notation === 'FEO' ||
      childDiag.notation === 'NODE_TREE' ||
      childDiag.notation === 'TEXT_ONLY' ||
      childDiag.notation === 'ORG_CHART'
    ) {
      return false;
    }
    if (childDiag.id === model.root) return false;
    childCount.set(dec.child, (childCount.get(dec.child) ?? 0) + 1);
    if ((childCount.get(dec.child) ?? 0) > 1) return false;

    const adj = childrenByParentDiagram.get(parentInfo.diagramId) ?? [];
    adj.push(dec.child);
    childrenByParentDiagram.set(parentInfo.diagramId, adj);

    const seenParentEnds = new Set<EndId>();
    const childBounds = diagramBoundaryMap.get(dec.child) ?? new Set<string>();
    const childNodes = diagramNodeMap.get(dec.child) ?? new Set<NodeId>();

    for (const b of dec.bindings) {
      if (!registerId(b.id)) return false;
      if (b.state !== 'orphan') {
        if (seenParentEnds.has(b.parent)) return false;
        seenParentEnds.add(b.parent);
        const owner = endOwnerMap.get(b.parent);
        if (!owner || owner.nodeId !== dec.parentNode) return false;
      }
      if (b.state !== 'excluded') {
        for (const t of b.targets) {
          if ('boundary' in t && !childBounds.has(t.boundary)) return false;
          if ('node' in t && !childNodes.has(t.node)) return false;
        }
      }
    }
  }

  // Reachability & acyclicity from root for all non-FEO/non-NODE_TREE diagrams
  const reachable = new Set<DiagramId>([model.root]);
  const stack: DiagramId[] = [model.root];
  while (stack.length > 0) {
    const curr = stack.pop()!;
    const kids = childrenByParentDiagram.get(curr) ?? [];
    for (const kid of kids) {
      if (reachable.has(kid)) return false; // cycle
      reachable.add(kid);
      stack.push(kid);
    }
  }

  for (const d of model.diagrams) {
    if (
      d.notation !== 'FEO' &&
      d.notation !== 'NODE_TREE' &&
      d.notation !== 'TEXT_ONLY' &&
      d.notation !== 'ORG_CHART'
    ) {
      if (!reachable.has(d.id)) return false;
    }
  }

  // Presentation reference integrity
  for (const nodeId of Object.keys(doc.presentation.nodes)) {
    if (!allNodeMap.has(nodeId as NodeId)) return false;
  }

  return true;
}

export function decodeProjectDocument(raw: unknown): Result<ProjectDocument, OpenFileError> {
  const migrated = migrateToLatest(raw);
  if (!migrated.ok) {
    return err(migrated.error);
  }
  const parsed = projectDocumentSchema.safeParse(migrated.value);
  if (!parsed.success) {
    return err('invalidStructure');
  }
  if (!validateStructure(parsed.data)) {
    return err('invalidStructure');
  }
  return ok(parsed.data);
}
