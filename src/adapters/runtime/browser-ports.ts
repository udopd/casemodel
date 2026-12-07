import type { ClockPort, IdGeneratorPort } from '../../core/ports/jobs';

export class BrowserIdGenerator implements IdGeneratorPort {
  private counter = 0;

  nextId(prefix = 'id'): string {
    this.counter += 1;
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `${prefix}_${crypto.randomUUID().slice(0, 8)}_${this.counter}`;
    }
    return `${prefix}_${Date.now().toString(36)}_${this.counter}`;
  }
}

export class BrowserClock implements ClockPort {
  nowIso(): string {
    return new Date().toISOString();
  }
}
