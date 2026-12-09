'use client';

import { useId } from 'react';
import type { RootNotation } from '../../../core/engine/factory';
import type { Locale } from '../../../core/schema/common/primitives';

const notations: ReadonlyArray<{ id: RootNotation; ru: string; en: string }> = [
  { id: 'IDEF0', ru: 'Бизнес-процесс', en: 'Business Process' },
  { id: 'IDEF3', ru: 'Поток работ', en: 'Process Flow' },
  { id: 'DFD', ru: 'Поток данных', en: 'Data Flow' },
];

export function RootNotationOptions({ locale, value, onChange, disabled }: {
  locale: Locale;
  value: RootNotation;
  onChange: (notation: RootNotation) => void;
  disabled?: boolean;
}) {
  const group = useId();
  return (
    <fieldset className="bpwin-notation-options" disabled={disabled}>
      <legend>{locale === 'ru' ? 'Тип' : 'Type'}</legend>
      {notations.map((notation) => (
        <label key={notation.id} className="flex items-center gap-1.5">
          <input type="radio" name={group} checked={value === notation.id}
            onChange={() => onChange(notation.id)} />
          {notation[locale]} ({notation.id})
        </label>
      ))}
    </fieldset>
  );
}
