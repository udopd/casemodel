import type { FontKey, MeasurementPort, MeasurementReply, MeasurementRequest, TextMetrics, TextSpec } from '@/core/ports/measurement';

export const DIAGRAM_FONTS = {
  'inter-regular': { family: 'Inter', weight: 400, asset: 'inter' },
  'inter-semibold': { family: 'Inter', weight: 600, asset: 'inter' },
  'plex-mono-regular': { family: 'IBM Plex Mono', weight: 400, asset: 'ibm-plex-mono' },
} satisfies Record<FontKey, { family: string; weight: number; asset: string }>;

function wrappedLines(ctx: CanvasRenderingContext2D, spec: TextSpec): string[] {
  return spec.text.split(/\r\n|\r|\n/).flatMap(line => {
    if (spec.maxWidth === null || !line) return [line];
    const lines: string[] = [];
    let pending = '';
    const limit = spec.maxWidth;
    for (const token of line.match(/\s+|\S+/gu) ?? []) {
      if (pending && ctx.measureText(pending + token).width > limit) {
        lines.push(pending);
        pending = '';
      }
      for (const char of token) {
        if (pending && ctx.measureText(pending + char).width > limit) {
          lines.push(pending);
          pending = '';
        }
        pending += char;
      }
    }
    return [...lines, pending];
  });
}

export class DomTextMeasurementAdapter implements MeasurementPort {
  private ctx: CanvasRenderingContext2D | null = null;

  async measure({ job, requestId, spec }: MeasurementRequest): Promise<MeasurementReply> {
    const identity = { job, requestId };
    if (typeof document === 'undefined' || !document.fonts) {
      return { ...identity, result: { ok: false, error: { code: 'fontUnavailable', font: spec.font } } };
    }
    if (![spec.textSize, spec.lineHeight, spec.maxWidth ?? 1].every(value => Number.isFinite(value) && value > 0)) {
      return { ...identity, result: { ok: false, error: { code: 'failed' } } };
    }
    const { family, weight } = DIAGRAM_FONTS[spec.font];
    const font = `${weight} ${spec.textSize}px "${family}"`;
    try {
      const faces = await document.fonts.load(font, spec.text + ' Аa');
      if (faces.length === 0 || faces.some(face => face.status !== 'loaded')) throw new Error('Missing bundled face');
    } catch {
      return { ...identity, result: { ok: false, error: { code: 'fontUnavailable', font: spec.font } } };
    }

    try {
      this.ctx ??= document.createElement('canvas').getContext('2d');
      const ctx = this.ctx;
      if (!ctx) throw new Error('Canvas 2D is unavailable');
      ctx.font = font;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.direction = 'ltr';
      ctx.fontKerning = 'auto';
      const fontMetrics = ctx.measureText('Аg');
      const ascent = fontMetrics.fontBoundingBoxAscent;
      const descent = fontMetrics.fontBoundingBoxDescent;
      const firstBaseline = (spec.lineHeight - ascent - descent) / 2 + ascent;
      const metrics: TextMetrics = {
        width: 0,
        height: 0,
        lines: wrappedLines(ctx, spec).map((text, index) => {
          const m = ctx.measureText(text);
          const y = firstBaseline + index * spec.lineHeight;
          const width = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
          const height = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
          return {
            text, baseline: { x: 0, y }, advance: m.width,
            inkBounds: width > 0 && height > 0
              ? { x: -m.actualBoundingBoxLeft, y: y - m.actualBoundingBoxAscent, width, height } : null,
          };
        }),
      };
      metrics.width = Math.max(0, ...metrics.lines.map(line => line.advance));
      metrics.height = metrics.lines.length * spec.lineHeight;
      if (!Number.isFinite(firstBaseline) || !Number.isFinite(metrics.width)) throw new Error('Incomplete canvas metrics');
      return { ...identity, result: { ok: true, value: metrics } };
    } catch {
      return { ...identity, result: { ok: false, error: { code: 'failed' } } };
    }
  }
}
