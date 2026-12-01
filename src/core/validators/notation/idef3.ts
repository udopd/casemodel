import type { Diagram, Diagnostic, NodeId } from '@/core/schema';

export function checkIdef3Diagram(diagram: Diagram, issues: Diagnostic[]): void {
  const nodeById = new Map(diagram.nodes.map((n) => [n.id, n]));
  const inNeighbors = new Map<NodeId, Set<NodeId>>();
  const outNeighbors = new Map<NodeId, Set<NodeId>>();

  for (const node of diagram.nodes) {
    inNeighbors.set(node.id, new Set());
    outNeighbors.set(node.id, new Set());
    if (node.kind === 'referent' && 'unresolved' in node.target) {
      issues.push({
        ruleId: 'IDEF3-003',
        severity: 'warning',
        diagramId: diagram.id,
        subject: node.id,
        related: [],
        messageKey: 'idef3.referent.unresolved',
        params: { unresolvedId: node.target.unresolved },
      });
    }
  }

  for (const rel of diagram.relations) {
    // Only precedence and directed objectFlow count toward execution-flow branching degrees; cycles stay allowed.
    if (rel.kind !== 'precedence' && rel.kind !== 'objectFlow') continue;
    if (!('node' in rel.from.at) || !('node' in rel.to.at)) continue;

    const fromNode = nodeById.get(rel.from.at.node);
    const toNode = nodeById.get(rel.to.at.node);
    if (!fromNode || !toNode) continue;
    if (fromNode.kind === 'referent' || toNode.kind === 'referent') continue;

    outNeighbors.get(fromNode.id)?.add(toNode.id);
    inNeighbors.get(toNode.id)?.add(fromNode.id);
  }

  for (const node of diagram.nodes) {
    const inDeg = inNeighbors.get(node.id)?.size ?? 0;
    const outDeg = outNeighbors.get(node.id)?.size ?? 0;

    if (node.kind === 'uow') {
      if (inDeg > 1 || outDeg > 1) {
        issues.push({
          ruleId: 'IDEF3-001',
          severity: 'error',
          diagramId: diagram.id,
          subject: node.id,
          related: [],
          messageKey: 'idef3.uow.direct-branch',
          params: { inDeg, outDeg },
        });
      }
    } else if (node.kind === 'junction') {
      const validOut = node.intent === 'out' && inDeg === 1 && outDeg >= 2;
      const validIn = node.intent === 'in' && inDeg >= 2 && outDeg === 1;
      if (!validOut && !validIn) {
        issues.push({
          ruleId: 'IDEF3-002',
          severity: 'error',
          diagramId: diagram.id,
          subject: node.id,
          related: [],
          messageKey: 'idef3.junction.incomplete',
          params: { intent: node.intent, inDeg, outDeg },
        });
      }
    }
  }
}
