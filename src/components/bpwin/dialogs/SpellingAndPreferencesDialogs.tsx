'use client';

import { useMemo, useState } from 'react';
import {
  diagramIdSchema,
  endIdSchema,
  nodeIdSchema,
  relationIdSchema,
} from '../../../core/schema/common/ids';
import { deriveDisplayCodes } from '../../../core/schema/process/display-codes';
import { CATALOG } from '../../../i18n/catalog';
import { useWorkbenchRuntime, useWorkbenchSelector } from '../WorkbenchContext';
import { DialogFrame } from './DialogFrame';

export function SpellingCheckerDialog({ onClose }: { onClose: () => void }) {
  const { store } = useWorkbenchRuntime();
  const locale = useWorkbenchSelector((s) => s.locale);
  const doc = useWorkbenchSelector((s) => s.doc);
  const model = doc.models[0];
  const isRu = locale === 'ru';

  const issues = useMemo(() => {
    const out: { id: string; location: string; message: string; diagId?: typeof model.root }[] = [];
    for (const d of model.diagrams) {
      for (const n of d.nodes) {
        const text = 'name' in n ? n.name : n.kind === 'note' ? n.text : '';
        if (/\b(\S+)\s+\1\b/i.test(text)) {
          out.push({
            id: `dup-${n.id}`,
            location: `${d.title}: ${text}`,
            message: isRu ? 'Повторяющееся слово в названии' : 'Repeated word detected',
            diagId: d.id,
          });
        }
        if (/\s{2,}/.test(text)) {
          out.push({
            id: `spc-${n.id}`,
            location: `${d.title}: ${text}`,
            message: isRu ? 'Двойной пробел в тексте' : 'Double whitespace found',
            diagId: d.id,
          });
        }
      }
    }
    return out;
  }, [isRu, model]);

  return (
    <DialogFrame
      title={isRu ? 'Проверка орфографии модели (Spelling Checker)' : 'Model Spelling Checker'}
      onClose={onClose}
      widthClass="w-[540px]"
      testId="dialog-spelling"
    >
      <div className="bpwin-sunken bg-white max-h-[220px] overflow-y-auto divide-y">
        {issues.length === 0 ? (
          <div className="p-4 text-center text-emerald-700 font-semibold">
            {isRu
              ? 'Ошибок орфографии и форматирования текста в модели не найдено.'
              : 'No spelling or spacing issues found.'}
          </div>
        ) : (
          issues.map((iss) => (
            <div
              key={iss.id}
              onClick={() => {
                if (iss.diagId) store.getState().openDiagramWindow(iss.diagId);
              }}
              className="p-2 hover:bg-slate-100 cursor-pointer"
            >
              <div className="font-semibold">{iss.location}</div>
              <div className="text-[11px] text-amber-800">{iss.message}</div>
            </div>
          ))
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

export function PreferencesDialog({ onClose }: { onClose: () => void }) {
  const { store } = useWorkbenchRuntime();
  const locale = useWorkbenchSelector((s) => s.locale);
  const doc = useWorkbenchSelector((s) => s.doc);
  const showGrid = useWorkbenchSelector((s) => s.showGrid);
  const snapToGrid = useWorkbenchSelector((s) => s.snapToGrid);
  const showSquiggles = useWorkbenchSelector((s) => s.showSquiggles);
  const showIcomCodes = useWorkbenchSelector((s) => s.showIcomCodes);
  const showCrossingHops = useWorkbenchSelector((s) => s.showCrossingHops);
  const isRu = locale === 'ru';

  const opts = doc.models[0].displayOptions ?? {};
  const [showShadows, setShowShadows] = useState(opts.showShadows ?? true);
  const [markUndecomposed, setMarkUndecomposed] = useState(opts.markUndecomposedDiagonal ?? true);
  const [showTunnels, setShowTunnels] = useState(opts.showTunnels ?? true);

  const handleSave = () => {
    store.getState().dispatchCommand({
      kind: 'updateModelExtendedMeta',
      patch: {
        displayOptions: {
          showShadows,
          markUndecomposedDiagonal: markUndecomposed,
          showTunnels,
        },
      },
    });
    onClose();
  };

  return (
    <DialogFrame
      title={isRu ? 'Настройки BPwin (Preferences & Display)' : 'BPwin Preferences & Display Options'}
      onClose={onClose}
      widthClass="w-[460px]"
      testId="dialog-preferences"
    >
      <div className="space-y-1.5">
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={showGrid}
            onChange={() => store.getState().togglePanel('grid')}
          />
          <span>{CATALOG[locale].viewMenu.grid}</span>
        </label>
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={snapToGrid}
            onChange={() => store.getState().togglePanel('snap')}
          />
          <span>{CATALOG[locale].viewMenu.snapToGrid}</span>
        </label>
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={showSquiggles}
            onChange={() => store.getState().togglePanel('squiggles')}
          />
          <span>{CATALOG[locale].viewMenu.squiggles}</span>
        </label>
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={showIcomCodes}
            onChange={() => store.getState().togglePanel('icomCodes')}
          />
          <span>{CATALOG[locale].viewMenu.icomCodes}</span>
        </label>
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={showCrossingHops}
            onChange={() => store.getState().togglePanel('crossingHops')}
          />
          <span>{isRu ? 'Мост-дуги на пересечениях стрелок' : 'Arrow Crossing Bridge Hops'}</span>
        </label>
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={showShadows}
            onChange={(e) => setShowShadows(e.target.checked)}
          />
          <span>{isRu ? 'Тени блоков (Activity Box Shadows)' : 'Activity Box Shadows'}</span>
        </label>
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={markUndecomposed}
            onChange={(e) => setMarkUndecomposed(e.target.checked)}
          />
          <span>{isRu ? 'Угловая метка декомпозиции' : 'Mark Decomposed Activity Corner'}</span>
        </label>
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={showTunnels}
            onChange={(e) => setShowTunnels(e.target.checked)}
          />
          <span>{isRu ? 'Отображать скобки туннелей ( )' : 'Display Tunnel Symbols ( )'}</span>
        </label>
      </div>
      <div className="flex justify-end gap-2 pt-2 border-t border-[#808080]">
        <button data-default type="button" onClick={handleSave} className="bpwin-btn px-4 py-1 font-semibold">
          {CATALOG[locale].common.ok}
        </button>
        <button type="button" onClick={onClose} className="bpwin-btn px-4 py-1">
          {CATALOG[locale].common.cancel}
        </button>
      </div>
    </DialogFrame>
  );
}

export function GoToDiagramDialog({ onClose }: { onClose: () => void }) {
  const { store } = useWorkbenchRuntime();
  const locale = useWorkbenchSelector((s) => s.locale);
  const doc = useWorkbenchSelector((s) => s.doc);
  const model = doc.models[0];
  const codes = deriveDisplayCodes(model);
  const [query, setQuery] = useState('');
  const isRu = locale === 'ru';

  const items = model.diagrams.filter((d) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      d.title.toLowerCase().includes(q) ||
      (codes.diagramCodes[d.id] ?? '').toLowerCase().includes(q)
    );
  });

  return (
    <DialogFrame
      title={isRu ? 'Перейти к диаграмме (Go To Diagram)' : 'Go To Diagram'}
      onClose={onClose}
      widthClass="w-[460px]"
      testId="dialog-goto-diagram"
    >
      <input
        autoFocus
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={isRu ? 'Поиск по коду или названию…' : 'Filter by code or title…'}
        className="w-full bpwin-sunken bg-white px-2 py-1"
      />
      <div className="bpwin-sunken bg-white max-h-[200px] overflow-y-auto divide-y">
        {items.map((d) => (
          <div
            key={d.id}
            onClick={() => {
              store.getState().openDiagramWindow(d.id);
              onClose();
            }}
            className="px-2 py-1.5 hover:bg-[#0A246A] hover:text-white cursor-pointer flex items-center justify-between"
          >
            <span>
              <strong className="bpwin-mono mr-2">{codes.diagramCodes[d.id]}</strong>
              {d.title}
            </span>
            <span className="text-[10px] opacity-75">{d.notation}</span>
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

export function AddOrgChartDialog({ onClose }: { onClose: () => void }) {
  const { store, ids } = useWorkbenchRuntime();
  const locale = useWorkbenchSelector((s) => s.locale);
  const doc = useWorkbenchSelector((s) => s.doc);
  const isRu = locale === 'ru';
  const [title, setTitle] = useState(isRu ? 'Организационная структура' : 'Organization Chart');

  const handleCreate = () => {
    const roles = doc.models[0].roles ?? [];
    const newDiagramId = diagramIdSchema.parse(ids.nextId('diag'));
    const headId = nodeIdSchema.parse(ids.nextId('node'));
    const units = [
      {
        id: headId,
        name: isRu ? 'Руководитель блока' : 'Operations Head',
        bounds: { x: 480, y: 180, width: 180, height: 68 },
      },
      ...(roles.length > 0 ? roles : [{ id: 'role_team', name: isRu ? 'Отдел обработки' : 'Processing Unit' }]).map(
        (r, i) => ({
          id: nodeIdSchema.parse(ids.nextId('node')),
          name: r.name,
          roleId: r.id,
          parentUnitId: headId,
          linkId: relationIdSchema.parse(ids.nextId('rel')),
          fromEndId: endIdSchema.parse(ids.nextId('end')),
          toEndId: endIdSchema.parse(ids.nextId('end')),
          bounds: { x: 180 + i * 240, y: 340, width: 170, height: 68 },
        }),
      ),
    ];

    store.getState().dispatchCommand({
      kind: 'createOrgChartDiagram',
      newDiagramId,
      title: title.trim() || 'Organization Chart',
      units,
    });
    store.getState().openDiagramWindow(newDiagramId);
    onClose();
  };

  return (
    <DialogFrame
      title={isRu ? 'Создать диаграмму оргструктуры (Organization Chart)' : 'Create Organization Chart'}
      onClose={onClose}
      widthClass="w-[440px]"
      testId="dialog-add-orgchart"
    >
      <div>
        <label className="block mb-1 font-semibold">{CATALOG[locale].common.name}</label>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="w-full bpwin-sunken bg-white px-2 py-1"
        />
      </div>
      <div className="flex justify-end gap-2 pt-2 border-t border-[#808080]">
        <button data-default
          type="button"
          data-testid="add-orgchart-confirm"
          onClick={handleCreate}
          className="bpwin-btn px-4 py-1 font-semibold"
        >
          {CATALOG[locale].common.ok}
        </button>
        <button type="button" onClick={onClose} className="bpwin-btn px-4 py-1">
          {CATALOG[locale].common.cancel}
        </button>
      </div>
    </DialogFrame>
  );
}
