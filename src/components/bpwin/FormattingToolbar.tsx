'use client';

import { useWorkbenchRuntime, useWorkbenchSelector } from './WorkbenchContext';
import { NativeToolGlyph } from './NativeToolGlyph';

const FILL_SWATCHES = ['#FFFFFF', '#FEF9C3', '#DBEAFE', '#DCFCE7', '#FCE7F3', '#F1F5F9'];
const STROKE_SWATCHES = ['#111827', '#1D4ED8', '#B91C1C', '#047857', '#6D28D9'];

const MODEL_MART_TOOLS = [
  [21, 'Открыть модель', 'Open model'],
  [22, 'Сохранить модель', 'Save model'],
  [23, 'Заблокировать модель', 'Lock model'],
  [24, 'Диспетчер библиотек', 'Library Manager'],
  [25, 'Обновить', 'Refresh'],
  [26, 'Просмотреть изменения', 'Review Changes'],
  [27, 'Версии модели', 'Versions'],
  [28, 'Подключение к ModelMart', 'ModelMart Connection'],
  [29, 'Управление доступом', 'Security Manager'],
  [30, 'Синхронизация ModelMart', 'ModelMart Synchronizer'],
] as const;

export function ModelMartToolbar() {
  const { store } = useWorkbenchRuntime();
  const ru = useWorkbenchSelector((s) => s.locale === 'ru');
  return (
    <div className="desktop-strip modelmart-strip" data-testid="modelmart-toolbar"
      role="group" aria-label={ru ? 'Панель ModelMart' : 'ModelMart Toolbar'}>
      {MODEL_MART_TOOLS.map(([cell, russian, english]) => {
        const label = ru ? russian : english;
        const isConnection = cell === 28;
        return (
          <button key={cell} type="button" disabled={!isConnection} className="bpwin-tool-btn"
            title={label} aria-label={label}
            onClick={isConnection ? () => store.getState().setActiveDialog({ kind: 'modelMart' }) : undefined}>
            <NativeToolGlyph toolbar="modeling" cell={cell} />
          </button>
        );
      })}
    </div>
  );
}

export function FormattingToolbar() {
  const { store } = useWorkbenchRuntime();
  const locale = useWorkbenchSelector((s) => s.locale);
  const doc = useWorkbenchSelector((s) => s.doc);
  const selection = useWorkbenchSelector((s) => s.selection);

  const firstId = selection?.ids[0];
  const currStyle = firstId ? doc.presentation.styles[firstId] : undefined;

  const updateStyle = (patch: {
    fill?: string;
    stroke?: string;
    textSize?: number;
    fontWeight?: 'normal' | 'bold';
    fontStyle?: 'normal' | 'italic';
  }) => {
    if (!firstId) return;
    store.getState().dispatchCommand({
      kind: 'updateStyle',
      target: firstId,
      style: patch,
    });
  };

  return (
    <div className="desktop-strip formatting-strip">
      <span className="text-slate-700">{locale === 'ru' ? 'Шрифт:' : 'Font:'}</span>
      <select
        disabled={!firstId}
        value={currStyle?.textSize ?? 12}
        onChange={(e) => updateStyle({ textSize: Number(e.target.value) })}
        className="bpwin-sunken px-1 py-0 text-[11px] bg-white"
      >
        {[10, 11, 12, 14, 16].map((sz) => (
          <option key={sz} value={sz}>
            {sz} px
          </option>
        ))}
      </select>

      <button
        type="button"
        disabled={!firstId}
        data-active={currStyle?.fontWeight === 'bold'}
        className="bpwin-tool-btn px-1.5 py-0 font-bold"
        onClick={() =>
          updateStyle({ fontWeight: currStyle?.fontWeight === 'bold' ? 'normal' : 'bold' })
        }
      >
        B
      </button>
      <button
        type="button"
        disabled={!firstId}
        data-active={currStyle?.fontStyle === 'italic'}
        className="bpwin-tool-btn px-1.5 py-0 italic"
        onClick={() =>
          updateStyle({ fontStyle: currStyle?.fontStyle === 'italic' ? 'normal' : 'italic' })
        }
      >
        I
      </button>

      <div className="w-[1px] h-4 bg-[#808080]" />
      <span className="text-slate-700">{locale === 'ru' ? 'Заливка:' : 'Fill:'}</span>
      <div className="flex items-center gap-0.5">
        {FILL_SWATCHES.map((col) => (
          <button
            key={col}
            type="button"
            disabled={!firstId}
            title={col}
            onClick={() => updateStyle({ fill: col })}
            className="w-3.5 h-3.5 border border-slate-700 cursor-pointer disabled:opacity-40"
            style={{ backgroundColor: col }}
          />
        ))}
      </div>

      <div className="w-[1px] h-4 bg-[#808080]" />
      <span className="text-slate-700">{locale === 'ru' ? 'Линия:' : 'Line:'}</span>
      <div className="flex items-center gap-0.5">
        {STROKE_SWATCHES.map((col) => (
          <button
            key={col}
            type="button"
            disabled={!firstId}
            title={col}
            onClick={() => updateStyle({ stroke: col })}
            className="w-3.5 h-3.5 border border-white cursor-pointer disabled:opacity-40"
            style={{ backgroundColor: col }}
          />
        ))}
      </div>
    </div>
  );
}
