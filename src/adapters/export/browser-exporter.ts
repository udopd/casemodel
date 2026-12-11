import { jsPDF } from 'jspdf';
import { buildReportPlan } from '../../core/generators/report-plan';
import { buildDrawingScene } from '../../core/generators/scene';
import { renderSceneToSvg } from '../../core/generators/svg';
import type { ExportError, ExportPort, ExportRequest, FileArtifact } from '../../core/ports/export';
import type { JobReply } from '../../core/ports/jobs';
import { err, ok } from '../../core/ports/result';
import type { DiagramId } from '../../core/schema/common/ids';
import type { DrawingScene, Job } from '../../core/schema/geometry/scene';
import type { ProjectDocument } from '../../core/schema/project';
import { checkModel } from '../../core/validators/check-model';

export type IsolatedPngRenderer = (
  scene: DrawingScene,
  doc: ProjectDocument,
  diagramId: DiagramId,
) => Promise<Uint8Array>;

function sanitizeFilename(raw: string): string {
  return (
    raw
      .trim()
      .replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
      .replace(/\s+/g, '_')
      .slice(0, 80) || 'casemodel'
  );
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

async function svgToPngBytes(svgText: string, width: number, height: number, scale = 2): Promise<Uint8Array> {
  const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('SVG image load failed'));
      image.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png');
    });
    const buf = await pngBlob.arrayBuffer();
    return new Uint8Array(buf);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export class BrowserExportAdapter implements ExportPort {
  private readonly renderPngIsolated?: IsolatedPngRenderer;
  private cachedFonts: { regular: string; bold: string } | null = null;

  constructor(options?: { renderPngIsolated?: IsolatedPngRenderer }) {
    this.renderPngIsolated = options?.renderPngIsolated;
  }

  private async loadPdfFonts(): Promise<{ regular: string; bold: string } | null> {
    if (this.cachedFonts) return this.cachedFonts;
    if (typeof fetch === 'undefined') return null;
    try {
      const [regRes, boldRes] = await Promise.all([
        fetch(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/fonts/pdf/DejaVuSans.ttf`),
        fetch(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/fonts/pdf/DejaVuSans-Bold.ttf`),
      ]);
      if (!regRes.ok || !boldRes.ok) return null;
      const [regBuf, boldBuf] = await Promise.all([
        regRes.arrayBuffer(),
        boldRes.arrayBuffer(),
      ]);
      this.cachedFonts = {
        regular: uint8ToBase64(new Uint8Array(regBuf)),
        bold: uint8ToBase64(new Uint8Array(boldBuf)),
      };
      return this.cachedFonts;
    } catch {
      return null;
    }
  }

  async exportSnapshot(
    request: ExportRequest,
    frozenDoc: ProjectDocument,
    job: Job,
  ): Promise<JobReply<FileArtifact, ExportError>> {
    const model = frozenDoc.models[0];
    if (!model || frozenDoc.id !== job.projectId) {
      return { job, result: err({ code: 'invalidScope' }) };
    }

    const baseName = sanitizeFilename(frozenDoc.meta.title || 'model');

    if (request.format === 'json') {
      const bytes = new TextEncoder().encode(JSON.stringify(frozenDoc, null, 2));
      return {
        job,
        result: ok({
          bytes,
          filename: `${baseName}.bpw.json`,
          mimeType: 'application/json',
        }),
      };
    }

    if (request.format === 'svg' || request.format === 'png') {
      if (request.scope.kind !== 'diagram' || job.diagramId !== request.scope.diagramId) {
        return { job, result: err({ code: 'invalidScope' }) };
      }
      const diag = model.diagrams.find((d) => d.id === request.scope.diagramId);
      if (!diag) {
        return { job, result: err({ code: 'invalidScope' }) };
      }
      const scene = buildDrawingScene(frozenDoc, diag.id);
      const svgText = renderSceneToSvg(scene);

      if (request.format === 'svg') {
        const bytes = new TextEncoder().encode(svgText);
        return {
          job,
          result: ok({
            bytes,
            filename: `${baseName}_${sanitizeFilename(diag.title)}.svg`,
            mimeType: 'image/svg+xml',
          }),
        };
      }

      try {
        const bytes = this.renderPngIsolated
          ? await this.renderPngIsolated(scene, frozenDoc, diag.id)
          : await svgToPngBytes(svgText, scene.bounds.width, scene.bounds.height, 2);
        return {
          job,
          result: ok({
            bytes,
            filename: `${baseName}_${sanitizeFilename(diag.title)}.png`,
            mimeType: 'image/png',
          }),
        };
      } catch {
        return { job, result: err({ code: 'renderFailed' }) };
      }
    }

    // PDF report
    if (request.scope.kind !== 'model' || request.scope.modelId !== model.id || job.modelId !== model.id) {
      return { job, result: err({ code: 'invalidScope' }) };
    }

    try {
      const diagnostics = checkModel(frozenDoc);
      const plan = buildReportPlan(frozenDoc, diagnostics);
      const pdf = new jsPDF({
        orientation: 'landscape',
        unit: 'pt',
        format: 'a4',
      });

      const fonts = await this.loadPdfFonts();
      if (fonts) {
        pdf.addFileToVFS('DejaVuSans.ttf', fonts.regular);
        pdf.addFileToVFS('DejaVuSans-Bold.ttf', fonts.bold);
        pdf.addFont('DejaVuSans.ttf', 'DejaVuSans', 'normal');
        pdf.addFont('DejaVuSans-Bold.ttf', 'DejaVuSans', 'bold');
        pdf.setFont('DejaVuSans', 'normal');
      }

      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();

      // Page 1: Title + Node Tree
      pdf.setFontSize(16);
      if (fonts) pdf.setFont('DejaVuSans', 'bold');
      pdf.text(plan.modelTitle || plan.projectTitle, 40, 44);
      if (fonts) pdf.setFont('DejaVuSans', 'normal');
      pdf.setFontSize(10);
      pdf.text(`Author: ${plan.author || '-'}   |   Revision: ${plan.revision}`, 40, 64);
      pdf.text(`Purpose: ${plan.purpose || '-'}`, 40, 80, { maxWidth: pageW - 80 });
      pdf.text(`Viewpoint: ${plan.viewpoint || '-'}`, 40, 96, { maxWidth: pageW - 80 });

      pdf.setFontSize(12);
      if (fonts) pdf.setFont('DejaVuSans', 'bold');
      pdf.text('Node Tree / Иерархия диаграмм', 40, 128);
      if (fonts) pdf.setFont('DejaVuSans', 'normal');
      pdf.setFontSize(10);

      let y = 148;
      for (const row of plan.nodeTree) {
        if (y > pageH - 40) {
          pdf.addPage('a4', 'landscape');
          y = 44;
        }
        const indent = '  '.repeat(row.depth);
        pdf.text(`${indent}${row.code} — ${row.title} [${row.notation}]`, 44, y);
        y += 16;
      }

      // Diagram pages
      for (const entry of plan.diagramOrder) {
        pdf.addPage('a4', 'landscape');
        const scene = buildDrawingScene(frozenDoc, entry.diagramId);
        const svgText = renderSceneToSvg(scene);
        try {
          const pngBytes = await svgToPngBytes(svgText, scene.bounds.width, scene.bounds.height, 2);
          const dataUrl = `data:image/png;base64,${uint8ToBase64(pngBytes)}`;
          const margin = 24;
          const availW = pageW - margin * 2;
          const availH = pageH - margin * 2;
          const ratio = Math.min(availW / scene.bounds.width, availH / scene.bounds.height);
          const drawW = scene.bounds.width * ratio;
          const drawH = scene.bounds.height * ratio;
          const ox = (pageW - drawW) / 2;
          const oy = (pageH - drawH) / 2;
          pdf.addImage(dataUrl, 'PNG', ox, oy, drawW, drawH);
        } catch {
          pdf.setFontSize(12);
          pdf.text(`${entry.code} — ${entry.title} (${entry.notation})`, 40, 50);
        }
      }

      // Dictionary page
      pdf.addPage('a4', 'landscape');
      if (fonts) pdf.setFont('DejaVuSans', 'bold');
      pdf.setFontSize(12);
      pdf.text('Dictionary / Словарь потоков и объектов', 40, 44);
      if (fonts) pdf.setFont('DejaVuSans', 'normal');
      pdf.setFontSize(9.5);
      y = 68;
      for (const item of plan.dictionary) {
        if (y > pageH - 40) {
          pdf.addPage('a4', 'landscape');
          y = 44;
        }
        pdf.text(
          `[${item.kind}] ${item.name} — ${item.occurrences.join(', ') || '-'}`,
          40,
          y,
          { maxWidth: pageW - 80 },
        );
        y += 16;
      }

      // Diagnostics appendix
      if (plan.diagnostics.length > 0) {
        pdf.addPage('a4', 'landscape');
        if (fonts) pdf.setFont('DejaVuSans', 'bold');
        pdf.setFontSize(12);
        pdf.text(`Diagnostics / Диагностика модели (${plan.diagnostics.length})`, 40, 44);
        if (fonts) pdf.setFont('DejaVuSans', 'normal');
        pdf.setFontSize(9.5);
        y = 68;
        for (const diag of plan.diagnostics) {
          if (y > pageH - 40) {
            pdf.addPage('a4', 'landscape');
            y = 44;
          }
          pdf.text(
            `[${diag.severity.toUpperCase()}] ${diag.ruleId} (${diag.diagramId}): ${diag.messageKey}`,
            40,
            y,
            { maxWidth: pageW - 80 },
          );
          y += 16;
        }
      }

      const buf = pdf.output('arraybuffer');
      return {
        job,
        result: ok({
          bytes: new Uint8Array(buf),
          filename: `${baseName}_report.pdf`,
          mimeType: 'application/pdf',
        }),
      };
    } catch {
      return { job, result: err({ code: 'renderFailed' }) };
    }
  }
}
