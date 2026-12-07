import type { Diagnostic } from '../../schema/common/diagnostics';
import { asEntityId, type ConceptId } from '../../schema/common/ids';
import type { Diagram } from '../../schema/process/diagram';
import type { ProcessModel } from '../../schema/process/document';

export function validateIdef0Diagram(
  model: ProcessModel,
  diagram: Diagram,
  isRoot: boolean,
): Diagnostic[] {
  // FEO diagrams are exposition-only and exempt from strict IDEF0 rules
  if (diagram.notation !== 'IDEF0') return [];

  const issues: Diagnostic[] = [];
  const activities = diagram.nodes.filter((n) => n.kind === 'activity');
  const concepts = new Map<ConceptId, string>();
  for (const c of model.dictionary) {
    concepts.set(c.id, c.name);
  }

  // IDEF0-001: Context diagram A-0 must contain exactly 1 activity
  if (isRoot) {
    if (activities.length !== 1) {
      issues.push({
        ruleId: 'IDEF0-001',
        severity: 'error',
        diagramId: diagram.id,
        subject: asEntityId(activities[0]?.id ?? diagram.id),
        related: activities.map((a) => asEntityId(a.id)),
        messageKey: 'diag.idef0.contextActivityCount',
        params: { count: activities.length },
      });
    }
  } else {
    // IDEF0-002: Decomposition diagram must contain 3..6 activities (BPwin allows 2..8 with warning outside 3..6)
    if (activities.length < 3 || activities.length > 6) {
      issues.push({
        ruleId: 'IDEF0-002',
        severity: 'warning',
        diagramId: diagram.id,
        subject: asEntityId(activities[0]?.id ?? diagram.id),
        related: activities.map((a) => asEntityId(a.id)),
        messageKey: 'diag.idef0.decompositionActivityCount',
        params: { count: activities.length, min: 3, max: 6 },
      });
    }
  }

  // IDEF0-003 & IDEF0-004: ICOM endpoint sides
  for (const rel of diagram.relations) {
    if (rel.kind !== 'segment') continue;

    // Source from a node must leave via 'right' (Output) or 'bottom' if call role
    if ('node' in rel.from.at) {
      const isCall = rel.role === 'call' && rel.from.at.side === 'bottom';
      if (rel.from.at.side !== 'right' && !isCall) {
        issues.push({
          ruleId: 'IDEF0-003',
          severity: 'error',
          diagramId: diagram.id,
          subject: asEntityId(rel.id),
          related: [asEntityId(rel.from.at.node), asEntityId(rel.id)],
          messageKey: 'diag.idef0.invalidSourceSide',
          params: {
            side: rel.from.at.side,
            arrow: concepts.get(rel.concept) ?? '',
          },
        });
      }
    }

    // Target at a node must enter via 'left' (I), 'top' (C), or 'bottom' (M), never 'right' (O)
    if ('node' in rel.to.at) {
      if (rel.to.at.side === 'right') {
        issues.push({
          ruleId: 'IDEF0-004',
          severity: 'error',
          diagramId: diagram.id,
          subject: asEntityId(rel.id),
          related: [asEntityId(rel.to.at.node), asEntityId(rel.id)],
          messageKey: 'diag.idef0.invalidTargetSide',
          params: {
            side: rel.to.at.side,
            arrow: concepts.get(rel.concept) ?? '',
          },
        });
      }
    }

    // Boundary source cannot originate from right edge unless feedback; boundary target cannot land on left/top/bottom as output?
    if ('boundary' in rel.from.at) {
      const b = diagram.boundaries.find((x) => x.id === (rel.from.at as { boundary: string }).boundary);
      if (b && b.side === 'right') {
        issues.push({
          ruleId: 'IDEF0-003',
          severity: 'error',
          diagramId: diagram.id,
          subject: asEntityId(rel.id),
          related: [asEntityId(b.id), asEntityId(rel.id)],
          messageKey: 'diag.idef0.invalidBoundarySource',
          params: { side: b.side, arrow: concepts.get(rel.concept) ?? '' },
        });
      }
    }
    if ('boundary' in rel.to.at) {
      const b = diagram.boundaries.find((x) => x.id === (rel.to.at as { boundary: string }).boundary);
      if (b && b.side !== 'right' && b.side !== 'bottom') {
        issues.push({
          ruleId: 'IDEF0-004',
          severity: 'error',
          diagramId: diagram.id,
          subject: asEntityId(rel.id),
          related: [asEntityId(b.id), asEntityId(rel.id)],
          messageKey: 'diag.idef0.invalidBoundaryTarget',
          params: { side: b.side, arrow: concepts.get(rel.concept) ?? '' },
        });
      }
    }
  }

  // IDEF0-005: Branch / Join vertex degree completeness
  for (const net of diagram.networks) {
    for (const v of net.vertices) {
      let inCount = 0;
      let outCount = 0;
      for (const rel of diagram.relations) {
        if (rel.kind !== 'segment') continue;
        if ('vertex' in rel.to.at && rel.to.at.vertex === v.id) inCount += 1;
        if ('vertex' in rel.from.at && rel.from.at.vertex === v.id) outCount += 1;
      }
      if (v.kind === 'branch' && (inCount !== 1 || outCount < 2)) {
        issues.push({
          ruleId: 'IDEF0-005',
          severity: 'warning',
          diagramId: diagram.id,
          subject: asEntityId(v.id),
          related: [asEntityId(v.id)],
          messageKey: 'diag.idef0.incompleteBranch',
          params: { incoming: inCount, outgoing: outCount },
        });
      }
      if (v.kind === 'join' && (inCount < 2 || outCount !== 1)) {
        issues.push({
          ruleId: 'IDEF0-005',
          severity: 'warning',
          diagramId: diagram.id,
          subject: asEntityId(v.id),
          related: [asEntityId(v.id)],
          messageKey: 'diag.idef0.incompleteJoin',
          params: { incoming: inCount, outgoing: outCount },
        });
      }
    }
  }

  // IDEF0-006: Unresolved / pending / orphan boundary bindings targeting this diagram
  for (const dec of model.decompositions) {
    if (dec.child !== diagram.id) continue;
    for (const binding of dec.bindings) {
      if (binding.state === 'pending' || binding.state === 'orphan') {
        const subject =
          binding.targets[0] && 'boundary' in binding.targets[0]
            ? asEntityId(binding.targets[0].boundary)
            : asEntityId(dec.id);
        issues.push({
          ruleId: 'IDEF0-006',
          severity: 'warning',
          diagramId: diagram.id,
          subject,
          related: [asEntityId(dec.parentNode), asEntityId(binding.id)],
          messageKey:
            binding.state === 'orphan'
              ? 'diag.idef0.orphanBinding'
              : 'diag.idef0.pendingBinding',
          params: { role: binding.role, order: binding.order },
        });
      }
    }
  }

  // Also check unconnected non-tunneled boundaries on non-root diagrams
  if (!isRoot) {
    for (const b of diagram.boundaries) {
      const hasRel = diagram.relations.some(
        (r) =>
          ('boundary' in r.from.at && r.from.at.boundary === b.id) ||
          ('boundary' in r.to.at && r.to.at.boundary === b.id),
      );
      if (!hasRel && !b.tunnelAbove) {
        issues.push({
          ruleId: 'IDEF0-006',
          severity: 'warning',
          diagramId: diagram.id,
          subject: asEntityId(b.id),
          related: [asEntityId(b.id)],
          messageKey: 'diag.idef0.unconnectedBoundary',
          params: { name: concepts.get(b.concept) ?? '' },
        });
      }
    }
  }

  return issues;
}
