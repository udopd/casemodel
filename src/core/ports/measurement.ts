import type { FontKey } from '../schema/common/primitives';

export interface TextMeasurementRequest {
  text: string;
  font: FontKey;
  fontSize: number;
  maxWidth?: number;
}

export interface TextSize {
  width: number;
  height: number;
  lines: string[];
}

export interface TextMeasurementPort {
  measure(req: TextMeasurementRequest): TextSize;
}
