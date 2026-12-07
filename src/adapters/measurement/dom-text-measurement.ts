import type {
  TextMeasurementPort,
  TextMeasurementRequest,
  TextSize,
} from '../../core/ports/measurement';

export class DomTextMeasurementAdapter implements TextMeasurementPort {
  private ctx: CanvasRenderingContext2D | null = null;

  private getContext(): CanvasRenderingContext2D | null {
    if (this.ctx) return this.ctx;
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    this.ctx = canvas.getContext('2d');
    return this.ctx;
  }

  measure(req: TextMeasurementRequest): TextSize {
    const words = req.text.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      return { width: 8, height: Math.ceil(req.fontSize * 1.3), lines: [''] };
    }

    const ctx = this.getContext();
    const family =
      req.font === 'plex-mono-regular'
        ? '"IBM Plex Mono", monospace'
        : '"Inter", sans-serif';
    const weight = req.font === 'inter-semibold' ? '600' : '400';

    if (ctx) {
      ctx.font = `${weight} ${req.fontSize}px ${family}`;
    }

    const measureLine = (ln: string): number =>
      ctx ? ctx.measureText(ln).width : ln.length * req.fontSize * 0.58;

    const maxW = req.maxWidth ?? Infinity;
    const lines: string[] = [];
    let current = '';
    for (const w of words) {
      const candidate = current ? `${current} ${w}` : w;
      if (current && measureLine(candidate) > maxW) {
        lines.push(current);
        current = w;
      } else {
        current = candidate;
      }
    }
    if (current) lines.push(current);

    let maxLineW = 0;
    for (const ln of lines) {
      maxLineW = Math.max(maxLineW, measureLine(ln));
    }

    return {
      width: Math.ceil(maxLineW),
      height: Math.ceil(lines.length * req.fontSize * 1.3),
      lines,
    };
  }
}
