import type { Diagnostic } from '../schema/common/diagnostics';
import type { ProjectDocument } from '../schema/project';
import type { JobReply } from './jobs';
import type { Job } from '../schema/geometry/scene';

export type WholeModelCheckResult = {
  coverage: 'wholeModel';
  issues: Diagnostic[];
};

export interface CheckPort {
  check(
    job: Job,
    frozenDoc: ProjectDocument,
  ): Promise<JobReply<WholeModelCheckResult, 'cancelled' | 'failed'>>;
}
