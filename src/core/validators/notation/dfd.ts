import type { Concept, Decomposition, Diagram, Diagnostic, NodeId, ProcessModel } from '@/core/schema';

function expandConceptParts(
  conceptId: string,
  conceptsById: ReadonlyMap<string, Concept>,
): Set<string> {
  const family = new Set<string>();
  const queue = [conceptId];
  while (queue.length > 0) {
    const id = queue.shift()!;
    if (family.has(id)) continue;
    family.add(id);
    const concept = conceptsById.get(id);
    if (concept?.kind === 'flow') {
      for (const p of concept.parts) queue.push(p);
    }
  }
  return family;
}

export function checkDfdDiagram(
  diagram: Diagram,
  model: ProcessModel,
  parentDec: Decomposition | undefined,
  conceptsById: ReadonlyMap<string, Concept>,
  issues: Diagnostic[],
): void {
  const nodeById = new Map(diagram.nodes.map((n) => [n.id, n]));
  const inCount = new Map<NodeId, number>();
  const outCount = new Map<NodeId, number>();

  for (const node of diagram.nodes) {
    inCount.set(node.id, 0);
    outCount.set(node.id, 0);
  }

  for (const rel of diagram.relations) {
    if (rel.kind !== 'dataFlow') continue;

    if ('node' in rel.from.at) {
      outCount.set(rel.from.at.node, (outCount.get(rel.from.at.node) ?? 0) + 1);
    }
    if ('node' in rel.to.at) {
      inCount.set(rel.to.at.node, (inCount.get(rel.to.at.node) ?? 0) + 1);
    }

    if ('node' in rel.from.at && 'node' in rel.to.at) {
      const fromNode = nodeById.get(rel.from.at.node);
      const toNode = nodeById.get(rel.to.at.node);
      if (!fromNode || !toNode) continue;

      if (fromNode.kind === 'external' && toNode.kind === 'external') {
        issues.push({
          ruleId: 'DFD-001',
          severity: 'error',
          diagramId: diagram.id,
          subject: rel.id,
          related: [fromNode.id, toNode.id],
          messageKey: 'dfd.flow.external-to-external',
          params: {},
        });
      } else if (fromNode.kind === 'store' && toNode.kind === 'store') {
        issues.push({
          ruleId: 'DFD-003',
          severity: 'error',
          diagramId: diagram.id,
          subject: rel.id,
          related: [fromNode.id, toNode.id],
          messageKey: 'dfd.flow.store-to-store',
          params: {},
        });
      } else if (
        (fromNode.kind === 'external' && toNode.kind === 'store') ||
        (fromNode.kind === 'store' && toNode.kind === 'external')
      ) {
        issues.push({
          ruleId: 'DFD-002',
          severity: 'error',
          diagramId: diagram.id,
          subject: rel.id,
          related: [fromNode.id, toNode.id],
          messageKey: 'dfd.flow.external-store',
          params: {},
        });
      }
    }
  }

  for (const node of diagram.nodes) {
    const incoming = inCount.get(node.id) ?? 0;
    const outgoing = outCount.get(node.id) ?? 0;

    if (node.kind === 'process') {
      if (incoming > 0 && outgoing === 0) {
        issues.push({
          ruleId: 'DFD-004',
          severity: 'warning',
          diagramId: diagram.id,
          subject: node.id,
          related: [],
          messageKey: 'dfd.process.black-hole',
          params: { incoming },
        });
      } else if (outgoing > 0 && incoming === 0) {
        issues.push({
          ruleId: 'DFD-005',
          severity: 'warning',
          diagramId: diagram.id,
          subject: node.id,
          related: [],
          messageKey: 'dfd.process.miracle',
          params: { outgoing },
        });
      }
    } else if (node.kind === 'store') {
      if ((incoming === 0 && outgoing > 0) || (outgoing === 0 && incoming > 0)) {
        issues.push({
          ruleId: 'DFD-006',
          severity: 'warning',
          diagramId: diagram.id,
          subject: node.id,
          related: [],
          messageKey: 'dfd.store.unbalanced-io',
          params: { incoming, outgoing },
        });
      }
    }
  }

  if (!parentDec) return;

  // Parent-child DFD balancing: verify bound targets have matching flows/boundaries or bundled parts
  const parentDiagram = model.diagrams.find((d) =>
    d.nodes.some((n) => n.id === parentDec.parentNode),
  );
  if (!parentDiagram) return;

  const parentEndConcept = new Map<string, string>();
  for (const rel of parentDiagram.relations) {
    if (rel.kind === 'segment' || rel.kind === 'dataFlow') {
      parentEndConcept.set(rel.from.id, rel.concept);
      parentEndConcept.set(rel.to.id, rel.concept);
    }
  }

  const boundaryById = new Map(diagram.boundaries.map((b) => [b.id, b]));
  for (const binding of parentDec.bindings) {
    if (binding.state !== 'bound') continue;
    const expectedConcept = parentEndConcept.get(binding.parent);
    if (!expectedConcept) continue;
    const allowedFamily = expandConceptParts(expectedConcept, conceptsById);

    const anyMatch = binding.targets.some((target) => {
      if ('boundary' in target) {
        const b = boundaryById.get(target.boundary);
        return b ? allowedFamily.has(b.concept) : false;
      }
      const tgtNode = nodeById.get(target.node);
      if (!tgtNode) return false;
      if ((tgtNode.kind === 'external' || tgtNode.kind === 'store') && allowedFamily.has(tgtNode.concept)) {
        return true;
      }
      return diagram.relations.some(
        (r) =>
          r.kind === 'dataFlow' &&
          allowedFamily.has(r.concept) &&
          (('node' in r.from.at && r.from.at.node === target.node) ||
            ('node' in r.to.at && r.to.at.node === target.node)),
      );
    });

    if (!anyMatch) {
      issues.push({
        ruleId: 'DFD-007',
        severity: 'warning',
        diagramId: diagram.id,
        subject: binding.id,
        related: [parentDec.parentNode],
        messageKey: 'dfd.balance.parent-mismatch',
        params: { role: binding.role, order: binding.order },
      });
    }
  }
}
