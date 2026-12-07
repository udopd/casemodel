'use client';

import { useState } from 'react';
import { CATALOG } from '../../../i18n/catalog';
import { useWorkbenchRuntime, useWorkbenchSelector } from '../WorkbenchContext';
import { DialogFrame } from './DialogFrame';

export function EntityAttributeDialog({
  initialTab = 'entities',
  onClose,
}: {
  initialTab?: 'entities' | 'resources' | 'usage';
  onClose: () => void;
}) {
  const { store, ids } = useWorkbenchRuntime();
  const locale = useWorkbenchSelector((s) => s.locale);
  const doc = useWorkbenchSelector((s) => s.doc);
  const model = doc.models[0];
  const isRu = locale === 'ru';

  const [tab, setTab] = useState<'entities' | 'resources' | 'usage'>(initialTab);
  const [entName, setEntName] = useState('');
  const [entDef, setEntDef] = useState('');
  const [attrName, setAttrName] = useState('');
  const [attrType, setAttrType] = useState('varchar');
  const [selectedEntId, setSelectedEntId] = useState<string>(model.entities?.[0]?.id ?? '');

  const [resName, setResName] = useState('');
  const [resCost, setResCost] = useState('0');
  const [resDef, setResDef] = useState('');

  const entities = model.entities ?? [];
  const resources = model.resources ?? [];
  const selectedEnt = entities.find((e) => e.id === selectedEntId) ?? entities[0] ?? null;

  const handleAddEntity = () => {
    if (!entName.trim()) return;
    const eid = ids.nextId('ent');
    store.getState().dispatchCommand({
      kind: 'upsertEntity',
      entity: { id: eid, name: entName.trim(), definition: entDef.trim(), attributes: [] },
    });
    setSelectedEntId(eid);
    setEntName('');
    setEntDef('');
  };

  const handleAddAttribute = () => {
    if (!selectedEnt || !attrName.trim()) return;
    const nextAttrs = [
      ...(selectedEnt.attributes ?? []),
      { id: ids.nextId('attr'), name: attrName.trim(), dataType: attrType.trim() || 'varchar' },
    ];
    store.getState().dispatchCommand({
      kind: 'upsertEntity',
      entity: { ...selectedEnt, attributes: nextAttrs },
    });
    setAttrName('');
  };

  const handleAddResource = () => {
    if (!resName.trim()) return;
    store.getState().dispatchCommand({
      kind: 'upsertResource',
      resource: {
        id: ids.nextId('res'),
        name: resName.trim(),
        unitCost: Math.max(0, Number(resCost) || 0),
        definition: resDef.trim(),
      },
    });
    setResName('');
    setResCost('0');
    setResDef('');
  };

  return (
    <DialogFrame
      title={
        isRu
          ? 'Редактор сущностей, атрибутов и ресурсов (ERwin / BPwin)'
          : 'Entity, Attribute & Resource Dictionary Editor'
      }
      onClose={onClose}
      widthClass="w-[680px]"
      testId="dialog-entity-editor"
    >
      <div className="flex gap-1 border-b border-[#808080]">
        <button
          type="button"
          data-active={tab === 'entities'}
          onClick={() => setTab('entities')}
          className="bpwin-tab"
        >
          {isRu ? 'Сущности и атрибуты' : 'Entities & Attributes'}
        </button>
        <button
          type="button"
          data-active={tab === 'resources'}
          onClick={() => setTab('resources')}
          className="bpwin-tab"
        >
          {isRu ? 'Ресурсы' : 'Resources'}
        </button>
        <button
          type="button"
          data-active={tab === 'usage'}
          onClick={() => setTab('usage')}
          className="bpwin-tab"
        >
          {isRu ? 'Матрица Data Usage (CRUD)' : 'Data Usage Matrix'}
        </button>
      </div>

      {tab === 'entities' && (
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <div className="font-semibold">{isRu ? 'Сущности (Entities)' : 'Entities'}</div>
            <div className="bpwin-sunken bg-white max-h-[160px] overflow-y-auto divide-y">
              {entities.map((e) => (
                <div
                  key={e.id}
                  onClick={() => setSelectedEntId(e.id)}
                  className={`px-2 py-1 flex items-center justify-between cursor-pointer ${
                    selectedEnt?.id === e.id ? 'bg-[#0A246A] text-white' : 'hover:bg-slate-100'
                  }`}
                >
                  <span className="truncate">{e.name}</span>
                  <button
                    type="button"
                    onClick={(ev) => {
                      ev.stopPropagation();
                      store.getState().dispatchCommand({ kind: 'deleteEntity', entityId: e.id });
                    }}
                    className="bpwin-btn px-1.5 py-0 text-[10px] text-red-700"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
            <div className="flex gap-1">
              <input
                data-testid="entity-new-name"
                value={entName}
                onChange={(e) => setEntName(e.target.value)}
                placeholder={isRu ? 'Имя сущности…' : 'Entity name…'}
                className="flex-1 bpwin-sunken bg-white px-2 py-1"
              />
              <button
                type="button"
                data-testid="entity-add-btn"
                onClick={handleAddEntity}
                className="bpwin-btn px-2.5 py-1 font-semibold"
              >
                {CATALOG[locale].common.add}
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <div className="font-semibold">
              {isRu ? 'Атрибуты' : 'Attributes'} {selectedEnt ? `(${selectedEnt.name})` : ''}
            </div>
            <div className="bpwin-sunken bg-white max-h-[160px] overflow-y-auto divide-y">
              {(selectedEnt?.attributes ?? []).map((a) => (
                <div key={a.id} className="px-2 py-1 flex items-center justify-between">
                  <span className="bpwin-mono">{a.name}</span>
                  <span className="text-[10px] text-slate-500">{a.dataType}</span>
                </div>
              ))}
            </div>
            <div className="flex gap-1">
              <input
                value={attrName}
                onChange={(e) => setAttrName(e.target.value)}
                placeholder={isRu ? 'Имя атрибута…' : 'Attribute name…'}
                className="flex-1 bpwin-sunken bg-white px-2 py-1"
              />
              <input
                value={attrType}
                onChange={(e) => setAttrType(e.target.value)}
                className="w-20 bpwin-sunken bg-white px-2 py-1"
              />
              <button
                type="button"
                disabled={!selectedEnt}
                onClick={handleAddAttribute}
                className="bpwin-btn px-2.5 py-1 font-semibold"
              >
                +
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'resources' && (
        <div className="space-y-2">
          <div className="bpwin-sunken bg-white max-h-[190px] overflow-y-auto divide-y">
            {resources.map((r) => (
              <div key={r.id} className="px-2 py-1.5 flex items-center justify-between">
                <span>
                  <strong>{r.name}</strong> ·{' '}
                  <span className="bpwin-mono text-slate-600">{r.unitCost ?? 0}</span>
                </span>
                <button
                  type="button"
                  onClick={() => store.getState().dispatchCommand({ kind: 'deleteResource', resourceId: r.id })}
                  className="bpwin-btn px-2 py-0.5 text-red-700"
                >
                  {CATALOG[locale].common.delete}
                </button>
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              value={resName}
              onChange={(e) => setResName(e.target.value)}
              placeholder={isRu ? 'Название ресурса…' : 'Resource name…'}
              className="flex-1 bpwin-sunken bg-white px-2 py-1"
            />
            <input
              type="number"
              value={resCost}
              onChange={(e) => setResCost(e.target.value)}
              placeholder="Cost"
              className="w-24 bpwin-sunken bg-white px-2 py-1"
            />
            <button type="button" onClick={handleAddResource} className="bpwin-btn px-3 py-1 font-semibold">
              {CATALOG[locale].common.add}
            </button>
          </div>
        </div>
      )}

      {tab === 'usage' && (
        <div className="bpwin-sunken bg-white max-h-[240px] overflow-y-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-[#ECE9D8]">
              <tr>
                <th className="p-1.5 border-b border-slate-300">{isRu ? 'Работа / Процесс' : 'Activity'}</th>
                <th className="p-1.5 border-b border-slate-300">{isRu ? 'Сущность (CRUD)' : 'Entity (CRUD)'}</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {model.diagrams.flatMap((d) =>
                d.nodes
                  .filter(
                    (n): n is Extract<typeof n, { kind: 'activity' | 'process' | 'uow' }> =>
                      n.kind === 'activity' || n.kind === 'process' || n.kind === 'uow',
                  )
                  .map((n) => (
                    <tr key={n.id}>
                      <td className="p-1.5 font-semibold">{n.name}</td>
                      <td className="p-1.5">
                        {(n.dataUsage ?? [])
                          .map((u) => {
                            const en = entities.find((x) => x.id === u.entityId)?.name ?? u.entityId;
                            const flags = [
                              u.create ? 'C' : '',
                              u.retrieve ? 'R' : '',
                              u.update ? 'U' : '',
                              u.delete ? 'D' : '',
                            ].join('');
                            return `${en} [${flags || '-'}]`;
                          })
                          .join(', ') || '—'}
                      </td>
                    </tr>
                  )),
              )}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex justify-end pt-2 border-t border-[#808080]">
        <button type="button" onClick={onClose} className="bpwin-btn px-4 py-1 font-semibold">
          {CATALOG[locale].common.close}
        </button>
      </div>
    </DialogFrame>
  );
}
