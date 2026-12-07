import type { Change, Edit, EditError } from '../schema/commands/actions';
import type { ProjectDocument } from '../schema/project';
import type { Result } from './result';

export interface EditingPort {
  apply(doc: ProjectDocument, edit: Edit): Result<Change | 'unchanged', EditError>;
}
