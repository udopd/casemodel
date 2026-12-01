import type { ClockPort, IdGeneratorPort } from '@/core/ports';
import { isoDateTimeSchema, type ISODateTime } from '@/core/schema';

/**
 * Browser clock implementation injected at the application boundary.
 */
export const browserClockPort: ClockPort = {
  nowIso(): ISODateTime {
    return isoDateTimeSchema.parse(new Date().toISOString());
  },
};

/**
 * Browser ID generator using Web Crypto where available.
 */
export const browserIdGeneratorPort: IdGeneratorPort = {
  nextId(prefix: string): string {
    if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
      return `${prefix}_${globalThis.crypto.randomUUID().replaceAll('-', '').slice(0, 12)}`;
    }
    return `${prefix}_${Math.random().toString(36).slice(2, 12)}`;
  },
};
