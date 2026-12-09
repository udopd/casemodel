'use client';

import { CATALOG } from '../../../i18n/catalog';
import { SHORTCUT_GROUPS } from '../shortcuts';
import { useWorkbenchSelector } from '../WorkbenchContext';
import { DialogFrame } from './DialogFrame';

export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  const locale = useWorkbenchSelector((s) => s.locale);
  const ru = locale === 'ru';

  return (
    <DialogFrame
      title={ru ? 'Горячие клавиши и управление холстом' : 'Keyboard Shortcuts & Canvas Controls'}
      widthClass="w-[580px]"
      onClose={onClose}
      testId="dialog-shortcuts"
    >
      <div className="space-y-3 max-h-[65vh] overflow-y-auto pr-1">
        {SHORTCUT_GROUPS.map((group) => (
          <section key={group.id} className="space-y-1">
            <h3 className="font-semibold text-[#0A246A] border-b border-[#ACA899] pb-0.5">
              {ru ? group.titleRu : group.titleEn}
            </h3>
            <div className="bpwin-sunken bg-white divide-y divide-slate-200">
              {group.items.map((item) => (
                <div
                  key={item.keys}
                  className="px-2 py-1 flex items-center justify-between gap-3 text-[11px]"
                >
                  <span>{ru ? item.ru : item.en}</span>
                  <kbd className="bpwin-raised px-1.5 py-0.5 bpwin-mono text-[10px] shrink-0">
                    {item.keys}
                  </kbd>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
      <div className="flex justify-end pt-2 border-t border-[#808080]">
        <button data-default type="button" onClick={onClose} className="bpwin-btn px-4 py-1 font-semibold">
          {CATALOG[locale].common.close}
        </button>
      </div>
    </DialogFrame>
  );
}
