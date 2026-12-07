'use client';

import { useState } from 'react';
import type { UdpDataType } from '../../../core/schema/process/document';
import { CATALOG } from '../../../i18n/catalog';
import { useWorkbenchRuntime, useWorkbenchSelector } from '../WorkbenchContext';
import { DialogFrame } from './DialogFrame';

export function UdpEditorDialog({ onClose }: { onClose: () => void }) {
  const { store, ids } = useWorkbenchRuntime();
  const locale = useWorkbenchSelector((s) => s.locale);
  const doc = useWorkbenchSelector((s) => s.doc);
  const isRu = locale === 'ru';
  const defs = doc.models[0].udpDefinitions ?? [];

  const [name, setName] = useState('');
  const [target, setTarget] = useState<'activity' | 'arrow' | 'model'>('activity');
  const [dataType, setDataType] = useState<UdpDataType>('text');
  const [defaultValue, setDefaultValue] = useState('');
  const [listValues, setListValues] = useState('');

  const handleAdd = () => {
    if (!name.trim()) return;
    store.getState().dispatchCommand({
      kind: 'upsertUdpDefinition',
      udp: {
        id: ids.nextId('udp'),
        name: name.trim(),
        target,
        dataType,
        defaultValue: defaultValue.trim() || undefined,
        listValues:
          dataType === 'list'
            ? listValues
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean)
            : undefined,
      },
    });
    setName('');
    setDefaultValue('');
    setListValues('');
  };

  return (
    <DialogFrame
      title={isRu ? 'Пользовательские свойства (UDP Definitions)' : 'User-Defined Properties (UDP)'}
      onClose={onClose}
      widthClass="w-[620px]"
      testId="dialog-udp"
    >
      <div className="bpwin-raised p-2 space-y-2">
        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="block text-[11px] font-semibold">{CATALOG[locale].common.name}</label>
            <input
              data-testid="udp-new-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bpwin-sunken px-1.5 py-1 bg-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold">{isRu ? 'Объект' : 'Target'}</label>
            <select
              value={target}
              onChange={(e) => setTarget(e.target.value as 'activity' | 'arrow' | 'model')}
              className="w-full bpwin-sunken px-1.5 py-1 bg-white"
            >
              <option value="activity">{isRu ? 'Работа / Процесс' : 'Activity / Process'}</option>
              <option value="arrow">{isRu ? 'Стрелка / Поток' : 'Arrow / Concept'}</option>
              <option value="model">{isRu ? 'Модель' : 'Model'}</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold">{isRu ? 'Тип данных' : 'Data Type'}</label>
            <select
              value={dataType}
              onChange={(e) => setDataType(e.target.value as UdpDataType)}
              className="w-full bpwin-sunken px-1.5 py-1 bg-white"
            >
              <option value="text">Text</option>
              <option value="integer">Integer</option>
              <option value="number">Number</option>
              <option value="date">Date</option>
              <option value="boolean">Boolean</option>
              <option value="list">List</option>
            </select>
          </div>
        </div>
        <div className="flex gap-2 items-end">
          <div className="flex-1">
            <label className="block text-[11px]">{isRu ? 'Значение по умолчанию' : 'Default Value'}</label>
            <input
              value={defaultValue}
              onChange={(e) => setDefaultValue(e.target.value)}
              className="w-full bpwin-sunken px-1.5 py-1 bg-white"
            />
          </div>
          {dataType === 'list' && (
            <div className="flex-1">
              <label className="block text-[11px]">{isRu ? 'Значения списка (через запятую)' : 'List values (comma-separated)'}</label>
              <input
                value={listValues}
                onChange={(e) => setListValues(e.target.value)}
                className="w-full bpwin-sunken px-1.5 py-1 bg-white"
              />
            </div>
          )}
          <button
            type="button"
            data-testid="udp-add-btn"
            onClick={handleAdd}
            className="bpwin-btn px-3 py-1 font-semibold"
          >
            {CATALOG[locale].common.add}
          </button>
        </div>
      </div>

      <div className="bpwin-sunken bg-white max-h-[220px] overflow-y-auto divide-y divide-slate-200">
        {defs.map((u) => (
          <div key={u.id} className="px-2 py-1.5 flex items-center justify-between">
            <div>
              <span className="font-semibold">{u.name}</span>{' '}
              <span className="bpwin-mono text-[11px] text-slate-600">
                [{u.target} · {u.dataType}]
              </span>
            </div>
            <button
              type="button"
              onClick={() => store.getState().dispatchCommand({ kind: 'deleteUdpDefinition', id: u.id })}
              className="bpwin-btn px-2 py-0.5 text-red-800"
            >
              {CATALOG[locale].common.delete}
            </button>
          </div>
        ))}
      </div>

      <div className="flex justify-end pt-2 border-t border-[#808080]">
        <button type="button" onClick={onClose} className="bpwin-btn px-4 py-1">
          {CATALOG[locale].common.close}
        </button>
      </div>
    </DialogFrame>
  );
}
