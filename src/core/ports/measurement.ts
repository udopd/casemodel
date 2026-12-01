import type { Point, Rect, UInt } from "../schema/common/primitives.ts";
import { matchesJob, type DiagramJob, type JobReply } from "./jobs.ts";

export type FontKey = "inter-regular" | "inter-semibold" | "plex-mono-regular";
export type TextSpec = {
  text: string;
  font: FontKey;
  textSize: number;
  lineHeight: number;
  maxWidth: number | null;
};

export type TextMetrics = {
  width: number;
  height: number;
  lines: readonly {
    text: string;
    baseline: Point;
    advance: number;
    // Relative to the text block origin, including overhang. Blank lines can have no ink.
    inkBounds: Rect | null;
  }[];
};

export type MeasuredText = { spec: TextSpec; metrics: TextMetrics };
type MeasurementJob = DiagramJob<"place" | "scene">;
export type MeasurementRequest = { job: MeasurementJob; requestId: UInt; spec: TextSpec };
export type MeasurementError = { code: "fontUnavailable"; font: FontKey } | { code: "failed" | "cancelled" };
export type MeasurementReply = JobReply<TextMetrics, MeasurementError, MeasurementJob> & { requestId: UInt };

export interface MeasurementPort {
  measure(request: MeasurementRequest): Promise<MeasurementReply>;
}

export function matchesMeasurement(request: MeasurementRequest, reply: MeasurementReply): boolean {
  return request.requestId === reply.requestId && matchesJob(request.job, reply.job);
}
