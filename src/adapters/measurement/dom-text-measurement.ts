import type { TextMeasurement, TextMeasurementPort } from '@/core/ports';
import type { FontKey } from '@/core/schema';

function resolveCanvasFontSpec(font: FontKey, size: number): string {
  switch (font) {
    case 'inter-regular':
      return `400 ${size}px "Inter", system-ui, sans-serif`;
    case 'inter-semibold':
      return `600 ${size}px "Inter", system-ui, sans-serif`;
    case 'plex-mono-regular':
      return `400 ${size}px "IBM Plex Mono", monospace`;
  }
}

/**
 * Measures text bounds using an off-screen Canvas 2D context in browsers and a deterministic heuristic otherwise.
 */
export class DomTextMeasurementAdapter implements TextMeasurementPort {
  private ctx: CanvasRenderingContext2D | null = null;

  private getContext(): CanvasRenderingContext2D | null {
    if (this.ctx) return this.ctx;
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    this.ctx = canvas.getContext('2d');
    return this.ctx;
  }

  measureText(text: string, font: FontKey, fontSize: number, maxWidth = 190): TextMeasurement {
    const clean = text.trim();
    if (!clean) {
      return { width: 24, height: Math.round(fontSize * 1.4) };
    }

    const ctx = this.getContext();
    if (ctx) {
      ctx.font = resolveCanvasFontSpec(font, fontSize);
      const words = clean.split(/\s+/);
      let maxLineW = 0;
      let lines = 1;
      let line = '';

      for (const word of words) {
        const candidate = line ? `${line} ${word}` : word;
        const m = ctx.measureText(candidate).width;
        if (m <= maxWidth || !line) {
          line = candidate;
          if (m > maxLineW) maxLineW = m;
        } else {
          lines += 1;
          line = word;
          const wm = ctx.measureText(word).width;
          if (wm > maxLineW) maxLineW = wm;
        }
      }

      return {
        width: Math.ceil(Math.min(240, maxLineW)),
        height: Math.ceil(lines * fontSize * 1.38),
      };
    }

    const avgW = font === 'plex-mono-regular' ? fontSize * 0.62 : fontSize * 0.56;
    const singleW = clean.length * avgW;
    const lines = Math.max(1, Math.min(4, Math.ceil(singleW / Math.max(80, maxWidth - 20))));
    return {
      width: Math.ceil(Math.min(220, singleW)),
      height: Math.ceil(lines * fontSize * 1.38),
    };
  }
}
