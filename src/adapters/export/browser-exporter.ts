import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import { buildPdfReportPlan, collectDepthFirstDiagrams } from '@/core/generators/report-plan';
import { sceneToPortableSvg } from '@/core/generators/scene';
import { hasExportScope, type ExportSnapshot, type PrepareScene } from '@/core/ports/export';
import { matchesJob, type DiagramJob, type JobReply, type ModelJob } from '@/core/ports/jobs';
import { jobIdSchema } from '@/core/schema';
import type { IdGeneratorPort } from '@/core/ports/runtime';
import type { GeometryError } from '@/core/ports/geometry';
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
  type ProjectDocument,
} from '@/core/schema';
import { DIAGRAM_FONTS } from '@/adapters/measurement/dom-text-measurement';
import { checkWholeModel } from '@/core/validators/check-model';

export interface ExportProgressUpdate {
  readonly completed: number;
  readonly total: number;
  readonly stageLabel: string;
}

export interface BrowserExportOptions {
  readonly signal?: AbortSignal;
  readonly formatDiagnostic?: (diagnostic: Diagnostic) => string;
  readonly isCurrent?: () => boolean;
  readonly onProgress?: (progress: ExportProgressUpdate) => void;
  readonly loadFontBytes?: (publicPath: string) => Promise<Uint8Array>;
  readonly rasterize?: (svg: string, width: number, height: number) => Promise<string>;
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

const FONT_SUBSETS = {
  'cyrillic-ext': 'U+0460-052F,U+1C80-1C8A,U+20B4,U+2DE0-2DFF,U+A640-A69F,U+FE2E-FE2F',
  cyrillic: 'U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116',
  'latin-ext': 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF',
  latin: 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
};

async function rasterizeDiagram(svg: string, width: number, height: number): Promise<string> {
  const host = document.createElement('div');
  host.setAttribute('data-export-surface', 'isolated');
  Object.assign(host.style, {
    position: 'fixed', left: '-10000px', top: '0', width: `${width}px`, height: `${height}px`,
    backgroundColor: '#FFFFFF', pointerEvents: 'none',
  });
  host.innerHTML = svg;
  document.body.appendChild(host);
  try {
    // Reset physical and logical insets: computed logical styles can override left/top.
    return await toPng(host, {
      pixelRatio: 2, width, height, backgroundColor: '#FFFFFF', fontEmbedCSS: '',
      style: {
        position: 'relative', left: '0', top: '0',
        insetInlineStart: '0', insetInlineEnd: 'auto', insetBlockStart: '0', insetBlockEnd: 'auto',
      },
    });
  } finally {
    host.remove();
  }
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

function exportGeometryError(error: GeometryError): ExportError {
  return error.code === 'cancelled' ? { code: 'cancelled' } : { code: 'geometry', cause: error };
}

export class BrowserExportAdapter {
  constructor(
    private readonly options: BrowserExportOptions,
    private readonly prepareScene: PrepareScene,
    private readonly ids: IdGeneratorPort,
  ) {}

  private readonly fontAssets = new Map<string, Promise<string>>();

  private async fontCss(scene: DrawingScene): Promise<string> {
    const fonts = new Set(scene.items.flatMap(item => item.kind === 'text' ? [item.font] : []));
    const load = this.options.loadFontBytes ?? defaultFetchFontBytes;
    const rules = [...fonts].flatMap(font => {
      const { asset, weight, family } = DIAGRAM_FONTS[font];
      return Object.entries(FONT_SUBSETS).map(async ([subset, range]) => {
        const path = `/fonts/${asset}-${subset}-${weight}-normal.woff2`;
        let encoded = this.fontAssets.get(path);
        if (!encoded) {
          encoded = load(path).then(uint8ToBase64);
          this.fontAssets.set(path, encoded);
        }
        const content = await encoded;
        return `@font-face{font-family:"${family}";font-weight:${weight};src:url(data:font/woff2;base64,${content}) format("woff2");unicode-range:${range}}`;
      });
    });
    return (await Promise.all(rules)).join('\n');
  }

  private async rasterize(svg: string, scene: DrawingScene): Promise<string> {
    const width = Math.ceil(scene.bounds.width);
    const height = Math.ceil(scene.bounds.height);
    if (width > 8192 || height > 8192 || width * height > 8_388_608) throw new Error('Raster dimensions exceed export limit');
    return (this.options.rasterize ?? rasterizeDiagram)(svg, width, height);
  }

  private isCurrent = () => !this.options.signal?.aborted && (this.options.isCurrent?.() ?? true);

  readonly exportSnapshot: ExportSnapshot = async <J extends DiagramJob<'export'> | ModelJob<'export'>>(
    request: ExportRequest, frozenDoc: ProjectDocument, job: J,
  ): Promise<JobReply<FileArtifact, ExportError, J>> => {
    if (!this.isCurrent()) return { job, result: err({ code: 'cancelled' }) };
    if (!hasExportScope(request, frozenDoc, job)) return { job, result: err({ code: 'invalidScope' }) };
    try {
      const reply = await this.renderSnapshot(request, frozenDoc, job);
      return this.isCurrent() ? reply : { job, result: err({ code: 'cancelled' }) };
    } catch {
      return { job, result: err({ code: this.isCurrent() ? 'renderFailed' : 'cancelled' }) };
    }
  };

  private async renderSnapshot<J extends DiagramJob<'export'> | ModelJob<'export'>>(
    request: ExportRequest, frozenDoc: ProjectDocument, job: J,
  ): Promise<JobReply<FileArtifact, ExportError, J>> {
    const model = frozenDoc.models.find(candidate => candidate.id === job.modelId)!;
    const baseSlug = sanitizeSlug(frozenDoc.meta.title) || 'casemodel-project';
    if (request.format === 'json') {
      return { job, result: ok({
        bytes: new TextEncoder().encode(`${JSON.stringify(frozenDoc, null, 2)}\n`),
        filename: `${baseSlug}.bpw.json`,
        mimeType: 'application/json',
      }) };
    }
    if (request.format === 'pdf') return this.exportPdfReport(frozenDoc, model.id, job, baseSlug);
    const scene = await this.prepareScene(frozenDoc, job, request.scope.diagramId, this.isCurrent);
    if (!scene.ok) return { job, result: err(exportGeometryError(scene.error)) };
    if (!this.isCurrent()) return { job, result: err({ code: 'cancelled' }) };
    const code = deriveDisplayCodes(model).diagramCodes.get(request.scope.diagramId) ?? 'diagram';
    const filename = `${baseSlug}-${sanitizeSlug(code)}`;
    const fonts = await this.fontCss(scene.value).catch(() => null);
    if (!this.isCurrent()) return { job, result: err({ code: 'cancelled' }) };
    if (fonts === null) return { job, result: err({ code: 'io' }) };
    const svgText = sceneToPortableSvg(scene.value, fonts);
    if (request.format === 'svg') {
      return { job, result: ok({ bytes: new TextEncoder().encode(svgText), filename: `${filename}.svg`, mimeType: 'image/svg+xml' }) };
    }

    const png = await this.rasterize(svgText, scene.value);
    return { job, result: ok({ bytes: base64DataUrlToBytes(png), filename: `${filename}.png`, mimeType: 'image/png' }) };
  }

  private async exportPdfReport<J extends DiagramJob<'export'> | ModelJob<'export'>>(
    frozenDoc: ProjectDocument,
    modelId: ProjectDocument['models'][number]['id'],
    job: J,
    baseSlug: string,
  ): Promise<JobReply<FileArtifact, ExportError, J>> {
    const model = frozenDoc.models.find((m) => m.id === modelId);
    if (!model) {
      return { job, result: err({ code: 'renderFailed' }) };
    }

    try {
      const fontLoader = this.options.loadFontBytes ?? defaultFetchFontBytes;
      const fonts = await ensurePdfFontsLoaded(fontLoader).catch(() => null);
      if (!this.isCurrent()) {
        return { job, result: err({ code: 'cancelled' }) };
      }

      if (!fonts) return { job, result: err({ code: 'io' }) };

      const checkJob = { ...job, diagramId: undefined, jobId: jobIdSchema.parse(this.ids.nextId('job')), task: 'check' as const };
      const checkReply = (() => {
        try { return checkWholeModel(checkJob, frozenDoc); }
        catch { return null; }
      })();
      if (!checkReply || !matchesJob(checkJob, checkReply.job) || !checkReply.result.ok || checkReply.result.value.coverage !== 'wholeModel') {
        return { job, result: err({ code: 'checkFailed' }) };
      }
      const diagnostics = checkReply.result.value.issues;
      const scenesByDiagram = new Map<DiagramId, DrawingScene>();
      for (const d of collectDepthFirstDiagrams(model)) {
        const built = await this.prepareScene(frozenDoc, job, d.id, this.isCurrent);
        if (!built.ok) return { job, result: err(exportGeometryError(built.error)) };
        if (!this.isCurrent()) return { job, result: err({ code: 'cancelled' }) };
        scenesByDiagram.set(d.id, built.value);
      }
      const plan = buildPdfReportPlan(frozenDoc, modelId, scenesByDiagram, diagnostics);
      if (!plan || plan.diagramPages.length !== model.diagrams.length) {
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
      if (!this.isCurrent()) return { job, result: err({ code: 'cancelled' }) };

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
      if (!this.isCurrent()) return { job, result: err({ code: 'cancelled' }) };

      // Diagram pages in depth-first order
      for (const page of plan.diagramPages) {
        if (!this.isCurrent()) return { job, result: err({ code: 'cancelled' }) };
        doc.addPage('a4', 'landscape');
        reportProgress(`Отрисовка диаграммы ${page.code} (${page.notation})`);
        const fontCss = await this.fontCss(page.scene).catch(() => null);
        if (!this.isCurrent()) return { job, result: err({ code: 'cancelled' }) };
        if (fontCss === null) return { job, result: err({ code: 'io' }) };
        const png = await this.rasterize(sceneToPortableSvg(page.scene, fontCss), page.scene);
        if (!this.isCurrent()) return { job, result: err({ code: 'cancelled' }) };
        const { width, height } = page.scene.bounds;
        const scale = Math.min((pageW - 36) / width, (pageH - 36) / height);
        doc.addImage(png, 'PNG', (pageW - width * scale) / 2, (pageH - height * scale) / 2,
          width * scale, height * scale, undefined, 'FAST');
        if (scale < 0.55) {
          doc.setFont('DejaVuSans', 'normal');
          doc.setFontSize(8);
          doc.setTextColor(180, 83, 9);
          doc.text(`Масштаб уменьшен (${Math.round(scale * 100)}%) — для высокой читаемости экспортируйте диаграмму в SVG.`, 18, pageH - 7);
          doc.setTextColor(0, 0, 0);
        }
        await yieldTick();
      }

      // Deduplicated Arrow & Actor Dictionary
      if (plan.dictionaryRows.length > 0) {
        if (!this.isCurrent()) return { job, result: err({ code: 'cancelled' }) };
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
        if (!this.isCurrent()) return { job, result: err({ code: 'cancelled' }) };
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
          const msgLines = doc.splitTextToSize((this.options.formatDiagnostic ?? formatDiagnosticSummaryRu)(d), pageW - 365) as string[];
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
