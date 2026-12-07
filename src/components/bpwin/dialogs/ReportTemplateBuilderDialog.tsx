'use client';

import { useMemo, useState } from 'react';
import {
  DEFAULT_RTB_CONFIG,
  generateRtbCsv,
  generateRtbHtml,
  generateRtbRtf,
  type RtbSectionConfig,
} from '../../../core/generators/rtb';
import { CATALOG } from '../../../i18n/catalog';
import { useWorkbenchRuntime, useWorkbenchSelector } from '../WorkbenchContext';
import { DialogFrame } from './DialogFrame';

export function ReportTemplateBuilderDialog({ onClose }: { onClose: () => void }) {
  const { downloader } = useWorkbenchRuntime();
  const locale = useWorkbenchSelector((s) => s.locale);
  const doc = useWorkbenchSelector((s) => s.doc);
  const validationState = useWorkbenchSelector((s) => s.validationState);
  const isRu = locale === 'ru';

  const [cfg, setCfg] = useState<RtbSectionConfig>(DEFAULT_RTB_CONFIG);
  const diagnostics = useMemo(
    () =>
      validationState.status === 'errors' || validationState.status === 'warnings'
        ? validationState.issues
        : [],
    [validationState],
  );

  const htmlPreview = useMemo(
    () => generateRtbHtml(doc, diagnostics, cfg, locale),
    [cfg, diagnostics, doc, locale],
  );

  const toggle = (key: keyof RtbSectionConfig) =>
    setCfg((prev) => ({ ...prev, [key]: !prev[key] }));

  const labels: { key: keyof RtbSectionConfig; label: string }[] = [
    { key: 'overview', label: isRu ? 'Паспорт модели' : 'Model Overview' },
    { key: 'nodeTree', label: isRu ? 'Дерево узлов' : 'Node Tree' },
    { key: 'activities', label: isRu ? 'Работы и роли' : 'Activities & Roles' },
    { key: 'dictionary', label: isRu ? 'Словарь стрелок' : 'Arrow Dictionary' },
    { key: 'abc', label: isRu ? 'Стоимостной анализ ABC' : 'ABC Cost Rollup' },
    { key: 'roles', label: isRu ? 'Справочник ролей' : 'Roles' },
    { key: 'udps', label: isRu ? 'Свойства UDP' : 'UDP Values' },
    { key: 'elaborations', label: 'IDEF3 Elaborations' },
    { key: 'diagnostics', label: isRu ? 'Диагностика модели' : 'Diagnostics' },
  ];

  const baseName = (doc.models[0].title || 'report').replace(/\s+/g, '_');

  return (
    <DialogFrame
      title={isRu ? 'Генератор отчётов (Report Template Builder)' : 'Report Template Builder (RTB)'}
      onClose={onClose}
      widthClass="w-[820px]"
      testId="dialog-rtb"
    >
      <div className="grid grid-cols-[220px_1fr] gap-3">
        <div className="bpwin-raised p-2 space-y-1.5">
          <div className="font-semibold pb-1 border-b border-slate-300">
            {isRu ? 'Разделы отчёта' : 'Report Sections'}
          </div>
          {labels.map((item) => (
            <label key={item.key} className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={cfg[item.key]}
                onChange={() => toggle(item.key)}
              />
              <span>{item.label}</span>
            </label>
          ))}
        </div>

        <div className="bpwin-sunken bg-white h-[360px] overflow-hidden">
          <iframe
            title="RTB Preview"
            srcDoc={htmlPreview}
            className="w-full h-full border-0"
          />
        </div>
      </div>

      <div className="flex flex-wrap justify-between items-center gap-2 pt-2 border-t border-[#808080]">
        <div className="flex gap-2">
          <button
            type="button"
            data-testid="rtb-export-html"
            onClick={() =>
              downloader.download({
                bytes: new TextEncoder().encode(htmlPreview),
                filename: `${baseName}_report.html`,
                mimeType: 'application/json',
              })
            }
            className="bpwin-btn px-3 py-1 font-semibold"
          >
            {isRu ? 'Экспорт HTML' : 'Export HTML'}
          </button>
          <button
            type="button"
            data-testid="rtb-export-rtf"
            onClick={() => {
              const rtf = generateRtbRtf(doc, diagnostics, cfg, locale);
              downloader.download({
                bytes: new TextEncoder().encode(rtf),
                filename: `${baseName}_report.rtf`,
                mimeType: 'application/json',
              });
            }}
            className="bpwin-btn px-3 py-1 font-semibold"
          >
            {isRu ? 'Экспорт RTF (Word)' : 'Export RTF (Word)'}
          </button>
          <button
            type="button"
            data-testid="rtb-export-csv"
            onClick={() => {
              const csv = generateRtbCsv(doc);
              downloader.download({
                bytes: new TextEncoder().encode(csv),
                filename: `${baseName}_abc.csv`,
                mimeType: 'application/json',
              });
            }}
            className="bpwin-btn px-3 py-1"
          >
            CSV (ABC)
          </button>
        </div>
        <button type="button" onClick={onClose} className="bpwin-btn px-4 py-1">
          {CATALOG[locale].common.close}
        </button>
      </div>
    </DialogFrame>
  );
}
