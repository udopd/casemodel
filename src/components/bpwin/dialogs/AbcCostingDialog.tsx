'use client';

import { useMemo, useState } from 'react';
import { computeAbcRollup } from '../../../core/engine/abc-rollup';
import { generateRtbCsv } from '../../../core/generators/rtb';
import type { NodeId } from '../../../core/schema/common/ids';
import { CATALOG } from '../../../i18n/catalog';
import { useWorkbenchRuntime, useWorkbenchSelector } from '../WorkbenchContext';
import { DialogFrame } from './DialogFrame';

export function AbcCostingDialog({ onClose }: { onClose: () => void }) {
  const { store, ids, downloader } = useWorkbenchRuntime();
  const locale = useWorkbenchSelector((s) => s.locale);
  const doc = useWorkbenchSelector((s) => s.doc);
  const model = doc.models[0];
  const isRu = locale === 'ru';

  const rollup = useMemo(() => computeAbcRollup(model), [model]);
  const [tab, setTab] = useState<'rollup' | 'centers' | 'settings'>('rollup');
  const [newCcName, setNewCcName] = useState('');
  const [newCcDef, setNewCcDef] = useState('');
  const [currency, setCurrency] = useState(rollup.currency);
  const [durationUnit, setDurationUnit] = useState(rollup.durationUnit);
  const [selectedNodeId, setSelectedNodeId] = useState<NodeId | null>(
    rollup.rows[0]?.nodeId ?? null,
  );

  const selectedRow = rollup.rows.find((r) => r.nodeId === selectedNodeId) ?? rollup.rows[0];

  const handleAddCenter = () => {
    if (!newCcName.trim()) return;
    store.getState().dispatchCommand({
      kind: 'upsertCostCenter',
      costCenter: {
        id: ids.nextId('cc'),
        name: newCcName.trim(),
        definition: newCcDef.trim(),
      },
    });
    setNewCcName('');
    setNewCcDef('');
  };

  const handleExportCsv = () => {
    const csv = generateRtbCsv(doc);
    downloader.download({
      bytes: new TextEncoder().encode(csv),
      filename: `${model.title || 'model'}_abc.csv`,
      mimeType: 'application/json',
    });
  };

  return (
    <DialogFrame
      title={isRu ? 'Функционально-стоимостной анализ (ABC Costing)' : 'Activity-Based Costing (ABC)'}
      onClose={onClose}
      widthClass="w-[740px]"
      testId="dialog-abc"
    >
      <div className="flex gap-1 border-b border-[#808080]">
        <button type="button" data-active={tab === 'rollup'} onClick={() => setTab('rollup')} className="bpwin-tab">
          {isRu ? 'Свёртывание затрат (Rollup)' : 'Cost Rollup'}
        </button>
        <button type="button" data-active={tab === 'centers'} onClick={() => setTab('centers')} className="bpwin-tab">
          {isRu ? 'Центры затрат (Cost Centers)' : 'Cost Centers'}
        </button>
        <button type="button" data-active={tab === 'settings'} onClick={() => setTab('settings')} className="bpwin-tab">
          {isRu ? 'Валюта и единицы' : 'Units & Currency'}
        </button>
      </div>

      {tab === 'rollup' && (
        <div className="space-y-3">
          <div className="bpwin-sunken bg-amber-50 px-3 py-1.5 flex items-center justify-between">
            <span>
              <strong>{isRu ? 'Итоговая стоимость модели:' : 'Total Model Cost:'}</strong>{' '}
              <span className="bpwin-mono font-bold text-[#0A246A]" data-testid="abc-total-cost">
                {rollup.totalModelCost.toFixed(2)} {rollup.currency}
              </span>
            </span>
            <button type="button" onClick={handleExportCsv} className="bpwin-btn px-2 py-0.5">
              {isRu ? 'Экспорт CSV' : 'Export CSV'}
            </button>
          </div>

          <div className="bpwin-sunken bg-white max-h-[200px] overflow-y-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[#ECE9D8] sticky top-0">
                <tr>
                  <th className="p-1.5 border-b border-slate-300">{isRu ? 'Код' : 'Code'}</th>
                  <th className="p-1.5 border-b border-slate-300">{isRu ? 'Работа' : 'Activity'}</th>
                  <th className="p-1.5 border-b border-slate-300">{isRu ? 'Частота' : 'Freq'}</th>
                  <th className="p-1.5 border-b border-slate-300">{isRu ? 'Длит.' : 'Duration'}</th>
                  <th className="p-1.5 border-b border-slate-300">{isRu ? 'Собств.' : 'Own'}</th>
                  <th className="p-1.5 border-b border-slate-300">{isRu ? 'Суммарн.' : 'Rolled'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {rollup.rows.map((r) => (
                  <tr
                    key={r.nodeId}
                    onClick={() => setSelectedNodeId(r.nodeId)}
                    className={`cursor-pointer ${selectedRow?.nodeId === r.nodeId ? 'bg-blue-50 font-semibold' : 'hover:bg-slate-50'}`}
                  >
                    <td className="p-1.5 bpwin-mono">{r.code}</td>
                    <td className="p-1.5">{r.name}</td>
                    <td className="p-1.5 bpwin-mono">{r.frequency}</td>
                    <td className="p-1.5 bpwin-mono">
                      {r.rolledDuration.toFixed(1)} {rollup.durationUnit}
                    </td>
                    <td className="p-1.5 bpwin-mono">{r.ownTotalCost.toFixed(2)}</td>
                    <td className="p-1.5 bpwin-mono text-blue-900">
                      {r.rolledTotalCost.toFixed(2)} {rollup.currency}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {selectedRow && (
            <div className="bpwin-raised p-2 space-y-2">
              <div className="font-semibold">
                {isRu ? 'Редактировать затраты:' : 'Edit Costs:'} [{selectedRow.code}] {selectedRow.name}
                {!selectedRow.isLeaf && !selectedRow.overrideChildren && (
                  <span className="ml-2 text-[11px] font-normal text-slate-600">
                    ({isRu ? 'Свёрнуто из дочерних' : 'Rolled up from children'})
                  </span>
                )}
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px]">{isRu ? 'Частота' : 'Frequency'}</label>
                  <input
                    type="number"
                    min={0}
                    step={0.1}
                    value={selectedRow.frequency}
                    onChange={(e) =>
                      store.getState().dispatchCommand({
                        kind: 'updateNodeAbc',
                        diagram: selectedRow.diagramId,
                        node: selectedRow.nodeId,
                        abc: {
                          frequency: Number(e.target.value) || 0,
                          duration: selectedRow.ownDuration,
                          costs: selectedRow.ownCosts,
                          overrideChildren: selectedRow.overrideChildren,
                        },
                      })
                    }
                    className="w-full bpwin-sunken px-1.5 py-0.5 bg-white bpwin-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px]">
                    {isRu ? `Длительность (${rollup.durationUnit})` : `Duration (${rollup.durationUnit})`}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={selectedRow.ownDuration}
                    onChange={(e) =>
                      store.getState().dispatchCommand({
                        kind: 'updateNodeAbc',
                        diagram: selectedRow.diagramId,
                        node: selectedRow.nodeId,
                        abc: {
                          frequency: selectedRow.frequency,
                          duration: Number(e.target.value) || 0,
                          costs: selectedRow.ownCosts,
                          overrideChildren: selectedRow.overrideChildren,
                        },
                      })
                    }
                    className="w-full bpwin-sunken px-1.5 py-0.5 bg-white bpwin-mono"
                  />
                </div>
                <label className="flex items-center gap-1.5 pt-4 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedRow.overrideChildren}
                    onChange={(e) =>
                      store.getState().dispatchCommand({
                        kind: 'updateNodeAbc',
                        diagram: selectedRow.diagramId,
                        node: selectedRow.nodeId,
                        abc: {
                          frequency: selectedRow.frequency,
                          duration: selectedRow.ownDuration,
                          costs: selectedRow.ownCosts,
                          overrideChildren: e.target.checked,
                        },
                      })
                    }
                  />
                  <span>{isRu ? 'Перекрыть дочерние' : 'Override Children'}</span>
                </label>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {rollup.costCenters.map((cc) => (
                  <div key={cc.id}>
                    <label className="block text-[11px] truncate">{cc.name}</label>
                    <input
                      type="number"
                      min={0}
                      step={10}
                      value={selectedRow.ownCosts[cc.id] ?? 0}
                      onChange={(e) =>
                        store.getState().dispatchCommand({
                          kind: 'updateNodeAbc',
                          diagram: selectedRow.diagramId,
                          node: selectedRow.nodeId,
                          abc: {
                            frequency: selectedRow.frequency,
                            duration: selectedRow.ownDuration,
                            costs: {
                              ...selectedRow.ownCosts,
                              [cc.id]: Math.max(0, Number(e.target.value) || 0),
                            },
                            overrideChildren: selectedRow.overrideChildren,
                          },
                        })
                      }
                      className="w-full bpwin-sunken px-1.5 py-0.5 bg-white bpwin-mono"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'centers' && (
        <div className="space-y-3">
          <div className="flex gap-2">
            <input
              data-testid="abc-new-cc-name"
              value={newCcName}
              onChange={(e) => setNewCcName(e.target.value)}
              placeholder={isRu ? 'Название центра затрат…' : 'New Cost Center name…'}
              className="flex-1 bpwin-sunken px-2 py-1 bg-white"
            />
            <input
              value={newCcDef}
              onChange={(e) => setNewCcDef(e.target.value)}
              placeholder={isRu ? 'Описание…' : 'Definition…'}
              className="flex-1 bpwin-sunken px-2 py-1 bg-white"
            />
            <button
              type="button"
              data-testid="abc-add-cc-btn"
              onClick={handleAddCenter}
              className="bpwin-btn px-3 py-1 font-semibold"
            >
              {CATALOG[locale].common.add}
            </button>
          </div>
          <div className="bpwin-sunken bg-white max-h-[220px] overflow-y-auto divide-y divide-slate-200">
            {rollup.costCenters.map((cc) => (
              <div key={cc.id} className="px-2 py-1.5 flex items-center justify-between gap-2">
                <div>
                  <div className="font-semibold">{cc.name}</div>
                  <div className="text-[11px] text-slate-600">{cc.definition}</div>
                </div>
                <button
                  type="button"
                  onClick={() => store.getState().dispatchCommand({ kind: 'deleteCostCenter', id: cc.id })}
                  className="bpwin-btn px-2 py-0.5 text-red-800"
                >
                  {CATALOG[locale].common.delete}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'settings' && (
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block mb-1 font-semibold">{isRu ? 'Валюта' : 'Currency'}</label>
            <input
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full bpwin-sunken px-2 py-1 bg-white"
            />
          </div>
          <div>
            <label className="block mb-1 font-semibold">{isRu ? 'Единица времени' : 'Duration Unit'}</label>
            <select
              value={durationUnit}
              onChange={(e) =>
                setDurationUnit(e.target.value as 'sec' | 'min' | 'hour' | 'day')
              }
              className="w-full bpwin-sunken px-2 py-1 bg-white"
            >
              <option value="sec">sec</option>
              <option value="min">min</option>
              <option value="hour">hour</option>
              <option value="day">day</option>
            </select>
          </div>
          <div className="col-span-2">
            <button
              type="button"
              onClick={() =>
                store.getState().dispatchCommand({
                  kind: 'updateAbcSettings',
                  settings: { currency: currency.trim() || 'RUB', durationUnit },
                })
              }
              className="bpwin-btn px-3 py-1 font-semibold"
            >
              {CATALOG[locale].common.apply}
            </button>
          </div>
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
