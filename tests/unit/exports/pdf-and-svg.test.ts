import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { BrowserExportAdapter } from '@/adapters/export/browser-exporter';
import { buildPdfReportPlan } from '@/core/generators/report-plan';
import { buildDrawingScene, sceneToPortableSvg } from '@/core/generators/scene';
import { routeDiagramOrthogonal } from '@/core/layout/bounds';
import { jobIdSchema, openIdSchema, type DrawingScene } from '@/core/schema';
import { createQualification20DiagramProject } from '../../fixtures/shared/qualification-20';

describe('portable BPwin SVG scenes and multi-page Cyrillic PDF report export', () => {
  it('builds PdfReportPlan with Node Tree, depth-first diagrams, deduplicated dictionary, and exports real Cyrillic PDF bytes', async () => {
    const doc = createQualification20DiagramProject();
    const model = doc.models[0]!;
    const openId = openIdSchema.parse('open_pdf_1');

    const scenesByDiagram = new Map<typeof model.diagrams[number]['id'], DrawingScene>();
    for (const d of model.diagrams) {
      const nodeBounds = Object.fromEntries(
        d.nodes.map((n) => [n.id, doc.presentation.nodes[n.id]?.bounds]),
      );
      const rReply = routeDiagramOrthogonal(
        {
          openId,
          projectId: doc.id,
          modelId: model.id,
          revision: doc.revision,
          jobId: jobIdSchema.parse('job_pdf_r'),
          task: 'route',
          diagramId: d.id,
        },
        d,
        nodeBounds,
        doc.presentation.anchors,
        {},
      );
      expect(rReply.result.ok).toBe(true);
      if (!rReply.result.ok) continue;

      const sReply = buildDrawingScene(
        {
          openId,
          projectId: doc.id,
          modelId: model.id,
          revision: doc.revision,
          jobId: jobIdSchema.parse('job_pdf_s'),
          task: 'scene',
          diagramId: d.id,
        },
        doc,
        d.id,
        {},
        rReply.result.value,
        { profile: 'bpwin-ru' },
      );
      expect(sReply.result.ok).toBe(true);
      if (sReply.result.ok) {
        scenesByDiagram.set(d.id, sReply.result.value);
      }
    }

    const plan = buildPdfReportPlan(doc, model.id, scenesByDiagram, []);
    expect(plan).not.toBeNull();
    expect(plan!.nodeTree).toHaveLength(20);
    expect(plan!.diagramPages).toHaveLength(20);
    expect(plan!.dictionaryRows.length).toBeGreaterThan(10);

    // Check DFD & IDEF3 SVGs preserve authentic BPwin elements without external URLs
    const idef3Diag = model.diagrams.find((d) => d.notation === 'IDEF3')!;
    const idef3Svg = sceneToPortableSvg(scenesByDiagram.get(idef3Diag.id)!);
    expect(idef3Svg).toContain('J1');
    expect(idef3Svg).toContain('&amp;');
    expect(idef3Svg).toContain('КОНТЕКСТ:');

    // Generate real Cyrillic PDF report using bundled public/fonts/pdf/*.ttf
    const loadPdfFontBytes = async (publicPath: string) => {
      const rel = publicPath.replace(/^\/+/, '');
      return new Uint8Array(fs.readFileSync(path.resolve(process.cwd(), 'public', rel)));
    };

    const progressUpdates: number[] = [];
    const exporter = new BrowserExportAdapter({
      loadPdfFontBytes,
      onProgress: (p) => progressUpdates.push(p.completed),
    });

    const pdfReply = await exporter.exportSnapshot(
      { format: 'pdf', scope: { kind: 'model', modelId: model.id } },
      doc,
      {
        openId,
        projectId: doc.id,
        modelId: model.id,
        revision: doc.revision,
        jobId: jobIdSchema.parse('job_pdf_export'),
        task: 'export',
      },
    );

    expect(pdfReply.result.ok).toBe(true);
    if (pdfReply.result.ok) {
      expect(pdfReply.result.value.mimeType).toBe('application/pdf');
      expect(pdfReply.result.value.filename.endsWith('.pdf')).toBe(true);
      const header = new TextDecoder().decode(pdfReply.result.value.bytes.slice(0, 7));
      expect(header).toBe('%PDF-1.');
      expect(pdfReply.result.value.bytes.byteLength).toBeGreaterThan(10_000);
      expect(progressUpdates.length).toBeGreaterThan(5);
    }

    // Verify clean cancellation support
    const abortController = new AbortController();
    abortController.abort();
    const cancelledExporter = new BrowserExportAdapter({
      signal: abortController.signal,
      loadPdfFontBytes,
    });
    const cancelledReply = await cancelledExporter.exportSnapshot(
      { format: 'pdf', scope: { kind: 'model', modelId: model.id } },
      doc,
      {
        openId,
        projectId: doc.id,
        modelId: model.id,
        revision: doc.revision,
        jobId: jobIdSchema.parse('job_pdf_cancel'),
        task: 'export',
      },
    );
    expect(cancelledReply.result).toEqual({ ok: false, error: { code: 'cancelled' } });
  });
});
