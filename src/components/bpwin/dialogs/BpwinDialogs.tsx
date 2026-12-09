'use client';

import { useState } from 'react';
import { createEmptyBpwinProject, type RootNotation } from '../../../core/engine/factory';
import { KIT_DIAGRAM_RECT } from '../../../core/layout/kit-frame';
import { defaultNodeSize } from '../../../core/layout/placement';
import {
  asEntityId,
  boundaryIdSchema,
  conceptIdSchema,
  decompositionIdSchema,
  diagramIdSchema,
  endIdSchema,
  networkIdSchema,
  nodeIdSchema,
  relationIdSchema,
  vertexIdSchema,
  type BoundaryId,
  type ConceptId,
  type DiagramId,
  type EndId,
  type NetworkId,
  type NodeId,
  type RelationId,
  type VertexId,
} from '../../../core/schema/common/ids';
import type { Side } from '../../../core/schema/common/primitives';
import { deriveDisplayCodes } from '../../../core/schema/process/display-codes';
import type { DecompositionPolicy } from '../../../core/schema/process/decomposition';
import type { JunctionOp, Node } from '../../../core/schema/process/diagram';
import type { ProjectDocument } from '../../../core/schema/project';
import { CATALOG } from '../../../i18n/catalog';
import { useWorkbenchRuntime, useWorkbenchSelector } from '../WorkbenchContext';
import { DialogFrame } from './DialogFrame';
import { RootNotationOptions } from './RootNotationOptions';

export function NewModelDialog({ onClose }: { onClose: () => void }) {
  const { store, ids, clock } = useWorkbenchRuntime();
  const locale = useWorkbenchSelector((s) => s.locale);
  const [title, setTitle] = useState(locale === 'ru' ? 'Новая модель процесса' : 'New Process Model');
  const [author, setAuthor] = useState(locale === 'ru' ? 'Аналитик' : 'Analyst');
  const [purpose, setPurpose] = useState('');
  const [viewpoint, setViewpoint] = useState('');
  const [notation, setNotation] = useState<RootNotation>('IDEF0');
  const [rootName, setRootName] = useState('');
  const [configure, setConfigure] = useState(false);
  const [template, setTemplate] = useState<'kit-ru' | 'kit-en'>(locale === 'ru' ? 'kit-ru' : 'kit-en');

  const handleCreate = () => {
    const doc = createEmptyBpwinProject({
      notation,
      title: title.trim() || 'Model',
      author: author.trim(),
      purpose: purpose.trim(),
      viewpoint: viewpoint.trim(),
      rootActivityName: rootName.trim(),
      frameTemplate: template,
      nowIso: clock.nowIso(),
      ids,
    });
    store.getState().replaceProject(doc, null);
    onClose();
  };

  if (!configure) return (
    <DialogFrame
      key="new-model"
      title="BPwin"
      widthClass="w-[300px]"
      onClose={onClose}
      testId="dialog-new-model"
    >
      <div className="space-y-2">
        <div>
          <label htmlFor="new-title" className="block mb-0.5 font-semibold">{locale === 'ru' ? 'Название модели' : 'Model Name'}</label>
          <input id="new-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full bpwin-sunken px-2 py-1 bg-white"
          />
        </div>
        <RootNotationOptions locale={locale} value={notation} onChange={setNotation} />
      </div>
      <div className="flex justify-end gap-2">
        <button data-default type="button" onClick={() => setConfigure(true)} className="bpwin-btn px-4 py-1">
          {CATALOG[locale].common.ok}
        </button>
        <button type="button" onClick={onClose} className="bpwin-btn px-4 py-1">
          {CATALOG[locale].common.cancel}
        </button>
      </div>
    </DialogFrame>
  );

  return (
    <DialogFrame
      key="new-model-properties"
      title={locale === 'ru' ? 'Свойства новых моделей' : 'Properties for New Models'}
      widthClass="w-[504px]"
      onClose={() => setConfigure(false)}
      testId="dialog-new-model-properties"
    >
      <div className="space-y-2">
        <label className="block">
          {locale === 'ru' ? 'Автор' : 'Author'}
          <input data-initial-focus value={author} onChange={(e) => setAuthor(e.target.value)}
            className="mt-0.5 w-full bpwin-sunken px-2 py-1 bg-white" />
        </label>
        <div>
          <label htmlFor="new-rootName" className="block mb-0.5 font-semibold">{
            notation === 'IDEF0'
              ? (locale === 'ru' ? 'Контекстная работа A0' : 'Context Activity A0')
              : (locale === 'ru' ? 'Начальная работа' : 'Initial activity')
          }</label>
          <input id="new-rootName"
            value={rootName}
            onChange={(e) => setRootName(e.target.value)}
            className="w-full bpwin-sunken px-2 py-1 bg-white"
          />
        </div>
        <div>
            <label htmlFor="new-template" className="block mb-0.5">{locale === 'ru' ? 'Шаблон рамки' : 'Frame Template'}</label>
            <select id="new-template"
              value={template}
              onChange={(e) => setTemplate(e.target.value as 'kit-ru' | 'kit-en')}
              className="w-full bpwin-sunken px-2 py-1 bg-white"
            >
              <option value="kit-ru">Р 50.1.028 (RU)</option>
              <option value="kit-en">FIPS 183 KIT (EN)</option>
            </select>
        </div>
        <div>
          <label htmlFor="new-purpose" className="block mb-0.5">{locale === 'ru' ? 'Цель (Purpose)' : 'Purpose'}</label>
          <input id="new-purpose"
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
            className="w-full bpwin-sunken px-2 py-1 bg-white"
          />
        </div>
        <div>
          <label htmlFor="new-viewpoint" className="block mb-0.5">{locale === 'ru' ? 'Точка зрения (Viewpoint)' : 'Viewpoint'}</label>
          <input id="new-viewpoint"
            value={viewpoint}
            onChange={(e) => setViewpoint(e.target.value)}
            className="w-full bpwin-sunken px-2 py-1 bg-white"
          />
        </div>
      </div>
      <div className="flex justify-end gap-2 pt-2 border-t border-[#808080]">
        <button data-default type="button" onClick={handleCreate} className="bpwin-btn px-4 py-1 font-semibold">
          {CATALOG[locale].common.ok}
        </button>
        <button type="button" onClick={() => setConfigure(false)} className="bpwin-btn px-4 py-1">
          {CATALOG[locale].common.cancel}
        </button>
      </div>
    </DialogFrame>
  );
}

export function DecomposeDialog({
  nodeId,
  onClose,
}: {
  nodeId: NodeId;
  onClose: () => void;
}) {
  const { store, ids } = useWorkbenchRuntime();
  const locale = useWorkbenchSelector((s) => s.locale);
  const doc = useWorkbenchSelector((s) => s.doc);
  const model = doc.models[0];

  const parentDiag = model.diagrams.find((d) => d.nodes.some((n) => n.id === nodeId));
  const parentNode = parentDiag?.nodes.find((n) => n.id === nodeId);
  const existingDec = model.decompositions.find((d) => d.parentNode === nodeId);

  const allowedPolicies: { policy: DecompositionPolicy; label: string; isOstn?: boolean }[] = (() => {
    if (!parentNode) return [];
    if (parentNode.kind === 'activity') {
      return [
        { policy: 'icom', label: 'IDEF0' },
        { policy: 'toDfd', label: 'DFD (Gane & Sarson)' },
        { policy: 'toIdef3', label: 'IDEF3 (PFDD)' },
      ];
    }
    if (parentNode.kind === 'process') {
      return [{ policy: 'balance', label: 'DFD (Gane & Sarson)' }];
    }
    if (parentNode.kind === 'uow') {
      return [{ policy: 'scenario', label: 'IDEF3 (PFDD)' }];
    }
    return [];
  })();

  const [policy, setPolicy] = useState<DecompositionPolicy>(
    existingDec?.policy ?? allowedPolicies[0]?.policy ?? 'icom',
  );
  const [boxCount, setBoxCount] = useState<number>(policy === 'icom' ? 3 : 2);
  const [title, setTitle] = useState<string>(
    parentNode && 'name' in parentNode ? parentNode.name : 'Decomposition',
  );

  const handleConfirm = () => {
    if (!parentNode) return;
    if (existingDec) {
      const childId = diagramIdSchema.parse(ids.nextId('diag'));
      const decId = decompositionIdSchema.parse(ids.nextId('dec'));
      store.getState().dispatchCommand({
        kind: 'replaceDecomposition',
        parentNode: nodeId,
        newDecompositionId: decId,
        newChildId: childId,
        title: title.trim() || 'Child',
        policy,
      });
      store.getState().openDiagramWindow(childId);
      onClose();
      return;
    }

    const childId = diagramIdSchema.parse(ids.nextId('diag'));
    const decId = decompositionIdSchema.parse(ids.nextId('dec'));
    const initialNodes: { node: Node; bounds: { x: number; y: number; width: number; height: number } }[] = [];

    const count = Math.max(0, Math.min(8, boxCount));
    const kind: Node['kind'] =
      policy === 'icom'
        ? 'activity'
        : policy === 'toDfd' || policy === 'balance'
          ? 'process'
          : 'uow';
    const sz = defaultNodeSize(kind);

    for (let i = 0; i < count; i += 1) {
      const nId = nodeIdSchema.parse(ids.nextId('node'));
      const frac = count <= 1 ? 0.5 : i / (count - 1);
      const x =
        policy === 'icom'
          ? Math.round(KIT_DIAGRAM_RECT.x + 120 + (KIT_DIAGRAM_RECT.width - 240 - sz.width) * frac)
          : Math.round(KIT_DIAGRAM_RECT.x + 100 + i * (sz.width + 64));
      const y =
        policy === 'icom'
          ? Math.round(KIT_DIAGRAM_RECT.y + 70 + (KIT_DIAGRAM_RECT.height - 140 - sz.height) * frac)
          : Math.round(KIT_DIAGRAM_RECT.y + 220);

      const node: Node =
        kind === 'activity'
          ? { id: nId, kind: 'activity', name: `${locale === 'ru' ? 'Работа' : 'Activity'} ${i + 1}` }
          : kind === 'process'
            ? { id: nId, kind: 'process', name: `${locale === 'ru' ? 'Процесс' : 'Process'} ${i + 1}` }
            : { id: nId, kind: 'uow', name: `UOW ${i + 1}`, context: '', elaboration: '' };

      initialNodes.push({
        node,
        bounds: { x, y, width: sz.width, height: sz.height },
      });
    }

    store.getState().dispatchCommand({
      kind: 'decompose',
      parentNode: nodeId,
      decomposition: decId,
      child: childId,
      title: title.trim() || 'Child',
      policy,
      initialNodes,
    });
    store.getState().openDiagramWindow(childId);
    onClose();
  };

  return (
    <DialogFrame
      title={locale === 'ru' ? 'Мастер декомпозиции (Activity Box Count)' : 'Activity Decomposition Setup'}
      onClose={onClose}
      testId="dialog-decompose"
    >
      {allowedPolicies.length === 0 ? (
        <div className="text-red-700">
          {locale === 'ru'
            ? 'Выбранный тип узла нельзя декомпозировать.'
            : 'Selected node kind cannot be decomposed.'}
        </div>
      ) : (
        <div className="space-y-3">
          {existingDec && (
            <div className="p-2 bg-amber-50 border border-amber-400 text-amber-900">
              {locale === 'ru'
                ? 'У блока уже есть дочерняя диаграмма. Подтверждение заменит её новой.'
                : 'This node already has a decomposition. Confirming will replace the existing child subtree.'}
            </div>
          )}
          <div>
            <label className="block mb-1 font-semibold">
              {locale === 'ru' ? 'Название дочерней диаграммы' : 'Child Diagram Title'}
            </label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full bpwin-sunken px-2 py-1 bg-white"
            />
          </div>
          <div>
            <label className="block mb-1 font-semibold">
              {locale === 'ru' ? 'Нотация дочерней диаграммы' : 'Target Notation'}
            </label>
            <div className="space-y-1">
              {allowedPolicies.map((opt) => (
                <label key={opt.policy} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="decomp-policy"
                    checked={policy === opt.policy}
                    onChange={() => setPolicy(opt.policy)}
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>
          {!existingDec && (
            <div>
              <label className="block mb-1 font-semibold">
                {locale === 'ru' ? `Количество блоков (0–8): ${boxCount}` : `Number of Boxes (0–8): ${boxCount}`}
              </label>
              <input
                type="range"
                min={0}
                max={8}
                value={boxCount}
                onChange={(e) => setBoxCount(Number(e.target.value))}
                className="w-full"
              />
            </div>
          )}
        </div>
      )}
      <div className="flex justify-end gap-2 pt-2 border-t border-[#808080]">
        {allowedPolicies.length > 0 && (
          <button data-default
            type="button"
            data-testid="decompose-confirm"
            onClick={handleConfirm}
            className="bpwin-btn px-4 py-1 font-semibold"
          >
            {CATALOG[locale].common.ok}
          </button>
        )}
        <button type="button" onClick={onClose} className="bpwin-btn px-4 py-1">
          {CATALOG[locale].common.cancel}
        </button>
      </div>
    </DialogFrame>
  );
}

export function DictionaryDialog({
  initialTab = 'flow',
  onClose,
}: {
  initialTab?: 'flow' | 'external' | 'store';
  onClose: () => void;
}) {
  const { store, ids } = useWorkbenchRuntime();
  const locale = useWorkbenchSelector((s) => s.locale);
  const doc = useWorkbenchSelector((s) => s.doc);
  const [tab, setTab] = useState<'flow' | 'external' | 'store'>(initialTab);
  const [newName, setNewName] = useState('');
  const [selectedId, setSelectedId] = useState<ConceptId | null>(null);

  const model = doc.models[0];
  const entries = model.dictionary.filter((c) => c.kind === tab);
  const selected = entries.find((e) => e.id === selectedId) ?? entries[0] ?? null;

  const handleAdd = () => {
    if (!newName.trim()) return;
    const id = conceptIdSchema.parse(ids.nextId('con'));
    store.getState().dispatchCommand({
      kind: 'createConcept',
      concept:
        tab === 'flow'
          ? { id, kind: 'flow', name: newName.trim(), definition: '', parts: [] }
          : { id, kind: tab, name: newName.trim(), definition: '' },
    });
    setNewName('');
    setSelectedId(id);
  };

  return (
    <DialogFrame
      title={locale === 'ru' ? 'Словари модели BPwin' : 'Model Dictionaries'}
      onClose={onClose}
      widthClass="w-[620px]"
      testId="dialog-dictionary"
    >
      <div className="flex gap-1 border-b border-[#808080]">
        {(['flow', 'external', 'store'] as const).map((k) => (
          <button
            key={k}
            type="button"
            data-active={tab === k}
            onClick={() => setTab(k)}
            className="bpwin-tab"
          >
            {k === 'flow'
              ? locale === 'ru'
                ? 'Стрелки и потоки'
                : 'Arrows / Flows'
              : k === 'external'
                ? locale === 'ru'
                  ? 'Внешние ссылки'
                  : 'External References'
                : locale === 'ru'
                  ? 'Хранилища данных'
                  : 'Data Stores'}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3 min-h-[240px]">
        <div className="flex flex-col gap-2">
          <div className="flex gap-1">
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={locale === 'ru' ? 'Новое понятие…' : 'New entry…'}
              className="flex-1 bpwin-sunken px-2 py-1 bg-white"
            />
            <button type="button" onClick={handleAdd} className="bpwin-btn px-2 py-1">
              {CATALOG[locale].common.add}
            </button>
          </div>
          <div className="bpwin-sunken bg-white flex-1 overflow-y-auto divide-y divide-slate-200 max-h-[200px]">
            {entries.map((entry) => (
              <div
                key={entry.id}
                onClick={() => setSelectedId(entry.id)}
                className={`px-2 py-1 cursor-pointer truncate ${
                  selected?.id === entry.id ? 'bg-[#0A246A] text-white' : 'hover:bg-slate-100'
                }`}
              >
                {entry.name}
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          {selected ? (
            <>
              <div>
                <label className="block mb-0.5 font-semibold">{CATALOG[locale].common.name}</label>
                <input
                  value={selected.name}
                  onChange={(e) =>
                    store.getState().dispatchCommand({
                      kind: 'updateConcept',
                      concept: selected.id,
                      patch: { name: e.target.value },
                    })
                  }
                  className="w-full bpwin-sunken px-2 py-1 bg-white"
                />
              </div>
              <div>
                <label className="block mb-0.5 font-semibold">{CATALOG[locale].common.definition}</label>
                <textarea
                  rows={4}
                  value={selected.definition}
                  onChange={(e) =>
                    store.getState().dispatchCommand({
                      kind: 'updateConcept',
                      concept: selected.id,
                      patch: { definition: e.target.value },
                    })
                  }
                  className="w-full bpwin-sunken px-2 py-1 bg-white"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  const res = store.getState().dispatchCommand({
                    kind: 'deleteConcept',
                    concept: selected.id,
                  });
                  if (!res.ok && typeof res.error === 'object' && res.error.code === 'inUse') {
                    store
                      .getState()
                      .setLastError(
                        locale === 'ru'
                          ? `Нельзя удалить «${selected.name}»: используется на диаграммах.`
                          : `Cannot delete "${selected.name}": still in use.`,
                      );
                  }
                }}
                className="bpwin-btn px-3 py-1 text-red-800"
              >
                {CATALOG[locale].common.delete}
              </button>
            </>
          ) : (
            <div className="text-slate-500">{locale === 'ru' ? 'Список пуст.' : 'No entries.'}</div>
          )}
        </div>
      </div>

      <div className="flex justify-end pt-2 border-t border-[#808080]">
        <button type="button" onClick={onClose} className="bpwin-btn px-4 py-1">
          {CATALOG[locale].common.close}
        </button>
      </div>
    </DialogFrame>
  );
}

export function CreateFeoDialog({
  sourceDiagramId,
  onClose,
}: {
  sourceDiagramId: DiagramId;
  onClose: () => void;
}) {
  const { store, ids } = useWorkbenchRuntime();
  const locale = useWorkbenchSelector((s) => s.locale);
  const doc = useWorkbenchSelector((s) => s.doc);
  const src = doc.models[0].diagrams.find((d) => d.id === sourceDiagramId);
  const [title, setTitle] = useState(`${src?.title ?? 'FEO'} (FEO)`);

  const handleCreate = () => {
    if (!src) return;
    const newId = diagramIdSchema.parse(ids.nextId('diag'));
    const nodeIdMap: Record<NodeId, NodeId> = {};
    for (const n of src.nodes) nodeIdMap[n.id] = nodeIdSchema.parse(ids.nextId('node'));
    const relationIdMap: Record<RelationId, RelationId> = {};
    const endIdMap: Record<EndId, EndId> = {};
    for (const r of src.relations) {
      relationIdMap[r.id] = relationIdSchema.parse(ids.nextId('rel'));
      endIdMap[r.from.id] = endIdSchema.parse(ids.nextId('end'));
      endIdMap[r.to.id] = endIdSchema.parse(ids.nextId('end'));
    }
    const boundaryIdMap: Record<BoundaryId, BoundaryId> = {};
    for (const b of src.boundaries) boundaryIdMap[b.id] = boundaryIdSchema.parse(ids.nextId('bnd'));
    const networkIdMap: Record<NetworkId, NetworkId> = {};
    const vertexIdMap: Record<VertexId, VertexId> = {};
    for (const net of src.networks) {
      networkIdMap[net.id] = networkIdSchema.parse(ids.nextId('net'));
      for (const v of net.vertices) vertexIdMap[v.id] = vertexIdSchema.parse(ids.nextId('vtx'));
    }

    store.getState().dispatchCommand({
      kind: 'createFeoDiagram',
      sourceDiagram: sourceDiagramId,
      newDiagramId: newId,
      title: title.trim() || 'FEO',
      nodeIdMap,
      relationIdMap,
      endIdMap,
      boundaryIdMap,
      networkIdMap,
      vertexIdMap,
    });
    store.getState().openDiagramWindow(newId);
    onClose();
  };

  return (
    <DialogFrame
      title={locale === 'ru' ? 'Создать FEO-диаграмму (For Exposition Only)' : 'Create FEO Diagram'}
      onClose={onClose}
      testId="dialog-create-feo"
    >
      <div>
        <label className="block mb-1 font-semibold">{CATALOG[locale].common.name}</label>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="w-full bpwin-sunken px-2 py-1 bg-white"
        />
      </div>
      <div className="flex justify-end gap-2 pt-2 border-t border-[#808080]">
        <button data-default type="button" onClick={handleCreate} className="bpwin-btn px-4 py-1 font-semibold">
          {CATALOG[locale].common.ok}
        </button>
        <button type="button" onClick={onClose} className="bpwin-btn px-4 py-1">
          {CATALOG[locale].common.cancel}
        </button>
      </div>
    </DialogFrame>
  );
}

export function CreateNodeTreeDialog({ onClose }: { onClose: () => void }) {
  const { store, ids } = useWorkbenchRuntime();
  const locale = useWorkbenchSelector((s) => s.locale);
  const doc = useWorkbenchSelector((s) => s.doc);
  const model = doc.models[0];
  const codes = deriveDisplayCodes(model);

  const rootAct = model.diagrams.find((d) => d.id === model.root)?.nodes[0];
  const [title, setTitle] = useState(locale === 'ru' ? 'Дерево узлов' : 'Node Tree');
  const [rootNodeId, setRootNodeId] = useState<NodeId>(rootAct?.id ?? ('' as NodeId));
  const [maxDepth, setMaxDepth] = useState(4);
  const [style, setStyle] = useState<'tree' | 'bullet'>('tree');

  const candidateNodes = model.diagrams.flatMap((d) =>
    d.nodes.filter((n) => n.kind === 'activity' || n.kind === 'process' || n.kind === 'uow'),
  );

  const handleCreate = () => {
    if (!rootNodeId) return;
    const newId = diagramIdSchema.parse(ids.nextId('diag'));
    store.getState().dispatchCommand({
      kind: 'createNodeTreeDiagram',
      newDiagramId: newId,
      title: title.trim() || 'Node Tree',
      config: { rootNodeId, maxDepth, style },
    });
    store.getState().openDiagramWindow(newId);
    onClose();
  };

  return (
    <DialogFrame
      title={locale === 'ru' ? 'Мастер дерева узлов (Node Tree Wizard)' : 'Node Tree Wizard'}
      onClose={onClose}
      testId="dialog-node-tree"
    >
      <div className="space-y-2">
        <div>
          <label className="block mb-0.5 font-semibold">{CATALOG[locale].common.name}</label>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full bpwin-sunken px-2 py-1 bg-white"
          />
        </div>
        <div>
          <label className="block mb-0.5 font-semibold">
            {locale === 'ru' ? 'Корневой узел' : 'Root Node'}
          </label>
          <select
            value={rootNodeId}
            onChange={(e) => setRootNodeId(e.target.value as NodeId)}
            className="w-full bpwin-sunken px-2 py-1 bg-white"
          >
            {candidateNodes.map((n) => (
              <option key={n.id} value={n.id}>
                {codes.nodeCodes[n.id]} — {n.name}
              </option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block mb-0.5">{locale === 'ru' ? 'Глубина уровней' : 'Levels (Depth)'}</label>
            <input
              type="number"
              min={1}
              max={6}
              value={maxDepth}
              onChange={(e) => setMaxDepth(Number(e.target.value))}
              className="w-full bpwin-sunken px-2 py-1 bg-white"
            />
          </div>
          <div>
            <label className="block mb-0.5">{locale === 'ru' ? 'Компоновка' : 'Layout Style'}</label>
            <select
              value={style}
              onChange={(e) => setStyle(e.target.value as 'tree' | 'bullet')}
              className="w-full bpwin-sunken px-2 py-1 bg-white"
            >
              <option value="tree">{locale === 'ru' ? 'Иерархическое дерево' : 'Top-Down Tree'}</option>
              <option value="bullet">{locale === 'ru' ? 'Списочная структура' : 'Bullet List'}</option>
            </select>
          </div>
        </div>
      </div>
      <div className="flex justify-end gap-2 pt-2 border-t border-[#808080]">
        <button data-default type="button" onClick={handleCreate} className="bpwin-btn px-4 py-1 font-semibold">
          {CATALOG[locale].common.ok}
        </button>
        <button type="button" onClick={onClose} className="bpwin-btn px-4 py-1">
          {CATALOG[locale].common.cancel}
        </button>
      </div>
    </DialogFrame>
  );
}

export function BorderResolveDialog({
  diagramId,
  onClose,
}: {
  diagramId: DiagramId;
  onClose: () => void;
}) {
  const { store, ids } = useWorkbenchRuntime();
  const locale = useWorkbenchSelector((s) => s.locale);
  const doc = useWorkbenchSelector((s) => s.doc);
  const model = doc.models[0];
  const dec = model.decompositions.find((d) => d.child === diagramId);
  const childDiag = model.diagrams.find((d) => d.id === diagramId);

  return (
    <DialogFrame
      title={locale === 'ru' ? 'Разрешение граничных связей (Border Arrow Resolution)' : 'Resolve Border Arrows'}
      onClose={onClose}
      widthClass="w-[560px]"
    >
      {!dec || dec.bindings.length === 0 ? (
        <div className="text-slate-600">
          {locale === 'ru'
            ? 'Нет родительских связей для этой диаграммы.'
            : 'No parent decomposition bindings for this diagram.'}
        </div>
      ) : (
        <div className="space-y-2 max-h-[280px] overflow-y-auto">
          {dec.bindings.map((b) => (
            <div key={b.id} className="bpwin-sunken bg-white p-2 flex items-center justify-between gap-2">
              <div>
                <div className="font-semibold bpwin-mono">
                  {b.role}
                  {b.order + 1} · [{b.state}]
                </div>
              </div>
              {b.state === 'pending' && childDiag && (
                <div className="flex gap-1">
                  <button
                    type="button"
                    className="bpwin-btn px-2 py-0.5"
                    onClick={() => {
                      const bndId = boundaryIdSchema.parse(ids.nextId('bnd'));
                      const cId = conceptIdSchema.parse(ids.nextId('con'));
                      store.getState().dispatchCommand({
                        kind: 'createBoundary',
                        diagram: diagramId,
                        boundary: {
                          id: bndId,
                          side: b.role === 'C' ? 'top' : b.role === 'O' || b.role === 'out' ? 'right' : b.role === 'M' ? 'bottom' : 'left',
                          order: b.order,
                          concept: cId,
                          origin: 'authored',
                        },
                        anchor: { x: KIT_DIAGRAM_RECT.x, y: KIT_DIAGRAM_RECT.y + 120 },
                        newConcepts: [{ id: cId, kind: 'flow', name: `${b.role}${b.order + 1}`, definition: '', parts: [] }],
                      });
                      store.getState().dispatchCommand({
                        kind: 'reconcileBinding',
                        decomposition: dec.id,
                        binding: b.id,
                        decision: { state: 'bound', targets: [{ boundary: bndId }] },
                      });
                    }}
                  >
                    {locale === 'ru' ? 'Привязать границу' : 'Bind Boundary'}
                  </button>
                  <button
                    type="button"
                    className="bpwin-btn px-2 py-0.5"
                    onClick={() =>
                      store.getState().dispatchCommand({
                        kind: 'reconcileBinding',
                        decomposition: dec.id,
                        binding: b.id,
                        decision: { state: 'excluded', reason: 'Manual exclusion' },
                      })
                    }
                  >
                    {locale === 'ru' ? 'Исключить' : 'Exclude'}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      <div className="flex justify-end pt-2 border-t border-[#808080]">
        <button type="button" onClick={onClose} className="bpwin-btn px-4 py-1">
          {CATALOG[locale].common.close}
        </button>
      </div>
    </DialogFrame>
  );
}

export function GoToActivityDialog({ onClose }: { onClose: () => void }) {
  const { store } = useWorkbenchRuntime();
  const locale = useWorkbenchSelector((s) => s.locale);
  const doc = useWorkbenchSelector((s) => s.doc);
  const [query, setQuery] = useState('');
  const model = doc.models[0];
  const codes = deriveDisplayCodes(model);

  const items = model.diagrams.flatMap((d) =>
    d.nodes
      .filter((n): n is Extract<Node, { name: string }> => 'name' in n)
      .map((n) => ({
        diagramId: d.id,
        nodeId: n.id,
        code: codes.nodeCodes[n.id] ?? '',
        name: n.name,
        diagTitle: `${codes.diagramCodes[d.id] ?? ''} ${d.title}`,
      })),
  );

  const filtered = items.filter(
    (it) =>
      it.name.toLowerCase().includes(query.toLowerCase()) ||
      it.code.toLowerCase().includes(query.toLowerCase()),
  );

  return (
    <DialogFrame
      title={locale === 'ru' ? 'Перейти к активности (Go To Activity)' : 'Go To Activity'}
      onClose={onClose}
      testId="dialog-goto"
    >
      <input
        autoFocus
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={locale === 'ru' ? 'Поиск по номеру или имени…' : 'Search by number or name…'}
        className="w-full bpwin-sunken px-2 py-1 bg-white"
      />
      <div className="bpwin-sunken bg-white max-h-[220px] overflow-y-auto divide-y divide-slate-200">
        {filtered.map((it) => (
          <button
            key={it.nodeId}
            type="button"
            onClick={() => {
              store.getState().navigateToSubject(it.diagramId, it.nodeId as never);
              onClose();
            }}
            className="w-full text-left px-2 py-1 hover:bg-[#0A246A] hover:text-white flex items-center gap-2"
          >
            <span className="bpwin-mono text-[11px] font-semibold w-12">{it.code}</span>
            <span className="flex-1 truncate">{it.name}</span>
            <span className="text-[10px] opacity-75 truncate max-w-[140px]">{it.diagTitle}</span>
          </button>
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

export function SelectJunctionDialog({
  diagramId,
  position,
  onClose,
}: {
  diagramId: DiagramId;
  position: { x: number; y: number };
  onClose: () => void;
}) {
  const { store, ids } = useWorkbenchRuntime();
  const locale = useWorkbenchSelector((s) => s.locale);
  const [op, setOp] = useState<JunctionOp>('andAsync');
  const [intent, setIntent] = useState<'in' | 'out'>('out');

  const ops: { op: JunctionOp; label: string }[] = [
    { op: 'andAsync', label: 'Asynchronous AND (&)' },
    { op: 'andSync', label: 'Synchronous AND (&||)' },
    { op: 'orAsync', label: 'Asynchronous OR (O)' },
    { op: 'orSync', label: 'Synchronous OR (O||)' },
    { op: 'xor', label: 'Exclusive OR (X)' },
  ];

  const handleConfirm = () => {
    const nId = nodeIdSchema.parse(ids.nextId('node'));
    const sz = defaultNodeSize('junction');
    store.getState().dispatchCommand({
      kind: 'createNode',
      diagram: diagramId,
      node: { id: nId, kind: 'junction', op, intent },
      bounds: {
        x: position.x - Math.round(sz.width / 2),
        y: position.y - Math.round(sz.height / 2),
        width: sz.width,
        height: sz.height,
      },
      newConcepts: [],
    });
    store.getState().setActiveTool('select');
    onClose();
  };

  return (
    <DialogFrame
      title={locale === 'ru' ? 'Тип перекрёстка IDEF3 (Junction Type)' : 'Select IDEF3 Junction Type'}
      onClose={onClose}
      widthClass="w-[360px]"
    >
      <div className="space-y-2">
        {ops.map((item) => (
          <label key={item.op} className="flex items-center gap-2 cursor-pointer">
            <input type="radio" name="j-op" checked={op === item.op} onChange={() => setOp(item.op)} />
            <span>{item.label}</span>
          </label>
        ))}
        <div className="pt-2 border-t border-slate-300 flex gap-4">
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input type="radio" name="j-int" checked={intent === 'out'} onChange={() => setIntent('out')} />
            <span>{locale === 'ru' ? 'Ветвление (Fan-out)' : 'Fan-Out'}</span>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input type="radio" name="j-int" checked={intent === 'in'} onChange={() => setIntent('in')} />
            <span>{locale === 'ru' ? 'Слияние (Fan-in)' : 'Fan-In'}</span>
          </label>
        </div>
      </div>
      <div className="flex justify-end gap-2 pt-2 border-t border-[#808080]">
        <button data-default type="button" onClick={handleConfirm} className="bpwin-btn px-4 py-1 font-semibold">
          {CATALOG[locale].common.ok}
        </button>
        <button type="button" onClick={onClose} className="bpwin-btn px-4 py-1">
          {CATALOG[locale].common.cancel}
        </button>
      </div>
    </DialogFrame>
  );
}

export function ZoomDialog({ onClose }: { onClose: () => void }) {
  const { store } = useWorkbenchRuntime();
  const locale = useWorkbenchSelector((s) => s.locale);
  const curr = useWorkbenchSelector((s) => s.zoomPercent);
  const [val, setVal] = useState(curr);

  return (
    <DialogFrame
      title={locale === 'ru' ? 'Масштаб отображения' : 'Diagram Zoom'}
      onClose={onClose}
      widthClass="w-[300px]"
    >
      <div className="grid grid-cols-3 gap-1.5">
        {[50, 75, 100, 125, 150, 200].map((z) => (
          <button
            key={z}
            type="button"
            onClick={() => setVal(z)}
            data-active={val === z}
            className="bpwin-btn py-1 bpwin-mono"
          >
            {z}%
          </button>
        ))}
      </div>
      <div className="flex justify-end gap-2 pt-2 border-t border-[#808080]">
        <button data-default
          type="button"
          onClick={() => {
            store.getState().setZoomPercent(val);
            onClose();
          }}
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

export function ImportConflictDialog({
  imported,
  onClose,
}: {
  imported: ProjectDocument;
  onClose: () => void;
}) {
  const { store, ids } = useWorkbenchRuntime();
  const locale = useWorkbenchSelector((s) => s.locale);
  const current = useWorkbenchSelector((s) => s.doc);

  return (
    <DialogFrame
      title={locale === 'ru' ? 'Конфликт идентификатора проекта' : 'Project ID Conflict'}
      onClose={onClose}
      widthClass="w-[440px]"
    >
      <p>
        {locale === 'ru'
          ? `Импортируемый проект «${imported.meta.title}» имеет тот же ID, что и текущий открытый проект.`
          : `Imported project "${imported.meta.title}" shares the same ID as the currently open project.`}
      </p>
      <div className="flex justify-end gap-2 pt-2 border-t border-[#808080]">
        <button
          type="button"
          onClick={() => {
            const rev = Math.max(current.revision, imported.revision) + 1;
            store.getState().replaceProject({ ...imported, revision: rev }, current.revision);
            onClose();
          }}
          className="bpwin-btn px-3 py-1 font-semibold"
        >
          {locale === 'ru' ? 'Перезаписать текущий' : 'Overwrite Current'}
        </button>
        <button
          type="button"
          onClick={() => {
            const cloned: ProjectDocument = {
              ...imported,
              id: ids.nextId('proj') as ProjectDocument['id'],
            };
            store.getState().replaceProject(cloned, null);
            onClose();
          }}
          className="bpwin-btn px-3 py-1"
        >
          {locale === 'ru' ? 'Открыть как копию' : 'Open as Copy'}
        </button>
        <button type="button" onClick={onClose} className="bpwin-btn px-3 py-1">
          {CATALOG[locale].common.cancel}
        </button>
      </div>
    </DialogFrame>
  );
}

export function AboutDialog({ onClose }: { onClose: () => void }) {
  const locale = useWorkbenchSelector((s) => s.locale);
  return (
    <DialogFrame
      title={locale === 'ru' ? 'О программе' : 'About CASEMODEL'}
      onClose={onClose}
      widthClass="w-[420px]"
    >
      <div className="space-y-1.5">
        <div className="font-bold text-sm">CASEMODEL</div>
        <div>
          {locale === 'ru'
            ? 'Локально-первое веб-приложение функционального и процессного моделирования: IDEF0, DFD (Gane & Sarson), IDEF3 (PFDD + OSTN), FEO и Node Tree.'
            : 'Local-first web CASE workbench supporting IDEF0, DFD (Gane & Sarson), IDEF3 (PFDD + OSTN), FEO, and Node Tree diagrams.'}
        </div>
        <div className="text-[11px] text-slate-600 bpwin-mono">schemaVersion: 1 · format: casemodel.bpw</div>
      </div>
      <div className="flex justify-end pt-2 border-t border-[#808080]">
        <button data-default type="button" onClick={onClose} className="bpwin-btn px-4 py-1 font-semibold">
          {CATALOG[locale].common.ok}
        </button>
      </div>
    </DialogFrame>
  );
}

export function BorderPromptDialog({
  diagramId,
  side,
  x,
  y,
  onClose,
}: {
  diagramId: DiagramId;
  side: Side;
  x: number;
  y: number;
  onClose: () => void;
}) {
  const { store, ids } = useWorkbenchRuntime();
  const locale = useWorkbenchSelector((s) => s.locale);
  const doc = useWorkbenchSelector((s) => s.doc);
  const diag = doc.models[0].diagrams.find((d) => d.id === diagramId);
  const isRu = locale === 'ru';
  const [name, setName] = useState(isRu ? 'Граничный поток' : 'Border Arrow');
  const [tunnelAbove, setTunnelAbove] = useState(true);

  const handleCreate = () => {
    if (!diag) return;
    const bId = boundaryIdSchema.parse(ids.nextId('bnd'));
    const cId = conceptIdSchema.parse(ids.nextId('con'));
    store.getState().dispatchCommand({
      kind: 'createBoundary',
      diagram: diagramId,
      boundary: {
        id: bId,
        side,
        order: diag.boundaries.filter((b) => b.side === side).length,
        concept: cId,
        origin: 'authored',
        tunnelAbove: tunnelAbove ? true : undefined,
      },
      anchor: { x, y },
      newConcepts: [{ id: cId, kind: 'flow', name: name.trim() || 'Flow', definition: '', parts: [] }],
    });
    store.getState().setSelection(diagramId, [asEntityId(bId)]);
    onClose();
  };

  return (
    <DialogFrame
      title={isRu ? 'Разрешение граничной стрелки (Border Arrow)' : 'Resolve New Border Arrow'}
      onClose={onClose}
      widthClass="w-[440px]"
    >
      <div className="space-y-2">
        <div>
          <label className="block mb-0.5 font-semibold">{CATALOG[locale].common.name}</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full bpwin-sunken px-2 py-1 bg-white"
          />
        </div>
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="radio"
            name="bp-mode"
            checked={tunnelAbove}
            onChange={() => setTunnelAbove(true)}
          />
          <span>
            {isRu
              ? 'Туннелировать стрелку ( ) — только на этой диаграмме'
              : 'Tunnel border arrow ( ) — local to this diagram only'}
          </span>
        </label>
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="radio"
            name="bp-mode"
            checked={!tunnelAbove}
            onChange={() => setTunnelAbove(false)}
          />
          <span>
            {isRu
              ? 'Обычная граничная стрелка (для привязки к родителю)'
              : 'Ordinary border arrow (bind to parent activity later)'}
          </span>
        </label>
      </div>
      <div className="flex justify-end gap-2 pt-2 border-t border-[#808080]">
        <button data-default type="button" onClick={handleCreate} className="bpwin-btn px-4 py-1 font-semibold">
          {CATALOG[locale].common.ok}
        </button>
        <button type="button" onClick={onClose} className="bpwin-btn px-4 py-1">
          {CATALOG[locale].common.cancel}
        </button>
      </div>
    </DialogFrame>
  );
}

export function AddTextOnlyDialog({ onClose }: { onClose: () => void }) {
  const { store, ids } = useWorkbenchRuntime();
  const locale = useWorkbenchSelector((s) => s.locale);
  const isRu = locale === 'ru';
  const [title, setTitle] = useState(isRu ? 'Пояснительный текст' : 'Exposition Text');
  const [text, setText] = useState('');

  const handleCreate = () => {
    const newId = diagramIdSchema.parse(ids.nextId('diag'));
    store.getState().dispatchCommand({
      kind: 'createTextOnlyDiagram',
      newDiagramId: newId,
      title: title.trim() || 'Text-Only',
      text,
    });
    store.getState().openDiagramWindow(newId);
    onClose();
  };

  return (
    <DialogFrame
      title={isRu ? 'Создать текстовую диаграмму (Text-Only)' : 'Create Text-Only Exposition Diagram'}
      onClose={onClose}
      widthClass="w-[480px]"
    >
      <div className="space-y-2">
        <div>
          <label className="block mb-0.5 font-semibold">{CATALOG[locale].common.name}</label>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full bpwin-sunken px-2 py-1 bg-white"
          />
        </div>
        <div>
          <label className="block mb-0.5 font-semibold">{isRu ? 'Текст описания' : 'Exposition Text'}</label>
          <textarea
            rows={5}
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="w-full bpwin-sunken px-2 py-1 bg-white"
          />
        </div>
      </div>
      <div className="flex justify-end gap-2 pt-2 border-t border-[#808080]">
        <button data-default type="button" onClick={handleCreate} className="bpwin-btn px-4 py-1 font-semibold">
          {CATALOG[locale].common.ok}
        </button>
        <button type="button" onClick={onClose} className="bpwin-btn px-4 py-1">
          {CATALOG[locale].common.cancel}
        </button>
      </div>
    </DialogFrame>
  );
}
