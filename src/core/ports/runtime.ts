import type { ISODateTime } from '../schema/common/primitives';
import type { FontKey } from '../schema/geometry/scene';

export interface ClockPort {
  nowIso(): ISODateTime;
}

export interface IdGeneratorPort {
  nextId(prefix: string): string;
}

export interface TextMeasurement {
  readonly width: number;
  readonly height: number;
}

export interface TextMeasurementPort {
  measureText(text: string, font: FontKey, fontSize: number, maxWidth?: number): TextMeasurement;
}
