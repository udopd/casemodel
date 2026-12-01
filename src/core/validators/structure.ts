import {
  err,
  migrateAndParseDocumentShape,
  ok,
  type Concept,
  type Decomposition,
  type Diagram,
  type DiagramId,
  type End,
  type EnvelopeHeaderError,
  type Node,
  type NodeId,
  type ProcessModel,
  type ProjectDocument,
  type Result,
} from '@/core/schema';

export interface StructureIssue {
  readonly code:
    | 'duplicate_id'
    | 'missing_reference'
    | 'invalid_root'
    | 'hierarchy_cycle'
    | 'unreachable_diagram'
    | 'duplicate_decomposition'
    | 'invalid_vocabulary'
    | 'invalid_composition_cycle'
    | 'invalid_endpoint_scope'
    | 'self_end_id_collision'
    | 'invalid_binding'
    | 'invalid_presentation';
  readonly subjectId?: string;
  readonly detail: string;
}

function registerUniqueId(seen: Set<string>, id: string, issues: StructureIssue[], detail: string): void {
  if (seen.has(id)) {
    issues.push({ code: 'duplicate_id', subjectId: id, detail });
    return;
  }
  seen.add(id);
}

function validateEndTarget(
  end: End,
  diagram: Diagram,
  nodeIds: Set<string>,
  boundaryIds: Set<string>,
  networkVertices: Map<string, string>,
  expectedNetworkId: string | null,
  issues: StructureIssue[],
): void {
  if ('node' in end.at) {
    if (!nodeIds.has(end.at.node)) {
      issues.push({
        code: 'invalid_endpoint_scope',
        subjectId: end.id,
        detail: `Endpoint node ${end.at.node} is missing from diagram ${diagram.id}.`,
      });
    }
    return;
  }
  if ('boundary' in end.at) {
    if (!boundaryIds.has(end.at.boundary)) {
      issues.push({
        code: 'invalid_endpoint_scope',
        subjectId: end.id,
        detail: `Endpoint boundary ${end.at.boundary} is missing from diagram ${diagram.id}.`,
      });
    }
    return;
  }
  const ownerNet = networkVertices.get(end.at.vertex);
  if (!ownerNet) {
    issues.push({
      code: 'invalid_endpoint_scope',
      subjectId: end.id,
      detail: `Endpoint vertex ${end.at.vertex} is missing from diagram ${diagram.id}.`,
    });
  } else if (expectedNetworkId !== null && ownerNet !== expectedNetworkId) {
    issues.push({
      code: 'invalid_endpoint_scope',
      subjectId: end.id,
      detail: `Segment vertex ${end.at.vertex} belongs to network ${ownerNet} instead of ${expectedNetworkId}.`,
    });
  }
}

function validateCompositionAcyclicity(
  conceptsById: Map<string, Concept>,
  issues: StructureIssue[],
): void {
  const state = new Map<string, 'visiting' | 'visited'>();

  function dfs(id: string): void {
    const current = state.get(id);
    if (current === 'visited') return;
    if (current === 'visiting') {
      issues.push({
        code: 'invalid_composition_cycle',
        subjectId: id,
        detail: `Flow concept composition cycle detected at ${id}.`,
      });
      return;
    }

    const concept = conceptsById.get(id);
    if (!concept || concept.kind !== 'flow') return;

    state.set(id, 'visiting');
    for (const partId of concept.parts) {
      const part = conceptsById.get(partId);
      if (!part || part.kind !== 'flow') {
        issues.push({
          code: 'missing_reference',
          subjectId: id,
          detail: `Flow concept ${id} references missing or non-flow part ${partId}.`,
        });
      } else {
        dfs(partId);
      }
    }
    state.set(id, 'visited');
  }

  for (const id of conceptsById.keys()) {
    dfs(id);
  }
}

function isPolicyCompatible(parentNode: Node, childDiagram: Diagram, policy: Decomposition['policy']): boolean {
  if (parentNode.kind === 'activity') {
    if (policy === 'icom') return childDiagram.notation === 'IDEF0';
    if (policy === 'toDfd') return childDiagram.notation === 'DFD';
    if (policy === 'toIdef3') return childDiagram.notation === 'IDEF3';
    return false;
  }
  if (parentNode.kind === 'process') {
    return policy === 'balance' && childDiagram.notation === 'DFD';
  }
  if (parentNode.kind === 'uow') {
    return policy === 'scenario' && childDiagram.notation === 'IDEF3';
  }
  return false;
}

function validateProcessModelStructure(
  model: ProcessModel,
  globalIds: Set<string>,
  issues: StructureIssue[],
): {
  nodeMap: Map<NodeId, { diagram: Diagram; node: Node }>;
  diagramMap: Map<DiagramId, Diagram>;
  boundaryIds: Set<string>;
  vertexIds: Set<string>;
  endIds: Set<string>;
  relationIds: Set<string>;
  conceptIds: Set<string>;
  entityIds: Set<string>;
} {
  registerUniqueId(globalIds, model.id, issues, `Duplicate model id ${model.id}.`);

  const conceptsById = new Map<string, Concept>();
  const conceptIds = new Set<string>();
  const entityIds = new Set<string>();

  for (const concept of model.dictionary) {
    registerUniqueId(globalIds, concept.id, issues, `Duplicate concept id ${concept.id}.`);
    conceptsById.set(concept.id, concept);
    conceptIds.add(concept.id);
    entityIds.add(concept.id);
  }
  validateCompositionAcyclicity(conceptsById, issues);

  const diagramMap = new Map<DiagramId, Diagram>();
  const nodeMap = new Map<NodeId, { diagram: Diagram; node: Node }>();
  const boundaryIds = new Set<string>();
  const vertexIds = new Set<string>();
  const endIds = new Set<string>();
  const relationIds = new Set<string>();

  for (const diagram of model.diagrams) {
    registerUniqueId(globalIds, diagram.id, issues, `Duplicate diagram id ${diagram.id}.`);
    diagramMap.set(diagram.id, diagram);
    entityIds.add(diagram.id);

    const localNodes = new Set<string>();
    const localBoundaries = new Set<string>();
    const localNetworks = new Set<string>();
    const localVertexNetwork = new Map<string, string>();

    for (const node of diagram.nodes) {
      registerUniqueId(globalIds, node.id, issues, `Duplicate node id ${node.id}.`);
      localNodes.add(node.id);
      nodeMap.set(node.id, { diagram, node });
      entityIds.add(node.id);

      if (diagram.notation === 'IDEF0' && node.kind !== 'activity') {
        issues.push({
          code: 'invalid_vocabulary',
          subjectId: node.id,
          detail: `IDEF0 diagram ${diagram.id} cannot contain node kind ${node.kind}.`,
        });
      }
      if (diagram.notation === 'DFD' && !['process', 'external', 'store'].includes(node.kind)) {
        issues.push({
          code: 'invalid_vocabulary',
          subjectId: node.id,
          detail: `DFD diagram ${diagram.id} cannot contain node kind ${node.kind}.`,
        });
      }
      if (diagram.notation === 'IDEF3' && !['uow', 'junction', 'referent'].includes(node.kind)) {
        issues.push({
          code: 'invalid_vocabulary',
          subjectId: node.id,
          detail: `IDEF3 diagram ${diagram.id} cannot contain node kind ${node.kind}.`,
        });
      }

      if (node.kind === 'external' || node.kind === 'store') {
        const concept = conceptsById.get(node.concept);
        if (!concept || concept.kind !== node.kind) {
          issues.push({
            code: 'missing_reference',
            subjectId: node.id,
            detail: `DFD ${node.kind} ${node.id} requires concept of kind ${node.kind}.`,
          });
        }
      }
    }

    if (diagram.notation === 'IDEF3' && diagram.boundaries.length > 0) {
      issues.push({
        code: 'invalid_vocabulary',
        subjectId: diagram.id,
        detail: `IDEF3 diagram ${diagram.id} cannot own flow boundaries.`,
      });
    }

    for (const boundary of diagram.boundaries) {
      registerUniqueId(globalIds, boundary.id, issues, `Duplicate boundary id ${boundary.id}.`);
      localBoundaries.add(boundary.id);
      boundaryIds.add(boundary.id);
      entityIds.add(boundary.id);

      const concept = conceptsById.get(boundary.concept);
      if (!concept || concept.kind !== 'flow') {
        issues.push({
          code: 'missing_reference',
          subjectId: boundary.id,
          detail: `Boundary ${boundary.id} must reference a flow concept.`,
        });
      }
    }

    if (diagram.notation !== 'IDEF0' && diagram.networks.length > 0) {
      issues.push({
        code: 'invalid_vocabulary',
        subjectId: diagram.id,
        detail: `Only IDEF0 diagrams can own arrow networks (${diagram.id}).`,
      });
    }

    for (const network of diagram.networks) {
      registerUniqueId(globalIds, network.id, issues, `Duplicate network id ${network.id}.`);
      localNetworks.add(network.id);
      entityIds.add(network.id);
      for (const vertex of network.vertices) {
        registerUniqueId(globalIds, vertex.id, issues, `Duplicate vertex id ${vertex.id}.`);
        localVertexNetwork.set(vertex.id, network.id);
        vertexIds.add(vertex.id);
        entityIds.add(vertex.id);
      }
    }

    for (const relation of diagram.relations) {
      registerUniqueId(globalIds, relation.id, issues, `Duplicate relation id ${relation.id}.`);
      relationIds.add(relation.id);
      entityIds.add(relation.id);

      if (relation.from.id === relation.to.id) {
        issues.push({
          code: 'self_end_id_collision',
          subjectId: relation.id,
          detail: `Relation ${relation.id} must own two distinct EndIds.`,
        });
      }
      registerUniqueId(globalIds, relation.from.id, issues, `Duplicate end id ${relation.from.id}.`);
      registerUniqueId(globalIds, relation.to.id, issues, `Duplicate end id ${relation.to.id}.`);
      endIds.add(relation.from.id);
      endIds.add(relation.to.id);
      entityIds.add(relation.from.id);
      entityIds.add(relation.to.id);

      if (diagram.notation === 'IDEF0' && relation.kind !== 'segment') {
        issues.push({
          code: 'invalid_vocabulary',
          subjectId: relation.id,
          detail: `IDEF0 diagram ${diagram.id} only permits segment relations.`,
        });
      }
      if (diagram.notation === 'DFD' && relation.kind !== 'dataFlow') {
        issues.push({
          code: 'invalid_vocabulary',
          subjectId: relation.id,
          detail: `DFD diagram ${diagram.id} only permits dataFlow relations.`,
        });
      }
      if (
        diagram.notation === 'IDEF3' &&
        !['precedence', 'relational', 'objectFlow'].includes(relation.kind)
      ) {
        issues.push({
          code: 'invalid_vocabulary',
          subjectId: relation.id,
          detail: `IDEF3 diagram ${diagram.id} cannot contain relation kind ${relation.kind}.`,
        });
      }

      let expectedNet: string | null = null;
      if (relation.kind === 'segment') {
        if (!localNetworks.has(relation.network)) {
          issues.push({
            code: 'missing_reference',
            subjectId: relation.id,
            detail: `Segment ${relation.id} references unknown network ${relation.network}.`,
          });
        } else {
          expectedNet = relation.network;
        }
      }

      if (relation.kind === 'segment' || relation.kind === 'dataFlow') {
        const concept = conceptsById.get(relation.concept);
        if (!concept || concept.kind !== 'flow') {
          issues.push({
            code: 'missing_reference',
            subjectId: relation.id,
            detail: `Relation ${relation.id} must reference a flow concept.`,
          });
        }
      }

      validateEndTarget(
        relation.from,
        diagram,
        localNodes,
        localBoundaries,
        localVertexNetwork,
        expectedNet,
        issues,
      );
      validateEndTarget(
        relation.to,
        diagram,
        localNodes,
        localBoundaries,
        localVertexNetwork,
        expectedNet,
        issues,
      );
    }
  }

  // Validate cross-diagram referent targets after collecting all nodes/diagrams
  for (const diagram of model.diagrams) {
    for (const node of diagram.nodes) {
      if (node.kind !== 'referent') continue;
      if ('node' in node.target && !nodeMap.has(node.target.node)) {
        issues.push({
          code: 'missing_reference',
          subjectId: node.id,
          detail: `Referent ${node.id} targets missing node ${node.target.node}.`,
        });
      } else if ('diagram' in node.target && !diagramMap.has(node.target.diagram)) {
        issues.push({
          code: 'missing_reference',
          subjectId: node.id,
          detail: `Referent ${node.id} targets missing diagram ${node.target.diagram}.`,
        });
      }
    }
  }

  // Root diagram validation
  const rootDiagram = diagramMap.get(model.root);
  if (!rootDiagram || rootDiagram.notation !== 'IDEF0') {
    issues.push({
      code: 'invalid_root',
      subjectId: model.root,
      detail: 'Process model root diagram must exist and use IDEF0 notation.',
    });
  }

  // Decomposition tree & binding validation
  const incomingCount = new Map<DiagramId, number>();
  for (const d of model.diagrams) incomingCount.set(d.id, 0);
  const decomposedParentNodes = new Set<NodeId>();
  const childrenByParentDiagram = new Map<DiagramId, DiagramId[]>();

  for (const dec of model.decompositions) {
    registerUniqueId(globalIds, dec.id, issues, `Duplicate decomposition id ${dec.id}.`);
    entityIds.add(dec.id);

    if (decomposedParentNodes.has(dec.parentNode)) {
      issues.push({
        code: 'duplicate_decomposition',
        subjectId: dec.parentNode,
        detail: `Node ${dec.parentNode} has more than one decomposition.`,
      });
    }
    decomposedParentNodes.add(dec.parentNode);

    const parentOwner = nodeMap.get(dec.parentNode);
    const childDiagram = diagramMap.get(dec.child);
    if (!parentOwner) {
      issues.push({
        code: 'missing_reference',
        subjectId: dec.id,
        detail: `Decomposition ${dec.id} references missing parent node ${dec.parentNode}.`,
      });
    }
    if (!childDiagram) {
      issues.push({
        code: 'missing_reference',
        subjectId: dec.id,
        detail: `Decomposition ${dec.id} references missing child diagram ${dec.child}.`,
      });
    }

    if (parentOwner && childDiagram) {
      if (dec.child === model.root) {
        issues.push({
          code: 'hierarchy_cycle',
          subjectId: dec.id,
          detail: `Root diagram ${model.root} cannot be a decomposition child.`,
        });
      }
      if (!isPolicyCompatible(parentOwner.node, childDiagram, dec.policy)) {
        issues.push({
          code: 'invalid_vocabulary',
          subjectId: dec.id,
          detail: `Policy ${dec.policy} incompatible with parent ${parentOwner.node.kind} and child ${childDiagram.notation}.`,
        });
      }
      incomingCount.set(childDiagram.id, (incomingCount.get(childDiagram.id) ?? 0) + 1);
      const siblings = childrenByParentDiagram.get(parentOwner.diagram.id) ?? [];
      siblings.push(childDiagram.id);
      childrenByParentDiagram.set(parentOwner.diagram.id, siblings);

      // Index parent node incidences and child target IDs
      const parentNodeEndIds = new Set<string>();
      for (const rel of parentOwner.diagram.relations) {
        if ('node' in rel.from.at && rel.from.at.node === dec.parentNode) {
          parentNodeEndIds.add(rel.from.id);
        }
        if ('node' in rel.to.at && rel.to.at.node === dec.parentNode) {
          parentNodeEndIds.add(rel.to.id);
        }
      }
      const childNodeIds = new Set(childDiagram.nodes.map((n) => n.id));
      const childBoundaryIds = new Set(childDiagram.boundaries.map((b) => b.id));
      const liveBoundParentEnds = new Set<string>();

      for (const binding of dec.bindings) {
        registerUniqueId(globalIds, binding.id, issues, `Duplicate binding id ${binding.id}.`);
        entityIds.add(binding.id);

        if (binding.state !== 'orphan') {
          if (!parentNodeEndIds.has(binding.parent)) {
            issues.push({
              code: 'invalid_binding',
              subjectId: binding.id,
              detail: `Live binding ${binding.id} references missing parent end ${binding.parent}.`,
            });
          }
          if (liveBoundParentEnds.has(binding.parent)) {
            issues.push({
              code: 'invalid_binding',
              subjectId: binding.id,
              detail: `Multiple live bindings reference parent end ${binding.parent}.`,
            });
          }
          liveBoundParentEnds.add(binding.parent);
        }

        if (binding.state === 'bound' && binding.targets.length === 0) {
          issues.push({
            code: 'invalid_binding',
            subjectId: binding.id,
            detail: `Bound binding ${binding.id} must have at least one child target.`,
          });
        }

        if (binding.state !== 'excluded') {
          for (const target of binding.targets) {
            if ('boundary' in target && !childBoundaryIds.has(target.boundary)) {
              issues.push({
                code: 'invalid_binding',
                subjectId: binding.id,
                detail: `Binding ${binding.id} targets missing child boundary ${target.boundary}.`,
              });
            }
            if ('node' in target && !childNodeIds.has(target.node)) {
              issues.push({
                code: 'invalid_binding',
                subjectId: binding.id,
                detail: `Binding ${binding.id} targets missing child node ${target.node}.`,
              });
            }
          }
        }
      }
    }
  }

  for (const [dgmId, count] of incomingCount.entries()) {
    if (dgmId === model.root && count !== 0) {
      issues.push({
        code: 'hierarchy_cycle',
        subjectId: dgmId,
        detail: `Root diagram ${dgmId} must have 0 incoming decompositions.`,
      });
    } else if (dgmId !== model.root && count !== 1) {
      issues.push({
        code: 'unreachable_diagram',
        subjectId: dgmId,
        detail: `Non-root diagram ${dgmId} must have exactly 1 incoming decomposition (found ${count}).`,
      });
    }
  }

  // Reachability + cycle check from root
  if (rootDiagram) {
    const visited = new Set<DiagramId>();
    const active = new Set<DiagramId>();

    function walkHierarchy(dId: DiagramId): void {
      if (active.has(dId)) {
        issues.push({
          code: 'hierarchy_cycle',
          subjectId: dId,
          detail: `Decomposition hierarchy cycle detected at ${dId}.`,
        });
        return;
      }
      if (visited.has(dId)) return;
      visited.add(dId);
      active.add(dId);
      for (const childId of childrenByParentDiagram.get(dId) ?? []) {
        walkHierarchy(childId);
      }
      active.delete(dId);
    }

    walkHierarchy(rootDiagram.id);

    for (const diagram of model.diagrams) {
      if (!visited.has(diagram.id)) {
        issues.push({
          code: 'unreachable_diagram',
          subjectId: diagram.id,
          detail: `Diagram ${diagram.id} is not reachable from root ${model.root}.`,
        });
      }
    }
  }

  return {
    nodeMap,
    diagramMap,
    boundaryIds,
    vertexIds,
    endIds,
    relationIds,
    conceptIds,
    entityIds,
  };
}

/**
 * Validates all structural invariants across a ProjectDocument (unique IDs, ownership,
 * acyclic decomposition tree, vocabulary, endpoints, and presentation hygiene).
 */
export function validateStructure(doc: ProjectDocument): Result<ProjectDocument, StructureIssue[]> {
  const issues: StructureIssue[] = [];
  const globalIds = new Set<string>();
  registerUniqueId(globalIds, doc.id, issues, `Duplicate project id ${doc.id}.`);

  const model = doc.models[0];
  if (!model) {
    return err([{ code: 'invalid_root', detail: 'ProjectDocument must contain one process model.' }]);
  }

  const index = validateProcessModelStructure(model, globalIds, issues);

  // Presentation integrity
  for (const nodeId of index.nodeMap.keys()) {
    if (!doc.presentation.nodes[nodeId]) {
      issues.push({
        code: 'invalid_presentation',
        subjectId: nodeId,
        detail: `Live node ${nodeId} is missing presentation bounds.`,
      });
    }
  }
  for (const presNodeId of Object.keys(doc.presentation.nodes)) {
    if (!index.nodeMap.has(presNodeId as NodeId)) {
      issues.push({
        code: 'invalid_presentation',
        subjectId: presNodeId,
        detail: `Presentation node entry ${presNodeId} does not belong to any live node.`,
      });
    }
  }
  for (const anchorId of Object.keys(doc.presentation.anchors)) {
    if (!index.boundaryIds.has(anchorId) && !index.vertexIds.has(anchorId)) {
      issues.push({
        code: 'invalid_presentation',
        subjectId: anchorId,
        detail: `Presentation anchor ${anchorId} has no live boundary or vertex.`,
      });
    }
  }
  for (const endId of Object.keys(doc.presentation.endOffsets)) {
    if (!index.endIds.has(endId)) {
      issues.push({
        code: 'invalid_presentation',
        subjectId: endId,
        detail: `Presentation endOffset ${endId} has no live End.`,
      });
    }
  }
  for (const relId of Object.keys(doc.presentation.relations)) {
    if (!index.relationIds.has(relId)) {
      issues.push({
        code: 'invalid_presentation',
        subjectId: relId,
        detail: `Presentation relation ${relId} has no live Relation.`,
      });
    }
  }
  for (const styleId of Object.keys(doc.presentation.styles)) {
    if (!index.entityIds.has(styleId) && styleId !== doc.id && styleId !== model.id) {
      issues.push({
        code: 'invalid_presentation',
        subjectId: styleId,
        detail: `Presentation style ${styleId} has no live owner.`,
      });
    }
  }
  for (const pageId of Object.keys(doc.presentation.pages)) {
    if (!index.diagramMap.has(pageId as DiagramId)) {
      issues.push({
        code: 'invalid_presentation',
        subjectId: pageId,
        detail: `Presentation page ${pageId} has no live diagram.`,
      });
    }
  }

  return issues.length === 0 ? ok(doc) : err(issues);
}

/**
 * Decodes an unknown JSON value through format/version checks, Zod shape validation,
 * and structural reference verification. Rejects corruption while preserving invalid notation drafts.
 */
export function decodeProjectDocument(raw: unknown): Result<ProjectDocument, EnvelopeHeaderError> {
  const shapeResult = migrateAndParseDocumentShape(raw);
  if (!shapeResult.ok) {
    return shapeResult;
  }

  const structureResult = validateStructure(shapeResult.value);
  if (!structureResult.ok) {
    return err('invalidStructure');
  }

  return ok(structureResult.value);
}
