import type { Diagnostic } from '../../schema/common/diagnostics';
import { asEntityId, type ConceptId, type NodeId } from '../../schema/common/ids';
import type { Diagram, Node } from '../../schema/process/diagram';
import type { ProcessModel } from '../../schema/process/document';

export function validateDfdDiagram(
  model: ProcessModel,
  diagram: Diagram,
): Diagnostic[] {
  if (diagram.notation !== 'DFD') return [];
  const issues: Diagnostic[] = [];

  const nodeMap = new Map<NodeId, Node>();
  for (const n of diagram.nodes) nodeMap.set(n.id, n);

  const conceptNames = new Map<ConceptId, string>();
  const conceptParts = new Map<ConceptId, ConceptId[]>();
  for (const c of model.dictionary) {
    conceptNames.set(c.id, c.name);
    if (c.kind === 'flow') conceptParts.set(c.id, c.parts);
  }

  const expandAtomicFlows = (cId: ConceptId, seen = new Set<ConceptId>()): Set<ConceptId> => {
    if (seen.has(cId)) return new Set();
    seen.add(cId);
    const parts = conceptParts.get(cId);
    if (!parts || parts.length === 0) return new Set([cId]);
    const out = new Set<ConceptId>();
    for (const p of parts) {
      for (const sub of expandAtomicFlows(p, seen)) out.add(sub);
    }
    return out;
  };

  const inCount = new Map<NodeId, number>();
  const outCount = new Map<NodeId, number>();

  for (const rel of diagram.relations) {
    if (rel.kind !== 'dataFlow') continue;

    const fromNode = 'node' in rel.from.at ? nodeMap.get(rel.from.at.node) : undefined;
    const toNode = 'node' in rel.to.at ? nodeMap.get(rel.to.at.node) : undefined;

    if (fromNode) outCount.set(fromNode.id, (outCount.get(fromNode.id) ?? 0) + 1);
    if (toNode) inCount.set(toNode.id, (inCount.get(toNode.id) ?? 0) + 1);

    if (fromNode && toNode) {
      // DFD-001: External <-> External
      if (fromNode.kind === 'external' && toNode.kind === 'external') {
        issues.push({
          ruleId: 'DFD-001',
          severity: 'error',
          diagramId: diagram.id,
          subject: asEntityId(rel.id),
          related: [asEntityId(fromNode.id), asEntityId(toNode.id)],
          messageKey: 'diag.dfd.externalToExternal',
          params: { flow: conceptNames.get(rel.concept) ?? '' },
        });
      }
      // DFD-002: External <-> Store
      if (
        (fromNode.kind === 'external' && toNode.kind === 'store') ||
        (fromNode.kind === 'store' && toNode.kind === 'external')
      ) {
        issues.push({
          ruleId: 'DFD-002',
          severity: 'error',
          diagramId: diagram.id,
          subject: asEntityId(rel.id),
          related: [asEntityId(fromNode.id), asEntityId(toNode.id)],
          messageKey: 'diag.dfd.externalToStore',
          params: { flow: conceptNames.get(rel.concept) ?? '' },
        });
      }
      // DFD-003: Store <-> Store
      if (fromNode.kind === 'store' && toNode.kind === 'store') {
        issues.push({
          ruleId: 'DFD-003',
          severity: 'error',
          diagramId: diagram.id,
          subject: asEntityId(rel.id),
          related: [asEntityId(fromNode.id), asEntityId(toNode.id)],
          messageKey: 'diag.dfd.storeToStore',
          params: { flow: conceptNames.get(rel.concept) ?? '' },
        });
      }
    }
  }

  for (const n of diagram.nodes) {
    const inc = inCount.get(n.id) ?? 0;
    const out = outCount.get(n.id) ?? 0;
    if (n.kind === 'process') {
      // DFD-004: Black hole (inputs > 0, outputs == 0)
      if (inc > 0 && out === 0) {
        issues.push({
          ruleId: 'DFD-004',
          severity: 'warning',
          diagramId: diagram.id,
          subject: asEntityId(n.id),
          related: [asEntityId(n.id)],
          messageKey: 'diag.dfd.blackHole',
          params: { name: n.name },
        });
      }
      // DFD-005: Miracle (outputs > 0, inputs == 0)
      if (out > 0 && inc === 0) {
        issues.push({
          ruleId: 'DFD-005',
          severity: 'warning',
          diagramId: diagram.id,
          subject: asEntityId(n.id),
          related: [asEntityId(n.id)],
          messageKey: 'diag.dfd.miracle',
          params: { name: n.name },
        });
      }
    } else if (n.kind === 'store') {
      // DFD-006: Store missing read or write
      if ((inc > 0 && out === 0) || (out > 0 && inc === 0)) {
        issues.push({
          ruleId: 'DFD-006',
          severity: 'warning',
          diagramId: diagram.id,
          subject: asEntityId(n.id),
          related: [asEntityId(n.id)],
          messageKey: 'diag.dfd.unbalancedStore',
          params: {
            name: conceptNames.get(n.concept) ?? '',
            direction: inc === 0 ? 'write' : 'read',
          },
        });
      }
    }
  }

  // DFD-007: Pending/orphan hybrid/balance bindings & compound flow composition check
  const parentDiagram = model.diagrams.find((d) =>
    model.decompositions.some(
      (dec) => dec.child === diagram.id && d.nodes.some((n) => n.id === dec.parentNode),
    ),
  );
  for (const dec of model.decompositions) {
    if (dec.child !== diagram.id) continue;
    for (const binding of dec.bindings) {
      if (binding.state === 'pending' || binding.state === 'orphan') {
        const subject =
          binding.targets[0] && 'boundary' in binding.targets[0]
            ? asEntityId(binding.targets[0].boundary)
            : asEntityId(dec.id);
        issues.push({
          ruleId: 'DFD-007',
          severity: 'warning',
          diagramId: diagram.id,
          subject,
          related: [asEntityId(dec.parentNode), asEntityId(binding.id)],
          messageKey:
            binding.state === 'orphan'
              ? 'diag.dfd.orphanBinding'
              : 'diag.dfd.pendingBinding',
          params: { role: binding.role, order: binding.order },
        });
      } else if (binding.state === 'bound' && dec.policy === 'balance' && parentDiagram) {
        const parentRel = parentDiagram.relations.find(
          (r) =>
            (r.kind === 'dataFlow' || r.kind === 'segment') &&
            (r.from.id === binding.parent || r.to.id === binding.parent),
        );
        if (parentRel && (parentRel.kind === 'dataFlow' || parentRel.kind === 'segment')) {
          const parentAtoms = expandAtomicFlows(parentRel.concept);
          const childAtoms = new Set<ConceptId>();
          for (const t of binding.targets) {
            if ('boundary' in t) {
              const b = diagram.boundaries.find((x) => x.id === t.boundary);
              if (b) {
                for (const a of expandAtomicFlows(b.concept)) childAtoms.add(a);
              }
            }
          }
          const missing = [...parentAtoms].some((a) => !childAtoms.has(a));
          if (missing && childAtoms.size > 0) {
            issues.push({
              ruleId: 'DFD-007',
              severity: 'warning',
              diagramId: diagram.id,
              subject: asEntityId(dec.id),
              related: [asEntityId(dec.parentNode), asEntityId(binding.id)],
              messageKey: 'diag.dfd.pendingBinding',
              params: { role: binding.role, order: binding.order },
            });
          }
        }
      }
    }
  }

  return issues;
}
