import type { Diagnostic } from '../../schema/common/diagnostics';
import { asEntityId, type NodeId } from '../../schema/common/ids';
import type { Diagram, Node } from '../../schema/process/diagram';

export function validateIdef3Diagram(diagram: Diagram): Diagnostic[] {
  if (diagram.notation !== 'IDEF3' && diagram.notation !== 'IDEF3_OSTN') {
    return [];
  }
  const issues: Diagnostic[] = [];
  const nodeMap = new Map<NodeId, Node>();
  for (const n of diagram.nodes) nodeMap.set(n.id, n);

  // Execution links: precedence + objectFlow (+ stateTransition in OSTN)
  // Relational links and links involving referents do not count toward execution branching.
  const outNeighbors = new Map<NodeId, Set<NodeId>>();
  const inNeighbors = new Map<NodeId, Set<NodeId>>();

  for (const rel of diagram.relations) {
    if (rel.kind === 'relational') continue;
    if (!('node' in rel.from.at) || !('node' in rel.to.at)) continue;
    const fromNode = nodeMap.get(rel.from.at.node);
    const toNode = nodeMap.get(rel.to.at.node);
    if (!fromNode || !toNode) continue;
    if (fromNode.kind === 'referent' || toNode.kind === 'referent') continue;
    if (fromNode.kind === 'note' || toNode.kind === 'note') continue;

    const outs = outNeighbors.get(fromNode.id) ?? new Set<NodeId>();
    outs.add(toNode.id);
    outNeighbors.set(fromNode.id, outs);

    const ins = inNeighbors.get(toNode.id) ?? new Set<NodeId>();
    ins.add(fromNode.id);
    inNeighbors.set(toNode.id, ins);
  }

  for (const n of diagram.nodes) {
    const inc = inNeighbors.get(n.id)?.size ?? 0;
    const out = outNeighbors.get(n.id)?.size ?? 0;

    if (n.kind === 'uow') {
      // IDEF3-001: Direct execution branching/merging at UOW
      if (inc > 1 || out > 1) {
        issues.push({
          ruleId: 'IDEF3-001',
          severity: 'error',
          diagramId: diagram.id,
          subject: asEntityId(n.id),
          related: [asEntityId(n.id)],
          messageKey: 'diag.idef3.directUowBranching',
          params: { name: n.name, incoming: inc, outgoing: out },
        });
      }
    } else if (n.kind === 'junction') {
      // IDEF3-002: Junction fan-in / fan-out degree validity
      const validOut = n.intent === 'out' && inc === 1 && out >= 2;
      const validIn = n.intent === 'in' && inc >= 2 && out === 1;
      if (!validOut && !validIn) {
        issues.push({
          ruleId: 'IDEF3-002',
          severity: 'error',
          diagramId: diagram.id,
          subject: asEntityId(n.id),
          related: [asEntityId(n.id)],
          messageKey: 'diag.idef3.invalidJunctionDegree',
          params: { op: n.op, intent: n.intent, incoming: inc, outgoing: out },
        });
      }
    } else if (n.kind === 'referent') {
      // IDEF3-003: Unresolved referent
      if ('unresolved' in n.target) {
        issues.push({
          ruleId: 'IDEF3-003',
          severity: 'warning',
          diagramId: diagram.id,
          subject: asEntityId(n.id),
          related: [asEntityId(n.id)],
          messageKey: 'diag.idef3.unresolvedReferent',
          params: { name: n.name, formerTarget: n.target.unresolved },
        });
      }
    } else if (n.kind === 'objectState') {
      // IDEF3-004: Disconnected OSTN state
      if (inc === 0 && out === 0) {
        issues.push({
          ruleId: 'IDEF3-004',
          severity: 'warning',
          diagramId: diagram.id,
          subject: asEntityId(n.id),
          related: [asEntityId(n.id)],
          messageKey: 'diag.idef3.disconnectedObjectState',
          params: { name: n.name },
        });
      }
    }
  }

  return issues;
}
