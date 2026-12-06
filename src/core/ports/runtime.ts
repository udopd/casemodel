import type { CheckModel } from './check';
import type { ISODateTime } from '../schema/common/primitives';

export interface ClockPort {
  nowIso(): ISODateTime;
}

export interface IdGeneratorPort {
  nextId(prefix: string): string;
}

/** Asynchronous execution of the canonical whole-model check. Geometry uses its own S2 ports. */
export interface AsyncComputePort {
  checkModel: (...args: Parameters<CheckModel>) => Promise<ReturnType<CheckModel>>;
}
