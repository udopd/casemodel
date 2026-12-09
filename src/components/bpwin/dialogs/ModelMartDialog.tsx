'use client';

import type { Locale } from '../../../core/schema/common/primitives';
import { useWorkbenchSelector } from '../WorkbenchContext';
import { DialogFrame } from './DialogFrame';

export function ModelMartConnectionNotice({ locale, onClose }: {
  locale: Locale;
  onClose: () => void;
}) {
  const ru = locale === 'ru';
  return (
    <>
      <p role="status">
        {ru
          ? 'Подключение к ModelMart недоступно. Для подключения требуется совместимый сервер AllFusion Model Manager и клиент его СУБД.'
          : 'ModelMart is unavailable. A compatible AllFusion Model Manager server and database client are required.'}
      </p>
      <p>
        {ru
          ? 'Если модель открывается в установленном BPwin, сохраните её в XML или IDL и импортируйте обратно через меню «Файл».'
          : 'If you can open the model in the installed BPwin, save it as XML or IDL and import it from the File menu.'}
      </p>
      <div className="flex justify-end">
        <button type="button" className="bpwin-btn px-4 py-1" data-default onClick={onClose}>
          {ru ? 'ОК' : 'OK'}
        </button>
      </div>
    </>
  );
}

export function ModelMartDialog({ onClose }: { onClose: () => void }) {
  const locale = useWorkbenchSelector((s) => s.locale);
  return (
    <DialogFrame title={locale === 'ru' ? 'Подключение к ModelMart' : 'ModelMart Connection Manager'}
      widthClass="w-[430px]" onClose={onClose} testId="dialog-model-mart">
      <ModelMartConnectionNotice locale={locale} onClose={onClose} />
    </DialogFrame>
  );
}
