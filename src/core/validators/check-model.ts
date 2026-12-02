import type { WholeModelCheckValue, CheckModelError } from '@/core/ports/validation';
import {
  err,
  ok,
  type Diagnostic,
  type EntityId,
  type Job,
  type JobReply,
  type ModelValidationSummary,
  type ProjectDocument,
} from '@/core/schema';
import { checkDfdDiagram } from './notation/dfd';
import { checkIdef0Diagram } from './notation/idef0';
import { checkIdef3Diagram } from './notation/idef3';
import { validateStructure } from './structure';

/**
 * Evaluates all notation, hierarchy, and binding diagnostics across the entire process model.
 */
export function checkWholeModel(
  job: Job,
  frozenDoc: ProjectDocument,
): JobReply<WholeModelCheckValue, CheckModelError> {
  if (
    job.projectId !== frozenDoc.id ||
    job.revision !== frozenDoc.revision ||
    frozenDoc.models.length !== 1
  ) {
    return { job, result: err('failed') };
  }

  const struct = validateStructure(frozenDoc);
  if (!struct.ok) {
    return { job, result: err('failed') };
  }

  const model = frozenDoc.models[0];
  if (!model || model.id !== job.modelId) {
    return { job, result: err('failed') };
  }

  const issues: Diagnostic[] = [];
  const conceptsById = new Map(model.dictionary.map((c) => [c.id, c]));
  const decByChildDiagram = new Map(model.decompositions.map((d) => [d.child, d]));

  for (const diagram of model.diagrams) {
    const parentDec = decByChildDiagram.get(diagram.id);
    if (diagram.notation === 'IDEF0') {
      checkIdef0Diagram(diagram, model, parentDec, conceptsById, issues);
    } else if (diagram.notation === 'DFD') {
      checkDfdDiagram(diagram, model, parentDec, conceptsById, issues);
    } else {
      checkIdef3Diagram(diagram, issues);
    }
  }

  for (const dec of model.decompositions) {
    for (const binding of dec.bindings) {
      if (binding.state === 'pending' || binding.state === 'orphan') {
        const subject: EntityId = binding.targets[0]
          ? 'boundary' in binding.targets[0]
            ? binding.targets[0].boundary
            : binding.targets[0].node
          : binding.id;
        issues.push({
          ruleId: 'MODEL-001',
          severity: 'warning',
          diagramId: dec.child,
          subject,
          related: [binding.id],
          messageKey: binding.state === 'orphan' ? 'model.binding.orphan' : 'model.binding.pending',
          params: { role: binding.role, order: binding.order },
        });
      }
    }
  }

  return {
    job,
    result: ok({
      coverage: 'wholeModel',
      issues,
    }),
  };
}

/**
 * Summarizes diagnostic results into the persistent status-bar state.
 * Green 'valid' is returned ONLY when checkedRevision matches currentRevision with 0 issues.
 */
export function summarizeModelValidation(
  issues: readonly Diagnostic[],
  checkedRevision: number | null,
  currentRevision: number,
  validationFailed: boolean,
): ModelValidationSummary {
  const errorCount = issues.filter((item) => item.severity === 'error').length;
  const warningCount = issues.filter((item) => item.severity === 'warning').length;

  if (validationFailed) {
    return {
      state: 'failed',
      errorCount,
      warningCount,
      checkedRevision,
      currentRevision,
      issues,
    };
  }

  if (checkedRevision === null || checkedRevision !== currentRevision) {
    return {
      state: 'checking',
      errorCount,
      warningCount,
      checkedRevision,
      currentRevision,
      issues,
    };
  }

  if (errorCount > 0) {
    return {
      state: 'errors',
      errorCount,
      warningCount,
      checkedRevision,
      currentRevision,
      issues,
    };
  }

  if (warningCount > 0) {
    return {
      state: 'warnings',
      errorCount,
      warningCount,
      checkedRevision,
      currentRevision,
      issues,
    };
  }

  return {
    state: 'valid',
    errorCount: 0,
    warningCount: 0,
    checkedRevision,
    currentRevision,
    issues,
  };
}
