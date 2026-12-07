import type { Job } from '../schema/geometry/scene';
import type { Result } from './result';

export type JobReply<T, E> = {
  job: Job;
  result: Result<T, E>;
};

export interface IdGeneratorPort {
  nextId(prefix?: string): string;
}

export interface ClockPort {
  nowIso(): string;
}

export interface AsyncComputePort {
  runJob<T, E>(job: Job, fn: () => Promise<Result<T, E>>): Promise<JobReply<T, E>>;
  cancelJob(jobId: string): void;
}
