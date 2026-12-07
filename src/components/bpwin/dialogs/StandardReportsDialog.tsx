'use client';

import { useMemo, useState } from 'react';
import {
  generateStandardBpwinReport,
  generateWebPublisherHtml,
  type StandardReportKind,
} from '../../../core/generators/bpwin-reports';
import { CATALOG } from '../../../i18n/catalog';
import { useWorkbenchRuntime, useWorkbenchSelector } from '../WorkbenchContext';
import { DialogFrame } from './DialogFrame';

export function StandardReportsDialog({
  initialKind = 'model',
  onClose,
}: {
  initialKind?: StandardReportKind;
  onClose: () => void;
}) {
  const { downloader } = useWorkbenchRuntime();
  const locale = useWorkbenchSelector((s) => s.locale);
  const doc = useWorkbenchSelector((s) => s.doc);
  const activeWindowId = useWorkbenchSelector((s) => s.activeWindowId);
  const validationState = useWorkbenchSelector((s) => s.validationState);
  const isRu = locale === 'ru';

  const [kind, setKind] = useState<StandardReportKind>(initialKind);
  const diagnostics = useMemo(
    () =>
      validationState.status === 'errors' || validationState.status === 'warnings'
        ? validationState.issues
        : [],
    [validationState],
  );

  const html = useMemo(
    () => generateStandardBpwinReport(doc, diagnostics, kind, locale, activeWindowId),
    [activeWindowId, diagnostics, doc, kind, locale],
  );

  const reportOptions: { id: StandardReportKind; label: string }[] = [
    { id: 'model', label: isRu ? 'Отчёт по модели (Model)' : 'Model Report' },
    { id: 'diagram', label: isRu ? 'Отчёт по диаграмме (Diagram)' : 'Diagram Report' },
    { id: 'diagramObject', label: isRu ? 'Объекты диаграмм (Diagram Object)' : 'Diagram Object Report' },
    { id: 'activityCost', label: isRu ? 'Стоимость работ (Activity Cost)' : 'Activity Cost Report' },
    { id: 'arrow', label: isRu ? 'Отчёт по стрелкам (Arrow)' : 'Arrow Report' },
    { id: 'dataUsage', label: isRu ? 'Использование данных (Data Usage CRUD)' : 'Data Usage Report' },
    { id: 'consistency', label: isRu ? 'Согласованность модели (Consistency)' : 'Model Consistency Report' },
  ];

  const baseName = doc.models[0].title.replaceAll(/\s+/g, '_') || 'model';

  return (
    <DialogFrame
      title={isRu ? 'Стандартные отчёты AllFusion BPwin & Web Publisher' : 'BPwin Standard Reports & Web Publisher'}
      onClose={onClose}
      widthClass="w-[860px]"
      testId="dialog-standard-reports"
    >
      <div className="grid grid-cols-[240px_1fr] gap-3">
        <div className="bpwin-raised p-1.5 space-y-1">
          {reportOptions.map((opt) => (
            <button
              key={opt.id}
              type="button"
              data-testid={`std-report-${opt.id}`}
              data-active={kind === opt.id}
              onClick={() => setKind(opt.id)}
              className="bpwin-btn w-full text-left px-2 py-1.5"
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="bpwin-sunken bg-white h-[380px] overflow-hidden">
          <iframe title="BPwin Standard Report Preview" srcDoc={html} className="w-full h-full border-0" />
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#808080]">
        <div className="flex gap-2">
          <button
            type="button"
            data-testid="std-report-download-html"
            onClick={() =>
              downloader.download({
                bytes: new TextEncoder().encode(html),
                filename: `${baseName}_${kind}_report.html`,
                mimeType: 'application/json',
              })
            }
            className="bpwin-btn px-3 py-1 font-semibold"
          >
            {isRu ? 'Скачать отчёт HTML' : 'Download HTML Report'}
          </button>
          <button
            type="button"
            data-testid="web-publish-btn"
            onClick={() => {
              const portalHtml = generateWebPublisherHtml(doc, diagnostics, locale);
              downloader.download({
                bytes: new TextEncoder().encode(portalHtml),
                filename: `${baseName}_web_publisher.html`,
                mimeType: 'application/json',
              });
            }}
            className="bpwin-btn px-3 py-1 font-semibold text-blue-900"
          >
            {isRu ? 'Web Publish (HTML портал)' : 'Web Publish (HTML Portal)'}
          </button>
        </div>
        <button type="button" onClick={onClose} className="bpwin-btn px-4 py-1 font-semibold">
          {CATALOG[locale].common.close}
        </button>
      </div>
    </DialogFrame>
  );
}
