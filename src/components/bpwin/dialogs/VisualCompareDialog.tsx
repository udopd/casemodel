'use client';

import { useMemo, useRef, useState } from 'react';
import { createDemoBpwinProject } from '../../../core/engine/factory';
import { compareModelsVisual } from '../../../core/generators/bpwin-reports';
import { importPmxmlToProject } from '../../../core/generators/pmxml';
import type { ProjectDocument } from '../../../core/schema/project';
import { decodeProjectDocument } from '../../../core/validators/structure';
import { CATALOG } from '../../../i18n/catalog';
import { useWorkbenchRuntime, useWorkbenchSelector } from '../WorkbenchContext';
import { DialogFrame } from './DialogFrame';

export function VisualCompareDialog({ onClose }: { onClose: () => void }) {
  const { ids, clock } = useWorkbenchRuntime();
  const locale = useWorkbenchSelector((s) => s.locale);
  const doc = useWorkbenchSelector((s) => s.doc);
  const isRu = locale === 'ru';

  const fileRef = useRef<HTMLInputElement | null>(null);
  const [baseline, setBaseline] = useState<ProjectDocument>(() =>
    createDemoBpwinProject(clock.nowIso(), ids, locale),
  );
  const [baseLabel, setBaseLabel] = useState(
    isRu ? 'Эталонный учебный пример (Demo)' : 'Demo Baseline Model',
  );

  const diffs = useMemo(() => compareModelsVisual(doc, baseline), [baseline, doc]);

  const handleFile = async (file: File) => {
    const txt = await file.text();
    if (file.name.toLowerCase().endsWith('.xml')) {
      const imp = importPmxmlToProject(txt, ids, clock.nowIso());
      if (imp) {
        setBaseline(imp);
        setBaseLabel(file.name);
      }
      return;
    }
    try {
      const dec = decodeProjectDocument(JSON.parse(txt));
      if (dec.ok) {
        setBaseline(dec.value);
        setBaseLabel(file.name);
      }
    } catch {
      // Ignore malformed compare baseline
    }
  };

  return (
    <DialogFrame
      title={isRu ? 'Визуальное сравнение моделей (Visual Diagram Compare)' : 'Visual Diagram Compare'}
      onClose={onClose}
      widthClass="w-[700px]"
      testId="dialog-visual-compare"
    >
      <div className="flex items-center justify-between gap-2 bpwin-sunken bg-slate-50 px-3 py-1.5">
        <span>
          <strong>{isRu ? 'База сравнения:' : 'Baseline:'}</strong> {baseLabel}
        </span>
        <div>
          <input
            ref={fileRef}
            type="file"
            accept=".json,.xml"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleFile(f);
            }}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="bpwin-btn px-2.5 py-1 font-semibold"
          >
            {isRu ? 'Загрузить файл для сравнения…' : 'Load Baseline File…'}
          </button>
        </div>
      </div>

      <div className="bpwin-sunken bg-white max-h-[280px] overflow-y-auto">
        {diffs.length === 0 ? (
          <div className="p-6 text-center text-emerald-700 font-semibold">
            {isRu ? 'Расхождений между диаграммами не обнаружено.' : 'No differences detected.'}
          </div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead className="bg-[#ECE9D8] sticky top-0">
              <tr>
                <th className="p-1.5 border-b border-slate-300">{isRu ? 'Статус' : 'Status'}</th>
                <th className="p-1.5 border-b border-slate-300">{isRu ? 'Тип' : 'Kind'}</th>
                <th className="p-1.5 border-b border-slate-300">{isRu ? 'Код' : 'Code'}</th>
                <th className="p-1.5 border-b border-slate-300">{isRu ? 'Объект' : 'Object'}</th>
                <th className="p-1.5 border-b border-slate-300">{isRu ? 'Детали' : 'Details'}</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {diffs.map((d, i) => (
                <tr key={`${d.code}-${i}`}>
                  <td className="p-1.5">
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${
                        d.status === 'added'
                          ? 'bg-emerald-100 text-emerald-900'
                          : d.status === 'removed'
                            ? 'bg-red-100 text-red-900'
                            : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {d.status}
                    </span>
                  </td>
                  <td className="p-1.5">{d.kind}</td>
                  <td className="p-1.5 bpwin-mono">{d.code}</td>
                  <td className="p-1.5 font-semibold">{d.label}</td>
                  <td className="p-1.5 text-slate-600">{d.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="flex justify-end pt-2 border-t border-[#808080]">
        <button type="button" onClick={onClose} className="bpwin-btn px-4 py-1 font-semibold">
          {CATALOG[locale].common.close}
        </button>
      </div>
    </DialogFrame>
  );
}
