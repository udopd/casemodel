import type { ISODateTime } from '../schema/common/primitives';

export interface ClockPort {
  nowIso(): ISODateTime;
}

export interface IdGeneratorPort {
  nextId(prefix: string): string;
}
