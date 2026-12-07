'use client';

import { useMemo, useState } from 'react';
import { buildDrawingScene } from '../../../core/generators/scene';
import { renderSceneToSvg } from '../../../core/generators/svg';
import { CATALOG } from '../../../i18n/catalog';
import { useWorkbenchRuntime, useWorkbenchSelector } from '../WorkbenchContext';
import { DialogFrame } from './DialogFrame';

export function PrintPreviewDialog({ onClose }: { onClose: () => void }) {
  const rt = useWorkbenchRuntime();
  const locale = useWorkbenchSelector((s) => s.locale);
  const doc = useWorkbenchSelector((s) => s.doc);
  const activeWindowId = useWorkbenchSelector((s) => s.activeWindowId);
  const isRu = locale === 'ru';

  const [tiles, setTiles] = useState<'1x1' | '2x1' | '2x2'>('1x1');
  const svgMarkup = useMemo(
    () => renderSceneToSvg(buildDrawingScene(doc, activeWindowId)),
    [activeWindowId, doc],
  );

  const cols = tiles === '1x1' ? 1 : 2;
  const rows = tiles === '2x2' ? 2 : 1;

  return (
    <DialogFrame
      title={isRu ? 'Предварительный просмотр печати (Print Preview)' : 'Print Preview & Page Tiling'}
      onClose={onClose}
      widthClass="w-[780px]"
      testId="dialog-print-preview"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-semibold">{isRu ? 'Разбивка на листы:' : 'Page Tiling:'}</span>
          {(['1x1', '2x1', '2x2'] as const).map((t) => (
            <button
              key={t}
              type="button"
              data-active={tiles === t}
              onClick={() => setTiles(t)}
              className="bpwin-btn px-2 py-0.5 bpwin-mono"
            >
              {t}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() =>
              void rt.triggerExport({
                format: 'pdf',
                scope: { kind: 'model', modelId: doc.models[0].id },
              })
            }
            className="bpwin-btn px-3 py-1 font-semibold"
          >
            {isRu ? 'Сохранить PDF' : 'Save PDF'}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="bpwin-btn px-3 py-1 font-semibold"
          >
            {isRu ? 'Печать…' : 'Print…'}
          </button>
        </div>
      </div>

      <div
        className="bpwin-sunken bg-slate-600 p-4 grid gap-3 max-h-[420px] overflow-auto"
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: cols * rows }, (_, idx) => {
          const r = Math.floor(idx / cols);
          const c = idx % cols;
          const viewW = Math.round(1280 / cols);
          const viewH = Math.round(880 / rows);
          const slicedSvg = svgMarkup.replace(
            'viewBox="0 0 1280 880"',
            `viewBox="${c * viewW} ${r * viewH} ${viewW} ${viewH}"`,
          );
          return (
            <div key={idx} className="bg-white shadow border border-slate-900 p-1">
              <div className="text-[10px] bpwin-mono text-slate-500 mb-0.5">
                {isRu ? `Лист ${idx + 1}` : `Sheet ${idx + 1}`}
              </div>
              <div
                className="w-full overflow-hidden [&>svg]:w-full [&>svg]:h-auto"
                dangerouslySetInnerHTML={{ __html: slicedSvg }}
              />
            </div>
          );
        })}
      </div>

      <div className="flex justify-end pt-2 border-t border-[#808080]">
        <button type="button" onClick={onClose} className="bpwin-btn px-4 py-1">
          {CATALOG[locale].common.close}
        </button>
      </div>
    </DialogFrame>
  );
}
