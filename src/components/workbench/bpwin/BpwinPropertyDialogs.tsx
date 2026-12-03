'use client';

import { useEffect, useRef, useState } from 'react';
import { Plus, Sparkles, Trash2, X } from 'lucide-react';
import type { IdGeneratorPort } from '@/core/ports';
import {
  conceptIdSchema,
  type Action,
  type Concept,
  type ConceptId,
  type Diagram,
  type EntityId,
  type KitFields,
  type LifecycleStatus,
  type ProcessModel,
  type ProjectDocument,
} from '@/core/schema';
import { JUNCTION_OP_LABELS_RU, LIFECYCLE_LABELS_RU, WORKBENCH_COPY_RU } from '@/i18n/ru';
import type { DictionaryEditorTab, ModelDisplayOptions } from './types';

function useModalSync(open: boolean, ref: React.RefObject<HTMLDialogElement | null>) {
  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    if (open && !dlg.open) dlg.showModal();
    else if (!open && dlg.open) dlg.close();
  }, [open, ref]);
}

/* ============================================================================
 * 1. Model Properties Dialog (BPwin Dialogs 541-545)
 * ==========================================================================*/
export interface ModelPropertiesDialogProps {
  readonly open: boolean;
  readonly initialTab: 'general' | 'purpose' | 'display' | 'kit';
  readonly document: ProjectDocument;
  readonly activeDiagram: Diagram | undefined;
  readonly displayOptions: ModelDisplayOptions;
  readonly readOnly: boolean;
  readonly onChangeDisplayOptions: (next: ModelDisplayOptions) => void;
  readonly onDispatch: (action: Action) => void;
  readonly onRenameProject: (nextTitle: string) => void;
  readonly onClose: () => void;
}

export function ModelPropertiesDialog({
  open,
  initialTab,
  document,
  activeDiagram,
  displayOptions,
  readOnly,
  onChangeDisplayOptions,
  onDispatch,
  onRenameProject,
  onClose,
}: ModelPropertiesDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const model = document.models[0];
  const activePage = activeDiagram ? document.presentation.pages[activeDiagram.id] : undefined;

  const [tab, setTab] = useState<'general' | 'purpose' | 'display' | 'kit'>(initialTab);
  const [title, setTitle] = useState(document.meta.title);
  const [author, setAuthor] = useState(model?.author ?? '');
  const [purpose, setPurpose] = useState(model?.purpose ?? '');
  const [viewpoint, setViewpoint] = useState(model?.viewpoint ?? '');
  const [prevOpen, setPrevOpen] = useState(false);

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setTab(initialTab);
      setTitle(document.meta.title);
      setAuthor(model?.author ?? '');
      setPurpose(model?.purpose ?? '');
      setViewpoint(model?.viewpoint ?? '');
    }
  }
  useModalSync(open, ref);

  const handleApplyMeta = () => {
    if (readOnly) return;
    const trimmedTitle = title.trim();
    if (trimmedTitle && trimmedTitle !== document.meta.title) {
      onRenameProject(trimmedTitle);
    }
    if (author !== model?.author || purpose !== model?.purpose || viewpoint !== model?.viewpoint) {
      onDispatch({
        kind: 'updateModelMeta',
        author,
        purpose,
        viewpoint,
      });
    }
    onClose();
  };

  return (
    <dialog
      ref={ref}
      data-testid="bpwin-model-props-dialog"
      aria-labelledby="bpwin-mp-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="workbench-dialog w-[min(36rem,calc(100%-2rem))]"
    >
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
        <h2 id="bpwin-mp-title" className="text-sm font-semibold">
          {WORKBENCH_COPY_RU.bpwin.dialogs.modelPropsTitle}
        </h2>
        <button type="button" onClick={onClose} className="workbench-button" aria-label={WORKBENCH_COPY_RU.toolbar.closePanel}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      <div role="tablist" className="bpwin-tab-strip">
        {(
          [
            ['general', 'Общие'],
            ['purpose', 'Цель и точка зрения'],
            ['display', 'Отображение'],
            ['kit', 'Рамка KIT'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            data-testid={`mp-tab-${key}`}
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className="bpwin-tab"
          >
            {label}
          </button>
        ))}
      </div>

      <div className="space-y-4 p-4 text-xs">
        {tab === 'general' && (
          <div className="space-y-3">
            <label className="block space-y-1">
              <span className="font-medium text-slate-700">{WORKBENCH_COPY_RU.inspector.projectTitleLabel}</span>
              <input
                type="text"
                disabled={readOnly}
                data-testid="mp-title-input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded border border-slate-300 px-2.5 py-1.5"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-medium text-slate-700">{WORKBENCH_COPY_RU.inspector.projectAuthorLabel}</span>
              <input
                type="text"
                disabled={readOnly}
                data-testid="mp-author-input"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                className="w-full rounded border border-slate-300 px-2.5 py-1.5"
              />
            </label>
          </div>
        )}

        {tab === 'purpose' && (
          <div className="space-y-3">
            <label className="block space-y-1">
              <span className="font-medium text-slate-700">{WORKBENCH_COPY_RU.inspector.purposeLabel}</span>
              <textarea
                rows={3}
                disabled={readOnly}
                data-testid="mp-purpose-input"
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                className="w-full rounded border border-slate-300 px-2.5 py-1.5"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-medium text-slate-700">{WORKBENCH_COPY_RU.inspector.viewpointLabel}</span>
              <textarea
                rows={2}
                disabled={readOnly}
                data-testid="mp-viewpoint-input"
                value={viewpoint}
                onChange={(e) => setViewpoint(e.target.value)}
                className="w-full rounded border border-slate-300 px-2.5 py-1.5"
              />
            </label>
          </div>
        )}

        {tab === 'display' && (
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ['showActivityNumbers', 'Номера работ и блоков'],
                ['showStoreNumbers', 'Номера хранилищ (D1..)'],
                ['showExternalNumbers', 'Номера внешних (E1..)'],
                ['showArrowNames', 'Подписи стрелок'],
                ['showIcomCodes', 'Коды ICOM на границах'],
                ['showTunnels', 'Скобки туннелей ()'],
                ['showShadows', 'Тени блоков и сущностей'],
                ['showLeafCorners', 'Диагонали листовых работ'],
              ] as const
            ).map(([field, label]) => (
              <label key={field} className="flex cursor-pointer items-center gap-2 rounded border border-slate-200 px-2.5 py-1.5 hover:bg-slate-50">
                <input
                  type="checkbox"
                  data-testid={`mp-display-${field}`}
                  checked={displayOptions[field]}
                  onChange={(e) =>
                    onChangeDisplayOptions({ ...displayOptions, [field]: e.target.checked })
                  }
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        )}

        {tab === 'kit' && activeDiagram && activePage && (
          <div className="space-y-3">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                disabled={readOnly}
                checked={activePage.showFrame}
                onChange={(e) =>
                  onDispatch({
                    kind: 'updateDiagram',
                    diagram: activeDiagram.id,
                    showFrame: e.target.checked,
                  })
                }
              />
              <span>Показывать рамку KIT на активной диаграмме</span>
            </label>
            <label className="block space-y-1">
              <span className="font-medium text-slate-700">Шаблон шапки KIT</span>
              <select
                disabled={readOnly}
                value={activePage.frame.template}
                onChange={(e) =>
                  onDispatch({
                    kind: 'updateDiagram',
                    diagram: activeDiagram.id,
                    frame: { template: e.target.value as KitFields['template'] },
                  })
                }
                className="w-full rounded border border-slate-300 px-2 py-1"
              >
                <option value="ru">Русский ГОСТ Р 50.1.028</option>
                <option value="kit-en">Классический BPwin KIT (EN)</option>
              </select>
            </label>
          </div>
        )}

        <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
          <button type="button" onClick={onClose} className="workbench-button border border-slate-300 bg-white px-3 text-xs">
            {WORKBENCH_COPY_RU.bpwin.dialogs.cancel}
          </button>
          <button
            type="button"
            data-testid="mp-save-button"
            onClick={handleApplyMeta}
            className="workbench-button workbench-button-primary px-4 text-xs"
          >
            {WORKBENCH_COPY_RU.bpwin.dialogs.ok}
          </button>
        </div>
      </div>
    </dialog>
  );
}

/* ============================================================================
 * 2. Diagram Properties Dialog (BPwin Dialogs 520, 524, 564)
 * ==========================================================================*/
export interface DiagramPropertiesDialogProps {
  readonly open: boolean;
  readonly activeDiagram: Diagram | undefined;
  readonly document: ProjectDocument;
  readonly readOnly: boolean;
  readonly onDispatch: (action: Action) => void;
  readonly onClose: () => void;
}

export function DiagramPropertiesDialog({
  open,
  activeDiagram,
  document,
  readOnly,
  onDispatch,
  onClose,
}: DiagramPropertiesDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const page = activeDiagram ? document.presentation.pages[activeDiagram.id] : undefined;
  const [tab, setTab] = useState<'general' | 'kit' | 'notes'>('general');
  const [diagTitle, setDiagTitle] = useState(activeDiagram?.title ?? '');
  const [frameAuthor, setFrameAuthor] = useState(page?.frame.author ?? '');
  const [usedAt, setUsedAt] = useState(page?.frame.usedAt ?? '');
  const [dateStr, setDateStr] = useState(page?.frame.date ?? '');
  const [numberStr, setNumberStr] = useState(page?.frame.number ?? '');
  const [prevKey, setPrevKey] = useState('');

  const curKey = `${open}:${activeDiagram?.id ?? ''}`;
  if (curKey !== prevKey) {
    setPrevKey(curKey);
    if (open && activeDiagram && page) {
      setTab('general');
      setDiagTitle(activeDiagram.title);
      setFrameAuthor(page.frame.author);
      setUsedAt(page.frame.usedAt);
      setDateStr(page.frame.date);
      setNumberStr(page.frame.number);
    }
  }
  useModalSync(open, ref);

  if (!activeDiagram || !page) return null;

  const handleSave = () => {
    if (!readOnly) {
      onDispatch({
        kind: 'updateDiagram',
        diagram: activeDiagram.id,
        title: diagTitle,
        frame: {
          author: frameAuthor,
          usedAt,
          date: dateStr,
          number: numberStr,
        },
      });
    }
    onClose();
  };

  return (
    <dialog
      ref={ref}
      data-testid="bpwin-diagram-props-dialog"
      aria-labelledby="bpwin-dp-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="workbench-dialog w-[min(32rem,calc(100%-2rem))]"
    >
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
        <h2 id="bpwin-dp-title" className="text-sm font-semibold">
          {WORKBENCH_COPY_RU.bpwin.dialogs.diagramPropsTitle}
        </h2>
        <button type="button" onClick={onClose} className="workbench-button" aria-label={WORKBENCH_COPY_RU.toolbar.closePanel}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      <div role="tablist" className="bpwin-tab-strip">
        {(
          [
            ['general', 'Общие'],
            ['kit', 'Рамка KIT'],
            ['notes', 'Статус и примечания'],
          ] as const
        ).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className="bpwin-tab">
            {l}
          </button>
        ))}
      </div>
      <div className="space-y-3 p-4 text-xs">
        {tab === 'general' && (
          <div className="space-y-2.5">
            <label className="block space-y-1">
              <span className="font-medium text-slate-700">{WORKBENCH_COPY_RU.inspector.diagramTitleLabel}</span>
              <input
                type="text"
                disabled={readOnly}
                value={diagTitle}
                onChange={(e) => setDiagTitle(e.target.value)}
                className="w-full rounded border border-slate-300 px-2.5 py-1.5"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-medium text-slate-700">{WORKBENCH_COPY_RU.inspector.frameAuthorLabel}</span>
              <input
                type="text"
                disabled={readOnly}
                value={frameAuthor}
                onChange={(e) => setFrameAuthor(e.target.value)}
                className="w-full rounded border border-slate-300 px-2.5 py-1.5"
              />
            </label>
          </div>
        )}
        {tab === 'kit' && (
          <div className="grid grid-cols-2 gap-2.5">
            <label className="block space-y-1">
              <span className="font-medium text-slate-700">{WORKBENCH_COPY_RU.inspector.usedAtLabel}</span>
              <input type="text" disabled={readOnly} value={usedAt} onChange={(e) => setUsedAt(e.target.value)} className="w-full rounded border border-slate-300 px-2 py-1" />
            </label>
            <label className="block space-y-1">
              <span className="font-medium text-slate-700">{WORKBENCH_COPY_RU.inspector.dateLabel}</span>
              <input type="text" disabled={readOnly} value={dateStr} onChange={(e) => setDateStr(e.target.value)} className="w-full rounded border border-slate-300 px-2 py-1" />
            </label>
            <label className="block space-y-1">
              <span className="font-medium text-slate-700">{WORKBENCH_COPY_RU.inspector.frameNumberLabel}</span>
              <input type="text" disabled={readOnly} value={numberStr} onChange={(e) => setNumberStr(e.target.value)} className="w-full rounded border border-slate-300 px-2 py-1" />
            </label>
            <label className="flex items-center gap-2 pt-4">
              <input
                type="checkbox"
                disabled={readOnly}
                checked={page.showFrame}
                onChange={(e) => onDispatch({ kind: 'updateDiagram', diagram: activeDiagram.id, showFrame: e.target.checked })}
              />
              <span>Показывать рамку KIT</span>
            </label>
          </div>
        )}
        {tab === 'notes' && (
          <div className="space-y-3">
            <label className="block space-y-1">
              <span className="font-medium text-slate-700">{WORKBENCH_COPY_RU.inspector.lifecycleLabel}</span>
              <select
                disabled={readOnly}
                value={page.frame.lifecycleStatus}
                onChange={(e) =>
                  onDispatch({
                    kind: 'updateDiagram',
                    diagram: activeDiagram.id,
                    frame: { lifecycleStatus: e.target.value as LifecycleStatus },
                  })
                }
                className="w-full rounded border border-slate-300 px-2 py-1"
              >
                {Object.entries(LIFECYCLE_LABELS_RU).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <div className="space-y-1">
              <div className="font-medium text-slate-700">{WORKBENCH_COPY_RU.inspector.frameNotesLabel}</div>
              <div className="flex flex-wrap gap-1.5">
                {Array.from({ length: 10 }, (_, idx) => String(idx + 1)).map((k) => {
                  const active = page.frame.notes.includes(k);
                  return (
                    <button
                      key={k}
                      type="button"
                      disabled={readOnly}
                      onClick={() => {
                        const next = active
                          ? page.frame.notes.filter((n) => n !== k)
                          : [...page.frame.notes, k].sort((a, b) => Number(a) - Number(b));
                        onDispatch({ kind: 'updateDiagram', diagram: activeDiagram.id, frame: { notes: next } });
                      }}
                      className={`h-7 min-w-7 rounded border px-2 font-mono text-xs font-semibold ${
                        active ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-white text-slate-700'
                      }`}
                    >
                      {k}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
          <button type="button" onClick={onClose} className="workbench-button border border-slate-300 bg-white px-3 text-xs">
            {WORKBENCH_COPY_RU.bpwin.dialogs.cancel}
          </button>
          <button type="button" onClick={handleSave} className="workbench-button workbench-button-primary px-4 text-xs">
            {WORKBENCH_COPY_RU.bpwin.dialogs.ok}
          </button>
        </div>
      </div>
    </dialog>
  );
}

/* ============================================================================
 * 3. Dictionary Editor Dialog (BPwin Dialogs 414 & 419)
 * ==========================================================================*/
export interface DictionaryEditorDialogProps {
  readonly open: boolean;
  readonly initialTab: DictionaryEditorTab;
  readonly model: ProcessModel | undefined;
  readonly ids: IdGeneratorPort;
  readonly readOnly: boolean;
  readonly onDispatch: (action: Action) => void;
  readonly onClose: () => void;
}

export function DictionaryEditorDialog({
  open,
  initialTab,
  model,
  ids,
  readOnly,
  onDispatch,
  onClose,
}: DictionaryEditorDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState<DictionaryEditorTab>(initialTab);
  const [query, setQuery] = useState('');
  const [newName, setNewName] = useState('');
  const [newDef, setNewDef] = useState('');
  const [prevOpen, setPrevOpen] = useState(false);

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setTab(initialTab);
      setQuery('');
      setNewName('');
      setNewDef('');
    }
  }
  useModalSync(open, ref);

  const usedConceptIds = new Set<ConceptId>();
  if (model) {
    for (const d of model.diagrams) {
      for (const n of d.nodes) {
        if (n.kind === 'external' || n.kind === 'store') usedConceptIds.add(n.concept);
      }
      for (const b of d.boundaries) usedConceptIds.add(b.concept);
      for (const r of d.relations) {
        if (r.kind === 'segment' || r.kind === 'dataFlow') usedConceptIds.add(r.concept);
      }
    }
    for (const c of model.dictionary) {
      if (c.kind === 'flow') {
        for (const p of c.parts) usedConceptIds.add(p);
      }
    }
  }

  const targetKindForTab = (t: DictionaryEditorTab): Concept['kind'] => {
    if (t === 'stores') return 'store';
    if (t === 'externals') return 'external';
    return 'flow';
  };

  const qNorm = query.trim().toLowerCase();
  const concepts = (model?.dictionary ?? []).filter((c) => {
    if (tab === 'flows' && c.kind !== 'flow') return false;
    if (tab === 'stores' && c.kind !== 'store') return false;
    if (tab === 'externals' && c.kind !== 'external') return false;
    if (qNorm && !c.name.toLowerCase().includes(qNorm) && !c.definition.toLowerCase().includes(qNorm)) {
      return false;
    }
    return true;
  });

  const handleAddConcept = () => {
    const trimmed = newName.trim();
    if (!trimmed || readOnly) return;
    onDispatch({
      kind: 'createConcept',
      concept: {
        id: conceptIdSchema.parse(ids.nextId('con')),
        kind: targetKindForTab(tab),
        name: trimmed,
        definition: newDef.trim(),
        parts: [],
      },
    });
    setNewName('');
    setNewDef('');
  };

  const handlePurgeUnused = () => {
    if (!model || readOnly) return;
    const unused = model.dictionary.filter((c) => !usedConceptIds.has(c.id));
    for (const c of unused) {
      onDispatch({ kind: 'deleteConcept', concept: c.id });
    }
  };

  const unusedCount = (model?.dictionary ?? []).filter((c) => !usedConceptIds.has(c.id)).length;

  return (
    <dialog
      ref={ref}
      data-testid="bpwin-dictionary-dialog"
      aria-labelledby="bpwin-dict-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="workbench-dialog w-[min(46rem,calc(100%-2rem))]"
    >
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
        <h2 id="bpwin-dict-title" className="text-sm font-semibold">
          {WORKBENCH_COPY_RU.bpwin.dialogs.dictionaryTitle}
        </h2>
        <button type="button" onClick={onClose} className="workbench-button" aria-label={WORKBENCH_COPY_RU.toolbar.closePanel}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      <div role="tablist" className="bpwin-tab-strip">
        {(
          [
            ['flows', 'Стрелки / Потоки'],
            ['stores', 'Хранилища'],
            ['externals', 'Внешние сущности'],
            ['activities', 'Работы (узлы)'],
            ['other', 'Перекрёстки и референты'],
          ] as const
        ).map(([k, l]) => (
          <button key={k} type="button" role="tab" data-testid={`dict-tab-${k}`} aria-selected={tab === k} onClick={() => setTab(k)} className="bpwin-tab">
            {l}
          </button>
        ))}
      </div>

      <div className="space-y-3 p-4 text-xs">
        {(tab === 'flows' || tab === 'stores' || tab === 'externals') ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <input
                type="search"
                data-testid="dict-dialog-search"
                placeholder="Фильтр по названию или описанию…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="min-w-52 flex-1 rounded border border-slate-300 px-2.5 py-1"
              />
              <button
                type="button"
                data-testid="dict-purge-unused-button"
                disabled={readOnly || unusedCount === 0}
                onClick={handlePurgeUnused}
                className="workbench-button border border-slate-300 bg-white px-2.5 text-xs"
              >
                <Sparkles size={13} aria-hidden="true" />
                {WORKBENCH_COPY_RU.bpwin.dialogs.purgeUnused} ({unusedCount})
              </button>
            </div>

            <div className="grid grid-cols-[1fr_1fr_auto] gap-2 rounded border border-slate-200 bg-slate-50 p-2">
              <input
                type="text"
                disabled={readOnly}
                data-testid="dict-new-name-input"
                placeholder="Новое понятие…"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="rounded border border-slate-300 bg-white px-2 py-1"
              />
              <input
                type="text"
                disabled={readOnly}
                data-testid="dict-new-def-input"
                placeholder="Определение…"
                value={newDef}
                onChange={(e) => setNewDef(e.target.value)}
                className="rounded border border-slate-300 bg-white px-2 py-1"
              />
              <button
                type="button"
                data-testid="dict-add-button"
                disabled={readOnly || !newName.trim()}
                onClick={handleAddConcept}
                className="workbench-button workbench-button-primary px-3 text-xs"
              >
                <Plus size={14} aria-hidden="true" />
                {WORKBENCH_COPY_RU.bpwin.dialogs.addAction}
              </button>
            </div>

            <ul className="max-h-64 space-y-1.5 overflow-auto overscroll-contain rounded border border-slate-200 p-2">
              {concepts.map((c) => {
                const inUse = usedConceptIds.has(c.id);
                return (
                  <li key={c.id} className="grid grid-cols-[1fr_1fr_auto] items-center gap-2 border-b border-slate-100 pb-1.5 last:border-b-0">
                    <input
                      type="text"
                      disabled={readOnly}
                      defaultValue={c.name}
                      onBlur={(e) => {
                        const v = e.target.value.trim();
                        if (v && v !== c.name) onDispatch({ kind: 'updateConcept', concept: c.id, name: v });
                      }}
                      className="rounded border border-slate-200 px-2 py-1 font-medium"
                    />
                    <input
                      type="text"
                      disabled={readOnly}
                      defaultValue={c.definition}
                      placeholder="Определение"
                      onBlur={(e) => {
                        if (e.target.value !== c.definition) onDispatch({ kind: 'updateConcept', concept: c.id, definition: e.target.value });
                      }}
                      className="rounded border border-slate-200 px-2 py-1 text-slate-600"
                    />
                    <button
                      type="button"
                      data-testid={`dict-delete-${c.id}`}
                      disabled={readOnly || inUse}
                      title={inUse ? 'Понятие используется на диаграммах' : 'Удалить понятие'}
                      onClick={() => onDispatch({ kind: 'deleteConcept', concept: c.id })}
                      className="workbench-button text-red-700"
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        ) : (
          <ul className="max-h-72 space-y-1 overflow-auto overscroll-contain rounded border border-slate-200 p-2">
            {(model?.diagrams ?? []).flatMap((d) =>
              d.nodes
                .filter((n) =>
                  tab === 'activities'
                    ? n.kind === 'activity' || n.kind === 'process' || n.kind === 'uow'
                    : n.kind === 'junction' || n.kind === 'referent',
                )
                .map((n) => (
                  <li key={n.id} className="flex items-center justify-between gap-2 rounded border border-slate-100 px-2 py-1">
                    <span className="font-medium text-slate-900">
                      {n.kind === 'junction' ? JUNCTION_OP_LABELS_RU[n.op] : 'name' in n ? n.name : n.id}
                    </span>
                    <span className="font-mono text-[10.5px] text-slate-500">{d.title}</span>
                  </li>
                )),
            )}
          </ul>
        )}
      </div>
    </dialog>
  );
}

/* ============================================================================
 * 4. Object Properties Dialog (BPwin Dialogs 501, 503, 525)
 * ==========================================================================*/
export interface ObjectPropertiesDialogProps {
  readonly open: boolean;
  readonly entityId: EntityId | null;
  readonly activeDiagram: Diagram | undefined;
  readonly model: ProcessModel | undefined;
  readonly readOnly: boolean;
  readonly onDispatch: (action: Action) => void;
  readonly onClose: () => void;
}

export function ObjectPropertiesDialog({
  open,
  entityId,
  activeDiagram,
  model,
  readOnly,
  onDispatch,
  onClose,
}: ObjectPropertiesDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const node = activeDiagram?.nodes.find((n) => n.id === entityId);
  const relation = activeDiagram?.relations.find((r) => r.id === entityId);
  const conceptId =
    node && (node.kind === 'external' || node.kind === 'store')
      ? node.concept
      : relation && (relation.kind === 'segment' || relation.kind === 'dataFlow')
        ? relation.concept
        : undefined;
  const concept = conceptId ? model?.dictionary.find((c) => c.id === conceptId) : undefined;

  const [nameVal, setNameVal] = useState('');
  const [defVal, setDefVal] = useState('');
  const [ctxVal, setCtxVal] = useState('');
  const [elabVal, setElabVal] = useState('');
  const [prevKey, setPrevKey] = useState('');

  const curKey = `${open}:${entityId ?? ''}`;
  if (curKey !== prevKey) {
    setPrevKey(curKey);
    if (open) {
      if (node) {
        setNameVal('name' in node ? node.name : concept?.name ?? '');
        setCtxVal(node.kind === 'uow' ? node.context : '');
        setElabVal(node.kind === 'uow' ? node.elaboration : '');
      } else if (relation) {
        setNameVal('label' in relation ? relation.label : concept?.name ?? '');
      }
      setDefVal(concept?.definition ?? '');
    }
  }
  useModalSync(open, ref);

  if (!activeDiagram || (!node && !relation)) return null;

  const handleSave = () => {
    if (!readOnly) {
      if (node) {
        if (node.kind === 'activity' || node.kind === 'process' || node.kind === 'referent') {
          onDispatch({ kind: 'updateNode', diagram: activeDiagram.id, node: node.id, patch: { name: nameVal } });
        } else if (node.kind === 'uow') {
          onDispatch({
            kind: 'updateNode',
            diagram: activeDiagram.id,
            node: node.id,
            patch: { name: nameVal, context: ctxVal, elaboration: elabVal },
          });
        } else if (concept) {
          onDispatch({ kind: 'updateConcept', concept: concept.id, name: nameVal, definition: defVal });
        }
      } else if (relation) {
        if (concept) {
          onDispatch({ kind: 'updateConcept', concept: concept.id, name: nameVal, definition: defVal });
        } else {
          onDispatch({ kind: 'updateRelation', diagram: activeDiagram.id, relation: relation.id, label: nameVal });
        }
      }
    }
    onClose();
  };

  return (
    <dialog
      ref={ref}
      data-testid="bpwin-object-props-dialog"
      aria-labelledby="bpwin-obj-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="workbench-dialog w-[min(28rem,calc(100%-2rem))]"
    >
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
        <h2 id="bpwin-obj-title" className="text-sm font-semibold">
          {WORKBENCH_COPY_RU.bpwin.dialogs.objectPropsTitle}
        </h2>
        <button type="button" onClick={onClose} className="workbench-button" aria-label={WORKBENCH_COPY_RU.toolbar.closePanel}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      <div className="space-y-3 p-4 text-xs">
        <label className="block space-y-1">
          <span className="font-medium text-slate-700">Имя</span>
          <input
            type="text"
            disabled={readOnly}
            value={nameVal}
            onChange={(e) => setNameVal(e.target.value)}
            className="w-full rounded border border-slate-300 px-2.5 py-1.5"
          />
        </label>
        {concept && (
          <label className="block space-y-1">
            <span className="font-medium text-slate-700">Определение (Definition)</span>
            <textarea
              rows={3}
              disabled={readOnly}
              value={defVal}
              onChange={(e) => setDefVal(e.target.value)}
              className="w-full rounded border border-slate-300 px-2.5 py-1.5"
            />
          </label>
        )}
        {node?.kind === 'uow' && (
          <>
            <label className="block space-y-1">
              <span className="font-medium text-slate-700">Контекст UOW</span>
              <input type="text" disabled={readOnly} value={ctxVal} onChange={(e) => setCtxVal(e.target.value)} className="w-full rounded border border-slate-300 px-2.5 py-1.5" />
            </label>
            <label className="block space-y-1">
              <span className="font-medium text-slate-700">Детализация UOW</span>
              <textarea rows={2} disabled={readOnly} value={elabVal} onChange={(e) => setElabVal(e.target.value)} className="w-full rounded border border-slate-300 px-2.5 py-1.5" />
            </label>
          </>
        )}
        <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
          <button type="button" onClick={onClose} className="workbench-button border border-slate-300 bg-white px-3 text-xs">
            {WORKBENCH_COPY_RU.bpwin.dialogs.cancel}
          </button>
          <button type="button" onClick={handleSave} className="workbench-button workbench-button-primary px-4 text-xs">
            {WORKBENCH_COPY_RU.bpwin.dialogs.ok}
          </button>
        </div>
      </div>
    </dialog>
  );
}
