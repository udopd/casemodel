import { createScenePreparation } from '@/application/workbench';
import { routeDiagramOrthogonal } from '@/core/layout/bounds';
import type { MeasurementPort, TextSpec } from '@/core/ports/measurement';
import { jobIdSchema, ok, openIdSchema, type ProjectDocument } from '@/core/schema';

export function testIds() {
  let index = 0;
  return { nextId: (prefix: string) => `${prefix}_driver_${++index}` };
}

export function testSnapshot(doc: ProjectDocument) {
  return { openId: openIdSchema.parse('open_driver'), projectId: doc.id,
    modelId: doc.models[0]!.id, revision: doc.revision, jobId: jobIdSchema.parse('job_driver') };
}

export function textMetrics(spec: TextSpec) {
  const lines = spec.text.split('\n').map((text, index) => {
    const y = index * spec.lineHeight + spec.textSize;
    const advance = text.length * spec.textSize / 2;
    return { text, advance, baseline: { x: 0, y },
      inkBounds: text.trim() ? { x: -2, y: y - spec.textSize, width: advance + 2, height: spec.textSize + 2 } : null };
  });
  return { lines, width: Math.max(...lines.map(line => line.advance)), height: lines.length * spec.lineHeight };
}

export const measurementDouble: MeasurementPort = {
  async measure({ job, requestId, spec }) {
    return { job, requestId, result: ok(textMetrics(spec)) };
  },
};

export const routingDouble = { async route(request: Parameters<typeof routeDiagramOrthogonal>[0]) {
  return routeDiagramOrthogonal(request);
} };

export const prepareTestScene = createScenePreparation(measurementDouble, routingDouble, testIds());
