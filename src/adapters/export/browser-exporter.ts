import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import { buildPdfReportPlan } from '@/core/generators/report-plan';
import { buildDrawingScene, sceneToPortableSvg } from '@/core/generators/scene';
import { routeDiagramOrthogonal } from '@/core/layout/bounds';
import type { WorkbenchExportPort } from '@/core/ports';
import {
  deriveDisplayCodes,
  err,
  ok,
  type Diagnostic,
  type DiagramId,
  type DrawingScene,
  type ExportError,
  type ExportRequest,
  type FileArtifact,
  type FontKey,
  type Job,
  type JobReply,
  type ProjectDocument,
  type RoutePaths,
} from '@/core/schema';
import { checkWholeModel } from '@/core/validators/check-model';

export interface ExportProgressUpdate {
  readonly completed: number;
  readonly total: number;
  readonly stageLabel: string;
}

export interface BrowserExportOptions {
  readonly signal?: AbortSignal;
  readonly onProgress?: (progress: ExportProgressUpdate) => void;
  readonly loadPdfFontBytes?: (publicPath: string) => Promise<Uint8Array>;
}

const PDF_FONT_PATHS = {
  regular: '/fonts/pdf/DejaVuSans.ttf',
  bold: '/fonts/pdf/DejaVuSans-Bold.ttf',
  mono: '/fonts/pdf/DejaVuSansMono.ttf',
} as const;

let cachedFonts: { regular: string; bold: string; mono: string } | null = null;

function uint8ToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function base64DataUrlToBytes(dataUrl: string): Uint8Array {
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const bin = atob(base64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

async function defaultFetchFontBytes(publicPath: string): Promise<Uint8Array> {
  const response = await fetch(publicPath);
  if (!response.ok) {
    throw new Error(`Font fetch failed: ${publicPath} (${response.status})`);
  }
  return new Uint8Array(await response.arrayBuffer());
}

async function ensurePdfFontsLoaded(
  loadBytes: (publicPath: string) => Promise<Uint8Array>,
): Promise<{ regular: string; bold: string; mono: string }> {
  if (cachedFonts) return cachedFonts;
  const [reg, bold, mono] = await Promise.all([
    loadBytes(PDF_FONT_PATHS.regular),
    loadBytes(PDF_FONT_PATHS.bold),
    loadBytes(PDF_FONT_PATHS.mono),
  ]);
  cachedFonts = {
    regular: uint8ToBase64(reg),
    bold: uint8ToBase64(bold),
    mono: uint8ToBase64(mono),
  };
  return cachedFonts;
}

function registerPdfFonts(doc: jsPDF, fonts: { regular: string; bold: string; mono: string }): void {
  doc.addFileToVFS('DejaVuSans.ttf', fonts.regular);
  doc.addFont('DejaVuSans.ttf', 'DejaVuSans', 'normal');
  doc.addFileToVFS('DejaVuSans-Bold.ttf', fonts.bold);
  doc.addFont('DejaVuSans-Bold.ttf', 'DejaVuSans', 'bold');
  doc.addFileToVFS('DejaVuSansMono.ttf', fonts.mono);
  doc.addFont('DejaVuSansMono.ttf', 'DejaVuSansMono', 'normal');
  doc.setFont('DejaVuSans', 'normal');
}

function yieldTick(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

function sanitizeSlug(raw: string): string {
  const clean = raw
    .trim()
    .toLowerCase()
    .replaceAll(/[^a-zа-я0-9_-]+/gi, '-')
    .replaceAll(/-+/g, '-')
    .replaceAll(/^-|-$/g, '');
  return clean || 'casemodel';
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  if (clean.length !== 6) return [15, 23, 42];
  return [
    Number.parseInt(clean.slice(0, 2), 16),
    Number.parseInt(clean.slice(2, 4), 16),
    Number.parseInt(clean.slice(4, 6), 16),
  ];
}

function applyPdfFont(doc: jsPDF, fontKey: FontKey): void {
  if (fontKey === 'inter-semibold') {
    doc.setFont('DejaVuSans', 'bold');
  } else if (fontKey === 'plex-mono-regular') {
    doc.setFont('DejaVuSansMono', 'normal');
  } else {
    doc.setFont('DejaVuSans', 'normal');
  }
}

function renderSvgPathToPdf(
  doc: jsPDF,
  d: string,
  ox: number,
  oy: number,
  scale: number,
  hasFill: boolean,
  hasStroke: boolean,
): void {
  // Circle arc shortcut (`a r r 0 1 0 ...`) used for branch/join dots
  const arcMatch = /^M\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+a\s+(\d+(?:\.\d+)?)\s+/i.exec(
    d.trim(),
  );
  if (arcMatch) {
    const startX = Number(arcMatch[1]);
    const r = Number(arcMatch[3]);
    const yMatch = /^M\s+-?\d+(?:\.\d+)?\s+(-?\d+(?:\.\d+)?)/i.exec(d.trim());
    const cy = yMatch ? Number(yMatch[1]) : 0;
    const styleStr = hasFill && hasStroke ? 'FD' : hasFill ? 'F' : 'D';
    doc.circle(ox + (startX + r) * scale, oy + cy * scale, Math.max(0.8, r * scale), styleStr);
    return;
  }

  const tokens = d.match(/[MLQZmlqz]|-?\d+(?:\.\d+)?/g);
  if (!tokens) return;

  let i = 0;
  let cmd = '';
  let curX = 0;
  let curY = 0;
  let subStartX = 0;
  let subStartY = 0;
  let closed = false;
  let hasSegments = false;

  const flushSubpath = () => {
    if (!hasSegments) return;
    if (closed) doc.close();
    if (hasFill && hasStroke) doc.fillStroke();
    else if (hasFill) doc.fill();
    else if (hasStroke) doc.stroke();
    hasSegments = false;
    closed = false;
  };

  while (i < tokens.length) {
    const tok = tokens[i]!;
    if (/^[MLQZ]$/i.test(tok)) {
      cmd = tok.toUpperCase();
      i += 1;
      if (cmd === 'Z') {
        closed = true;
        flushSubpath();
      }
      continue;
    }

    if (cmd === 'M') {
      flushSubpath();
      const x = Number(tokens[i++]);
      const y = Number(tokens[i++]);
      curX = x;
      curY = y;
      subStartX = x;
      subStartY = y;
      doc.moveTo(ox + x * scale, oy + y * scale);
      cmd = 'L';
    } else if (cmd === 'L') {
      const x = Number(tokens[i++]);
      const y = Number(tokens[i++]);
      curX = x;
      curY = y;
      doc.lineTo(ox + x * scale, oy + y * scale);
      hasSegments = true;
    } else if (cmd === 'Q') {
      const cx = Number(tokens[i++]);
      const cy = Number(tokens[i++]);
      const x2 = Number(tokens[i++]);
      const y2 = Number(tokens[i++]);
      // Tessellate quadratic corner smoothly into short straight PDF segments
      for (const t of [0.25, 0.5, 0.75, 1]) {
        const omt = 1 - t;
        const px = omt * omt * curX + 2 * omt * t * cx + t * t * x2;
        const py = omt * omt * curY + 2 * omt * t * cy + t * t * y2;
        doc.lineTo(ox + px * scale, oy + py * scale);
      }
      curX = x2;
      curY = y2;
      hasSegments = true;
    } else {
      i += 1;
    }
  }
  void subStartX;
  void subStartY;
  flushSubpath();
}

function drawSceneOnPdfPage(doc: jsPDF, scene: DrawingScene, pageW: number, pageH: number): void {
  const margin = 18;
  const usableW = pageW - margin * 2;
  const usableH = pageH - margin * 2;
  const scale = Math.min(usableW / scene.bounds.width, usableH / scene.bounds.height);
  const ox = margin + (usableW - scene.bounds.width * scale) / 2;
  const oy = margin + (usableH - scene.bounds.height * scale) / 2;

  for (const item of scene.items) {
    const hasFill = item.style.fill !== null;
    const hasStroke = item.style.stroke !== null && item.style.lineWidth > 0;

    if (item.style.fill) {
      const [r, g, b] = parseHexRgb(item.style.fill);
      doc.setFillColor(r, g, b);
      doc.setTextColor(r, g, b);
    }
    if (item.style.stroke) {
      const [r, g, b] = parseHexRgb(item.style.stroke);
      doc.setDrawColor(r, g, b);
    }
    doc.setLineWidth(Math.max(0.25, item.style.lineWidth * scale));
    doc.setLineDashPattern(
      item.style.dash.length > 0 ? item.style.dash.map((d) => d * scale) : [],
      0,
    );

    if (item.kind === 'rect') {
      const styleStr = hasFill && hasStroke ? 'FD' : hasFill ? 'F' : hasStroke ? 'D' : null;
      if (!styleStr) continue;
      const rx = ox + item.bounds.x * scale;
      const ry = oy + item.bounds.y * scale;
      const rw = item.bounds.width * scale;
      const rh = item.bounds.height * scale;
      if (item.radius > 0) {
        const rad = item.radius * scale;
        doc.roundedRect(rx, ry, rw, rh, rad, rad, styleStr);
      } else {
        doc.rect(rx, ry, rw, rh, styleStr);
      }
    } else if (item.kind === 'path') {
      renderSvgPathToPdf(doc, item.d, ox, oy, scale, hasFill, hasStroke);
    } else {
      applyPdfFont(doc, item.font);
      doc.setFontSize(Math.max(5.5, item.style.textSize * scale * 0.92));
      doc.text(item.text, ox + item.baseline.x * scale, oy + item.baseline.y * scale);
    }
  }
  doc.setLineDashPattern([], 0);
}

function formatDiagnosticSummaryRu(d: Diagnostic): string {
  switch (d.messageKey) {
    case 'idef0.root.context-box-count':
      return `На A-0 должен быть 1 блок (сейчас ${String(d.params.count ?? 0)}).`;
    case 'idef0.diagram.box-count-range':
      return `Рекомендуется 3–6 блоков IDEF0 (сейчас ${String(d.params.count ?? 0)}).`;
    case 'idef0.segment.invalid-source-side':
      return 'Выход стрелки IDEF0 выполнен не с правой грани.';
    case 'idef0.segment.invalid-target-side':
      return 'Вход стрелки IDEF0 направлен в правую грань (Выход).';
    case 'idef0.vertex.incomplete':
      return 'Точка ветвления/слияния IDEF0 имеет неполное число подключённых сегментов.';
    case 'idef0.boundary.missing-parent-counterpart':
      return 'Граничная стрелка не связана с родителем и не отмечена как туннель.';
    case 'dfd.flow.external-to-external':
      return 'Поток DFD соединяет внешние сущности напрямую.';
    case 'dfd.flow.external-store':
      return 'Поток DFD соединяет внешнюю сущность и хранилище напрямую.';
    case 'dfd.flow.store-to-store':
      return 'Поток DFD соединяет два хранилища напрямую.';
    case 'dfd.process.black-hole':
      return 'Процесс DFD не имеет исходящих потоков.';
    case 'dfd.process.miracle':
      return 'Процесс DFD не имеет входящих потоков.';
    case 'dfd.store.unbalanced-io':
      return 'Хранилище используется только на чтение или запись.';
    case 'dfd.balance.parent-mismatch':
      return 'Граничная связь DFD не сбалансирована с родительской диаграммой.';
    case 'idef3.uow.direct-branch':
      return 'Прямое ветвление/слияние на UOW запрещено — используйте перекрёсток.';
    case 'idef3.junction.incomplete':
      return 'Перекрёсток IDEF3 имеет неполный состав входов/выходов.';
    case 'idef3.referent.unresolved':
      return 'Референт ссылается на отсутствующий объект.';
    case 'model.binding.orphan':
      return 'Потеряна связь с родительской границей (orphan).';
    case 'model.binding.pending':
      return 'Связь декомпозиции ожидает сопоставления (pending).';
    default:
      return d.ruleId;
  }
}

function buildRoutesAndSceneForDiagram(
  frozenDoc: ProjectDocument,
  diagramId: DiagramId,
  job: Job,
): { routes: RoutePaths; scene: DrawingScene } | null {
  const model = frozenDoc.models[0];
  const diagram = model?.diagrams.find((d) => d.id === diagramId);
  if (!model || !diagram) return null;

  const nodeBounds = Object.fromEntries(
    Object.entries(frozenDoc.presentation.nodes).map(([k, v]) => [k, v?.bounds]),
  );
  const manualWaypoints = Object.fromEntries(
    Object.entries(frozenDoc.presentation.relations).map(([k, v]) => [k, v?.waypoints ?? []]),
  );

  const routeReply = routeDiagramOrthogonal(
    job,
    diagram,
    nodeBounds,
    frozenDoc.presentation.anchors,
    manualWaypoints,
  );
  if (!routeReply.result.ok) return null;

  const sceneReply = buildDrawingScene(
    job,
    frozenDoc,
    diagramId,
    {},
    routeReply.result.value,
    { profile: 'bpwin-ru' },
  );
  if (!sceneReply.result.ok) return null;

  return { routes: routeReply.result.value, scene: sceneReply.result.value };
}

/**
 * Browser WorkbenchExportPort implementation supporting .bpw.json, portable SVG, 2x isolated PNG, and Cyrillic PDF reports.
 */
export class BrowserExportAdapter implements WorkbenchExportPort {
  private readonly options: BrowserExportOptions;

  constructor(options: BrowserExportOptions = {}) {
    this.options = options;
  }

  async exportSnapshot(
    request: ExportRequest,
    frozenDoc: ProjectDocument,
    job: Job,
  ): Promise<JobReply<FileArtifact, ExportError>> {
    const model = frozenDoc.models[0];
    if (!model) {
      return { job, result: err({ code: 'renderFailed' }) };
    }

    if (this.options.signal?.aborted) {
      return { job, result: err({ code: 'cancelled' }) };
    }

    const baseSlug = sanitizeSlug(frozenDoc.meta.title);

    if (request.format === 'json') {
      const jsonText = JSON.stringify(frozenDoc, null, 2);
      const bytes = new TextEncoder().encode(jsonText);
      return {
        job,
        result: ok({
          bytes,
          filename: `${baseSlug}.bpw.json`,
          mimeType: 'application/json',
        }),
      };
    }

    if (request.format === 'svg') {
      const built = buildRoutesAndSceneForDiagram(frozenDoc, request.scope.diagramId, job);
      if (!built) {
        return { job, result: err({ code: 'renderFailed' }) };
      }
      const codes = deriveDisplayCodes(model);
      const code = codes.diagramCodes.get(request.scope.diagramId) ?? 'diagram';
      const svgText = sceneToPortableSvg(built.scene);
      return {
        job,
        result: ok({
          bytes: new TextEncoder().encode(svgText),
          filename: `${baseSlug}-${sanitizeSlug(code)}.svg`,
          mimeType: 'image/svg+xml',
        }),
      };
    }

    if (request.format === 'png') {
      if (typeof document === 'undefined') {
        return { job, result: err({ code: 'renderFailed' }) };
      }
      const built = buildRoutesAndSceneForDiagram(frozenDoc, request.scope.diagramId, job);
      if (!built) {
        return { job, result: err({ code: 'renderFailed' }) };
      }
      const codes = deriveDisplayCodes(model);
      const code = codes.diagramCodes.get(request.scope.diagramId) ?? 'diagram';
      const { width, height } = built.scene.bounds;
      const svgText = sceneToPortableSvg(built.scene);

      // Isolated off-screen DOM surface with zero interactive editor chrome
      const host = document.createElement('div');
      host.setAttribute('data-export-surface', 'isolated');
      host.style.position = 'fixed';
      host.style.left = '-10000px';
      host.style.top = '0';
      host.style.width = `${width}px`;
      host.style.height = `${height}px`;
      host.style.backgroundColor = '#FFFFFF';
      host.style.pointerEvents = 'none';
      host.innerHTML = svgText;
      document.body.appendChild(host);

      try {
        if (typeof document.fonts !== 'undefined') {
          await document.fonts.ready;
        }
        if (this.options.signal?.aborted) {
          return { job, result: err({ code: 'cancelled' }) };
        }
        const pngDataUrl = await toPng(host, {
          pixelRatio: 2,
          width,
          height,
          backgroundColor: '#FFFFFF',
          cacheBust: false,
        });
        const bytes = base64DataUrlToBytes(pngDataUrl);
        return {
          job,
          result: ok({
            bytes,
            filename: `${baseSlug}-${sanitizeSlug(code)}.png`,
            mimeType: 'image/png',
          }),
        };
      } catch {
        return { job, result: err({ code: 'renderFailed' }) };
      } finally {
        host.remove();
      }
    }

    if (request.format !== 'pdf') {
      return { job, result: err({ code: 'invalidScope' }) };
    }

    // PDF multi-page landscape A4 report with embedded Cyrillic TrueType font
    return this.exportPdfReport(frozenDoc, request.scope.modelId, job, baseSlug);
  }

  private async exportPdfReport(
    frozenDoc: ProjectDocument,
    modelId: ProjectDocument['models'][number]['id'],
    job: Job,
    baseSlug: string,
  ): Promise<JobReply<FileArtifact, ExportError>> {
    const model = frozenDoc.models.find((m) => m.id === modelId);
    if (!model) {
      return { job, result: err({ code: 'renderFailed' }) };
    }

    try {
      const fontLoader = this.options.loadPdfFontBytes ?? defaultFetchFontBytes;
      const fonts = await ensurePdfFontsLoaded(fontLoader);
      if (this.options.signal?.aborted) {
        return { job, result: err({ code: 'cancelled' }) };
      }

      const scenesByDiagram = new Map<DiagramId, DrawingScene>();
      for (const d of model.diagrams) {
        const built = buildRoutesAndSceneForDiagram(frozenDoc, d.id, job);
        if (built) scenesByDiagram.set(d.id, built.scene);
      }

      const checkReply = checkWholeModel(job, frozenDoc);
      const diagnostics = checkReply.result.ok ? checkReply.result.value.issues : [];
      const plan = buildPdfReportPlan(frozenDoc, modelId, scenesByDiagram, diagnostics);
      if (!plan) {
        return { job, result: err({ code: 'renderFailed' }) };
      }

      const totalSteps =
        2 + plan.diagramPages.length + (plan.dictionaryRows.length > 0 ? 1 : 0) + (plan.diagnostics.length > 0 ? 1 : 0);
      let completedSteps = 0;
      const reportProgress = (stageLabel: string) => {
        completedSteps += 1;
        this.options.onProgress?.({
          completed: completedSteps,
          total: totalSteps,
          stageLabel,
        });
      };

      const doc = new jsPDF({
        orientation: 'landscape',
        unit: 'pt',
        format: 'a4',
        putOnlyUsedFonts: true,
      });
      registerPdfFonts(doc, fonts);
      const pageW = doc.internal.pageSize.getWidth();
      const pageH = doc.internal.pageSize.getHeight();

      // Page 1: Title & Model Passport
      reportProgress('Формирование титульной страницы и паспорта модели');
      doc.setFont('DejaVuSans', 'bold');
      doc.setFontSize(22);
      doc.setTextColor(15, 23, 42);
      doc.text(plan.projectTitle, 48, 86);

      doc.setFont('DejaVuSans', 'normal');
      doc.setFontSize(12);
      doc.setTextColor(71, 85, 105);
      doc.text('Отчёт по процессной модели IDEF0 / DFD / IDEF3 (CASEMODEL)', 48, 114);

      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(1);
      doc.line(48, 132, pageW - 48, 132);

      const passportRows: Array<[string, string]> = [
        ['Автор модели:', plan.author || 'Не указан'],
        ['Цель (Purpose):', plan.purpose || 'Не задана'],
        ['Точка зрения (Viewpoint):', plan.viewpoint || 'Не задана'],
        ['Ревизия документа:', String(plan.revision)],
        ['Количество диаграмм:', String(plan.diagramPages.length)],
        ['Объектов в словаре:', String(plan.dictionaryRows.length)],
        [
          'Статус диагностики:',
          plan.diagnostics.length === 0
            ? 'Модель корректна (замечаний нет)'
            : `Выявлено замечаний: ${plan.diagnostics.length}`,
        ],
      ];

      let py = 166;
      for (const [label, value] of passportRows) {
        doc.setFont('DejaVuSans', 'bold');
        doc.setFontSize(11);
        doc.setTextColor(30, 41, 59);
        doc.text(label, 48, py);
        doc.setFont('DejaVuSans', 'normal');
        const wrappedVal = doc.splitTextToSize(value, pageW - 260) as string[];
        doc.text(wrappedVal, 218, py);
        py += Math.max(24, wrappedVal.length * 16 + 8);
      }

      await yieldTick();
      if (this.options.signal?.aborted) return { job, result: err({ code: 'cancelled' }) };

      // Page 2: Hierarchical Node Tree
      doc.addPage('a4', 'landscape');
      reportProgress('Построение дерева узлов (Node Tree)');
      renderReportPageTitle(doc, 'Дерево узлов модели (Node Tree)', `Ревизия ${plan.revision}`);
      let y = 78;
      const drawNodeTreeHeader = () => {
        doc.setFillColor(241, 245, 249);
        doc.rect(40, y - 14, pageW - 80, 22, 'F');
        doc.setFont('DejaVuSans', 'bold');
        doc.setFontSize(10);
        doc.setTextColor(15, 23, 42);
        doc.text('Код узла', 48, y);
        doc.text('Нотация', 148, y);
        doc.text('Наименование диаграммы', 238, y);
        doc.text('Родитель', 640, y);
        doc.text('Объектов', 730, y);
        y += 22;
      };
      drawNodeTreeHeader();

      for (const row of plan.nodeTree) {
        if (y > pageH - 42) {
          doc.addPage('a4', 'landscape');
          renderReportPageTitle(doc, 'Дерево узлов модели (продолжение)', `Ревизия ${plan.revision}`);
          y = 78;
          drawNodeTreeHeader();
        }
        const indent = '  '.repeat(row.depth);
        doc.setFont('DejaVuSansMono', 'normal');
        doc.setFontSize(10);
        doc.setTextColor(15, 23, 42);
        doc.text(`${indent}${row.code}`, 48, y);
        doc.text(row.notation, 148, y);
        doc.setFont('DejaVuSans', 'normal');
        doc.text(row.title.slice(0, 52), 238, y);
        doc.text(row.parentCode ?? '—', 640, y);
        doc.text(String(row.objectCount), 748, y);
        doc.setDrawColor(226, 232, 240);
        doc.line(40, y + 6, pageW - 40, y + 6);
        y += 20;
      }

      await yieldTick();
      if (this.options.signal?.aborted) return { job, result: err({ code: 'cancelled' }) };

      // Diagram pages in depth-first order
      for (const page of plan.diagramPages) {
        if (this.options.signal?.aborted) return { job, result: err({ code: 'cancelled' }) };
        doc.addPage('a4', 'landscape');
        reportProgress(`Отрисовка диаграммы ${page.code} (${page.notation})`);
        drawSceneOnPdfPage(doc, page.scene, pageW, pageH);
        await yieldTick();
      }

      // Deduplicated Arrow & Actor Dictionary
      if (plan.dictionaryRows.length > 0) {
        if (this.options.signal?.aborted) return { job, result: err({ code: 'cancelled' }) };
        doc.addPage('a4', 'landscape');
        reportProgress('Формирование словаря стрелок и объектов');
        renderReportPageTitle(
          doc,
          'Словарь стрелок и объектов (Dictionary)',
          `Позиций: ${plan.dictionaryRows.length}`,
        );
        y = 78;

        const drawDictHeader = () => {
          doc.setFillColor(241, 245, 249);
          doc.rect(40, y - 14, pageW - 80, 22, 'F');
          doc.setFont('DejaVuSans', 'bold');
          doc.setFontSize(9.5);
          doc.setTextColor(15, 23, 42);
          doc.text('Наименование', 46, y);
          doc.text('Тип', 210, y);
          doc.text('Диаграммы / ICOM', 298, y);
          doc.text('Определение и состав', 475, y);
          y += 22;
        };
        drawDictHeader();

        for (const row of plan.dictionaryRows) {
          const kindRu =
            row.kind === 'flow' ? 'Поток' : row.kind === 'external' ? 'Внешняя' : 'Хранилище';
          const icomSummary = [
            row.diagramCodes.join(', '),
            row.icomRoles.length > 0 ? `(${row.icomRoles.slice(0, 4).join(', ')})` : '',
            row.tunnelNotes.join('; '),
          ]
            .filter(Boolean)
            .join(' ');
          const defCombined = [
            row.definition || '—',
            row.partsNames.length > 0 ? `Состав: ${row.partsNames.join(', ')}` : '',
          ]
            .filter(Boolean)
            .join(' · ');

          const nameLines = doc.splitTextToSize(row.name, 156) as string[];
          const icomLines = doc.splitTextToSize(icomSummary || '—', 166) as string[];
          const defLines = doc.splitTextToSize(defCombined, pageW - 515) as string[];
          const rowHeight = Math.max(nameLines.length, icomLines.length, defLines.length, 1) * 13 + 8;

          if (y + rowHeight > pageH - 36) {
            doc.addPage('a4', 'landscape');
            renderReportPageTitle(
              doc,
              'Словарь стрелок и объектов (продолжение)',
              `Позиций: ${plan.dictionaryRows.length}`,
            );
            y = 78;
            drawDictHeader();
          }

          doc.setFont('DejaVuSans', 'bold');
          doc.setFontSize(9);
          doc.setTextColor(15, 23, 42);
          doc.text(nameLines, 46, y);
          doc.setFont('DejaVuSans', 'normal');
          doc.text(kindRu, 210, y);
          doc.text(icomLines, 298, y);
          doc.text(defLines, 475, y);
          doc.setDrawColor(226, 232, 240);
          doc.line(40, y + rowHeight - 6, pageW - 40, y + rowHeight - 6);
          y += rowHeight;
        }
      }

      // Diagnostics Appendix (only when diagnostics exist)
      if (plan.diagnostics.length > 0) {
        if (this.options.signal?.aborted) return { job, result: err({ code: 'cancelled' }) };
        doc.addPage('a4', 'landscape');
        reportProgress('Формирование приложения диагностики');
        renderReportPageTitle(
          doc,
          'Приложение: Журнал диагностики модели',
          `Замечаний: ${plan.diagnostics.length}`,
        );
        y = 78;
        const diagCodes = deriveDisplayCodes(model).diagramCodes;

        const drawDiagHeader = () => {
          doc.setFillColor(254, 242, 242);
          doc.rect(40, y - 14, pageW - 80, 22, 'F');
          doc.setFont('DejaVuSans', 'bold');
          doc.setFontSize(9.5);
          doc.setTextColor(15, 23, 42);
          doc.text('Код', 46, y);
          doc.text('Уровень', 130, y);
          doc.text('Диаграмма', 235, y);
          doc.text('Описание', 325, y);
          y += 22;
        };
        drawDiagHeader();

        for (const d of plan.diagnostics) {
          const msgLines = doc.splitTextToSize(formatDiagnosticSummaryRu(d), pageW - 365) as string[];
          const rowH = Math.max(1, msgLines.length) * 13 + 8;
          if (y + rowH > pageH - 36) {
            doc.addPage('a4', 'landscape');
            renderReportPageTitle(doc, 'Приложение: Журнал диагностики (продолжение)', '');
            y = 78;
            drawDiagHeader();
          }

          doc.setFont('DejaVuSansMono', 'normal');
          doc.setFontSize(9);
          doc.setTextColor(15, 23, 42);
          doc.text(d.ruleId, 46, y);
          doc.setFont('DejaVuSans', 'bold');
          doc.setTextColor(d.severity === 'error' ? 185 : 180, d.severity === 'error' ? 28 : 83, 28);
          doc.text(d.severity === 'error' ? 'Ошибка' : 'Предупр.', 130, y);
          doc.setFont('DejaVuSans', 'normal');
          doc.setTextColor(15, 23, 42);
          doc.text(diagCodes.get(d.diagramId) ?? d.diagramId, 235, y);
          doc.text(msgLines, 325, y);
          doc.setDrawColor(226, 232, 240);
          doc.line(40, y + rowH - 6, pageW - 40, y + rowH - 6);
          y += rowH;
        }
      }

      const arrayBuf = doc.output('arraybuffer');
      return {
        job,
        result: ok({
          bytes: new Uint8Array(arrayBuf),
          filename: `${baseSlug}-report.pdf`,
          mimeType: 'application/pdf',
        }),
      };
    } catch {
      return { job, result: err({ code: 'renderFailed' }) };
    }
  }
}

function renderReportPageTitle(doc: jsPDF, title: string, rightNote: string): void {
  const pageW = doc.internal.pageSize.getWidth();
  doc.setFont('DejaVuSans', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42);
  doc.text(title, 40, 40);
  if (rightNote) {
    doc.setFont('DejaVuSans', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(71, 85, 105);
    doc.text(rightNote, pageW - 40, 40, { align: 'right' });
  }
  doc.setDrawColor(203, 213, 225);
  doc.line(40, 50, pageW - 40, 50);
}
