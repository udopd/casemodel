import type { Diagnostic } from '../schema/common/diagnostics';
import type { ProjectDocument } from '../schema/project';
import { validateDfdDiagram } from './notation/dfd';
import { validateIdef0Diagram } from './notation/idef0';
import { validateIdef3Diagram } from './notation/idef3';
import { validateStructure } from './structure';

export function checkModel(doc: ProjectDocument): Diagnostic[] {
  const model = doc.models[0];
  if (!model || !validateStructure(doc)) {
    return [];
  }

  const issues: Diagnostic[] = [];
  for (const diagram of model.diagrams) {
    const isRoot = diagram.id === model.root;
    if (diagram.notation === 'IDEF0') {
      issues.push(...validateIdef0Diagram(model, diagram, isRoot));
    } else if (diagram.notation === 'DFD') {
      issues.push(...validateDfdDiagram(model, diagram));
    } else if (diagram.notation === 'IDEF3' || diagram.notation === 'IDEF3_OSTN') {
      issues.push(...validateIdef3Diagram(diagram));
    }
  }

  issues.sort((a, b) => {
    if (a.severity !== b.severity) return a.severity === 'error' ? -1 : 1;
    if (a.ruleId !== b.ruleId) return a.ruleId.localeCompare(b.ruleId);
    if (a.diagramId !== b.diagramId) return a.diagramId.localeCompare(b.diagramId);
    return a.subject.localeCompare(b.subject);
  });

  return issues;
}
