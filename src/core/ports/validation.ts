import type { Diagnostic, Job, JobReply } from '../schema/common/diagnostics';
import type { ProjectDocument } from '../schema/process/document';

export interface WholeModelCheckValue {
  readonly coverage: 'wholeModel';
  readonly issues: Diagnostic[];
}

export type CheckModelError = 'cancelled' | 'failed';

export interface CheckModelPort {
  check(
    job: Job,
    frozenDoc: ProjectDocument,
  ): Promise<JobReply<WholeModelCheckValue, CheckModelError>> | JobReply<WholeModelCheckValue, CheckModelError>;
}
