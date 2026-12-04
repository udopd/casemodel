import fs from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { BrowserExportAdapter } from '@/adapters/export/browser-exporter';
import { buildPdfReportPlan } from '@/core/generators/report-plan';
import { sceneToPortableSvg } from '@/core/generators/scene';
import type { DrawingScene } from '@/core/ports/scene';
import { err, type DiagramId } from '@/core/schema';
import { prepareTestScene, testIds, testSnapshot } from '../../fixtures/contracts/diagram-drivers';
import { createQualification20DiagramProject } from '../../fixtures/shared/qualification-20';

const loadFontBytes = async (asset: string) => new Uint8Array(await fs.readFile(path.join('public', asset)));
const singlePixelPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

describe('Cyrillic PDF report export', () => {
  const doc = createQualification20DiagramProject();
  const model = doc.models[0]!;
  const job = { ...testSnapshot(doc), task: 'export' as const };
  const request = { format: 'pdf', scope: { kind: 'model', modelId: model.id } } as const;

  it('plans all diagrams and renders a real landscape PDF with ordered diagram images and bundled fonts', async () => {
    const scenes = new Map<DiagramId, DrawingScene>();
    for (const { id } of model.diagrams) {
      const result = await prepareTestScene(doc, job, id, () => true);
      if (!result.ok) throw new Error(`${id}: ${JSON.stringify(result.error)}`);
      scenes.set(id, result.value);
    }
    const plan = buildPdfReportPlan(doc, model.id, scenes, []);
    expect(plan?.nodeTree).toHaveLength(20);
    expect(plan?.diagramPages).toHaveLength(20);
    expect(plan?.dictionaryRows.length).toBeGreaterThan(10);
    const idef3 = model.diagrams.find(d => d.notation === 'IDEF3')!;
    const svg = sceneToPortableSvg(scenes.get(idef3.id)!);
    expect(svg).toContain('J1');
    expect(svg).toContain('&amp;');

    const progress: number[] = [];
    let diagramsRendered = 0;
    const exporter = new BrowserExportAdapter({
      loadFontBytes, onProgress: value => progress.push(value.completed),
      rasterize: async svgText => {
        expect(svgText).toContain('data:font/woff2;base64,');
        diagramsRendered += 1;
        return singlePixelPng;
      },
    }, prepareTestScene, testIds());
    const result = (await exporter.exportSnapshot(request, doc, job)).result;
    if (!result.ok) throw new Error(JSON.stringify(result.error));
    expect(result.value.mimeType).toBe('application/pdf');
    expect(result.value.filename).toMatch(/\.pdf$/);
    expect(new TextDecoder().decode(result.value.bytes.subarray(0, 7))).toBe('%PDF-1.');
    expect(result.value.bytes.byteLength).toBeGreaterThan(10_000);
    expect(diagramsRendered).toBe(20);
    expect(progress).toEqual(Array.from({ length: progress.length }, (_, i) => i + 1));
  });

  it('preserves a geometry cause and cancels even when an awaited stage finishes', async () => {
    const broken = new BrowserExportAdapter({ loadFontBytes }, async () =>
      err({ code: 'unmeasured', subjects: [model.root] }), testIds());
    expect((await broken.exportSnapshot(request, doc, job)).result).toEqual({
      ok: false, error: { code: 'geometry', cause: { code: 'unmeasured', subjects: [model.root] } },
    });
    const controller = new AbortController();
    const cancelled = new BrowserExportAdapter({
      signal: controller.signal, loadFontBytes,
      rasterize: async () => {
        controller.abort();
        return singlePixelPng;
      },
    }, prepareTestScene, testIds());
    expect((await cancelled.exportSnapshot(request, doc, job)).result)
      .toEqual({ ok: false, error: { code: 'cancelled' } });
  });
});
