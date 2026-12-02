import type { Concept, Decomposition, Diagram, Diagnostic, ProcessModel } from '@/core/schema';

function expandConceptFamily(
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
      for (const partId of concept.parts) {
        queue.push(partId);
      }
    }
  }
  return family;
}

export function checkIdef0Diagram(
  diagram: Diagram,
  model: ProcessModel,
  parentDec: Decomposition | undefined,
  conceptsById: ReadonlyMap<string, Concept>,
  issues: Diagnostic[],
): void {
  const isRoot = diagram.id === model.root;
  const activityCount = diagram.nodes.filter((n) => n.kind === 'activity').length;

  if (isRoot && activityCount !== 1) {
    issues.push({
      ruleId: 'IDEF0-001',
      severity: 'error',
      diagramId: diagram.id,
      subject: diagram.nodes[0]?.id ?? diagram.id,
      related: [],
      messageKey: 'idef0.root.context-box-count',
      params: { count: activityCount },
    });
  } else if (!isRoot && (activityCount < 3 || activityCount > 6)) {
    issues.push({
      ruleId: 'IDEF0-002',
      severity: 'warning',
      diagramId: diagram.id,
      subject: diagram.id,
      related: [],
      messageKey: 'idef0.diagram.box-count-range',
      params: { count: activityCount },
    });
  }

  const vertexInCount = new Map<string, number>();
  const vertexOutCount = new Map<string, number>();
  for (const net of diagram.networks) {
    for (const v of net.vertices) {
      vertexInCount.set(v.id, 0);
      vertexOutCount.set(v.id, 0);
    }
  }

  for (const rel of diagram.relations) {
    if (rel.kind !== 'segment') continue;

    if ('node' in rel.from.at && rel.from.at.side !== 'right') {
      issues.push({
        ruleId: 'IDEF0-003',
        severity: 'error',
        diagramId: diagram.id,
        subject: rel.id,
        related: [rel.from.at.node],
        messageKey: 'idef0.segment.invalid-source-side',
        params: { side: rel.from.at.side },
      });
    }

    if ('node' in rel.to.at && rel.to.at.side === 'right') {
      issues.push({
        ruleId: 'IDEF0-004',
        severity: 'error',
        diagramId: diagram.id,
        subject: rel.id,
        related: [rel.to.at.node],
        messageKey: 'idef0.segment.invalid-target-side',
        params: { side: rel.to.at.side },
      });
    }

    if ('vertex' in rel.from.at) {
      vertexOutCount.set(rel.from.at.vertex, (vertexOutCount.get(rel.from.at.vertex) ?? 0) + 1);
    }
    if ('vertex' in rel.to.at) {
      vertexInCount.set(rel.to.at.vertex, (vertexInCount.get(rel.to.at.vertex) ?? 0) + 1);
    }
  }

  for (const net of diagram.networks) {
    for (const v of net.vertices) {
      const inDeg = vertexInCount.get(v.id) ?? 0;
      const outDeg = vertexOutCount.get(v.id) ?? 0;
      const validBranch = v.kind === 'branch' && inDeg === 1 && outDeg >= 2;
      const validJoin = v.kind === 'join' && inDeg >= 2 && outDeg === 1;
      if (!validBranch && !validJoin) {
        issues.push({
          ruleId: 'IDEF0-005',
          severity: 'warning',
          diagramId: diagram.id,
          subject: v.id,
          related: [],
          messageKey: 'idef0.vertex.incomplete',
          params: { kind: v.kind, inDeg, outDeg },
        });
      }
    }
  }

  if (!parentDec) return;

  const boundChildBoundaries = new Set<string>();
  const parentAllowedConcepts = new Set<string>();

  const parentDiagram = model.diagrams.find((d) =>
    d.nodes.some((n) => n.id === parentDec.parentNode),
  );
  const parentEndConcepts = new Map<string, string>();
  if (parentDiagram) {
    for (const rel of parentDiagram.relations) {
      if (rel.kind === 'segment' || rel.kind === 'dataFlow') {
        parentEndConcepts.set(rel.from.id, rel.concept);
        parentEndConcepts.set(rel.to.id, rel.concept);
      }
    }
  }

  for (const binding of parentDec.bindings) {
    if (binding.state === 'bound' || binding.state === 'pending') {
      const pConcept = parentEndConcepts.get(binding.parent);
      if (pConcept) {
        for (const cId of expandConceptFamily(pConcept, conceptsById)) {
          parentAllowedConcepts.add(cId);
        }
      }
      for (const target of binding.targets) {
        if ('boundary' in target) {
          boundChildBoundaries.add(target.boundary);
        }
      }
    }
  }

  for (const boundary of diagram.boundaries) {
    if (boundary.tunnelAbove) continue;
    const isBound = boundChildBoundaries.has(boundary.id);
    const matchesParentBundlePart = parentAllowedConcepts.has(boundary.concept);
    if (!isBound && !matchesParentBundlePart) {
      issues.push({
        ruleId: 'IDEF0-006',
        severity: 'warning',
        diagramId: diagram.id,
        subject: boundary.id,
        related: [],
        messageKey: 'idef0.boundary.missing-parent-counterpart',
        params: { side: boundary.side },
      });
    }
  }
}
