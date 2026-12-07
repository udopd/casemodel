import { err, type Result } from '../ports/result';
import type { Change, Edit, EditError } from '../schema/commands/actions';
import type { ProjectDocument } from '../schema/project';
import { validateStructure } from '../validators/structure';
import { applyCoreAction } from './commands/core-commands';
import { applyExtendedAction } from './commands/extended-commands';

export function applyEdit(
  doc: ProjectDocument,
  edit: Edit,
): Result<Change | 'unchanged', EditError> {
  const model = doc.models[0];
  if (
    edit.base.projectId !== doc.id ||
    edit.base.modelId !== model.id ||
    edit.base.revision !== doc.revision
  ) {
    return err({ code: 'stale' });
  }

  const action = edit.action;
  const result =
    action.kind === 'createNode' ||
    action.kind === 'connect' ||
    action.kind === 'reconnect' ||
    action.kind === 'moveNodes' ||
    action.kind === 'decompose' ||
    action.kind === 'deleteSelection' ||
    action.kind === 'deleteConcept'
      ? applyCoreAction(doc, edit, action)
      : applyExtendedAction(doc, edit, action);

  if (!result.ok || result.value === 'unchanged') {
    return result;
  }

  if (!validateStructure(result.value.next)) {
    return err({ code: 'invalidStructure' });
  }

  return result;
}
