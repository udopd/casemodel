'use client';

import { useState } from 'react';
import {
  type ConceptId,
  type DiagramId,
  type NodeId,
  type RelationId,
} from '../../../core/schema/common/ids';
import { deriveDisplayCodes } from '../../../core/schema/process/display-codes';
import type { DataUsageEntry, UdpValue } from '../../../core/schema/process/diagram';
import type { ModelStatus } from '../../../core/schema/process/document';
import type { KitStatus } from '../../../core/schema/presentation';
import { CATALOG } from '../../../i18n/catalog';
import type { ActivityPropertyTab, ArrowPropertyTab } from '../../../store/workbench-store';
import { useWorkbenchRuntime, useWorkbenchSelector } from '../WorkbenchContext';
import { DialogFrame } from './DialogFrame';

export function ActivityPropertiesDialog({
  diagramId,
  nodeId,
  initialTab = 'general',
  onClose,
}: {
  diagramId: DiagramId;
  nodeId: NodeId;
  initialTab?: ActivityPropertyTab;
  onClose: () => void;
}) {
  const { store } = useWorkbenchRuntime();
  const locale = useWorkbenchSelector((s) => s.locale);
  const doc = useWorkbenchSelector((s) => s.doc);
  const isRu = locale === 'ru';
  const model = doc.models[0];
  const diag = model.diagrams.find((d) => d.id === diagramId);
  const node = diag?.nodes.find((n) => n.id === nodeId);
  const codes = deriveDisplayCodes(model);
  const dec = model.decompositions.find((d) => d.parentNode === nodeId);
  const costCenters = model.costCenters ?? [];
  const roles = model.roles ?? [];
  const udpDefs = (model.udpDefinitions ?? []).filter((u) => u.target === 'activity');

  const [tab, setTab] = useState(initialTab);
  const [dataUsage, setDataUsage] = useState<DataUsageEntry[]>(
    node && 'dataUsage' in node && node.dataUsage ? [...node.dataUsage] : [],
  );
  const [name, setName] = useState(node && 'name' in node ? node.name : '');
  const [definition, setDefinition] = useState(
    node && 'definition' in node ? node.definition ?? '' : '',
  );
  const [context, setContext] = useState(node?.kind === 'uow' ? node.context : '');
  const [elaboration, setElaboration] = useState(node?.kind === 'uow' ? node.elaboration : '');
  const [elabObjects, setElabObjects] = useState(
    node?.kind === 'uow' ? node.elaborationDetails?.objects ?? '' : '',
  );
  const [elabFacts, setElabFacts] = useState(
    node?.kind === 'uow' ? node.elaborationDetails?.facts ?? '' : '',
  );
  const [elabConstraints, setElabConstraints] = useState(
    node?.kind === 'uow' ? node.elaborationDetails?.constraints ?? '' : '',
  );
  const [stateCode, setStateCode] = useState(node?.kind === 'objectState' ? node.stateCode : '');
  const [text, setText] = useState(node?.kind === 'note' ? node.text : '');
  const [conceptId, setConceptId] = useState<ConceptId>(
    node && (node.kind === 'external' || node.kind === 'store')
      ? node.concept
      : ('' as ConceptId),
  );
  const [roleId, setRoleId] = useState<string>(
    node && 'roleId' in node ? node.roleId ?? '' : '',
  );
  const [refType, setRefType] = useState<'uow' | 'object' | 'goto' | 'elab' | 'call'>(
    node?.kind === 'referent' ? node.referentType ?? 'uow' : 'uow',
  );

  // ABC state
  const initAbc =
    node && 'abc' in node && node.abc
      ? node.abc
      : { frequency: 1, duration: 0, costs: {}, overrideChildren: false };
  const [freq, setFreq] = useState(initAbc.frequency);
  const [duration, setDuration] = useState(initAbc.duration);
  const [costs, setCosts] = useState<Record<string, number>>(initAbc.costs);
  const [overrideChildren, setOverrideChildren] = useState(Boolean(initAbc.overrideChildren));

  // UDP state
  const [udpVals, setUdpVals] = useState<Record<string, UdpValue>>(
    node && 'udps' in node && node.udps ? { ...node.udps } : {},
  );

  const st = doc.presentation.styles[nodeId];
  const [fill, setFill] = useState(st?.fill ?? '#FFFFFF');
  const [stroke, setStroke] = useState(st?.stroke ?? '#111827');
  const [textSize, setTextSize] = useState(st?.textSize ?? 12);

  if (!node || !diag) return null;

  const t = CATALOG[locale].common;
  const code = codes.nodeCodes[nodeId] ?? '';
  const supportsWorkMeta =
    node.kind === 'activity' || node.kind === 'process' || node.kind === 'uow';

  const handleApply = () => {
    if (node.kind === 'activity' || node.kind === 'process') {
      store.getState().dispatchCommand({
        kind: 'updateNode',
        diagram: diagramId,
        node: nodeId,
        patch: { name, definition },
      });
    } else if (node.kind === 'uow') {
      store.getState().dispatchCommand({
        kind: 'updateNode',
        diagram: diagramId,
        node: nodeId,
        patch: { name, context, elaboration },
      });
      store.getState().dispatchCommand({
        kind: 'updateUowElaboration',
        diagram: diagramId,
        node: nodeId,
        details: {
          objects: elabObjects,
          facts: elabFacts,
          constraints: elabConstraints,
          description: elaboration,
        },
      });
    } else if (node.kind === 'objectState') {
      store.getState().dispatchCommand({
        kind: 'updateNode',
        diagram: diagramId,
        node: nodeId,
        patch: { name, stateCode, definition },
      });
    } else if (node.kind === 'note') {
      store.getState().dispatchCommand({
        kind: 'updateNode',
        diagram: diagramId,
        node: nodeId,
        patch: { text },
      });
    } else if (node.kind === 'external' || node.kind === 'store') {
      store.getState().dispatchCommand({
        kind: 'updateNode',
        diagram: diagramId,
        node: nodeId,
        patch: { concept: conceptId },
      });
    } else if (node.kind === 'referent') {
      store.getState().dispatchCommand({
        kind: 'updateNode',
        diagram: diagramId,
        node: nodeId,
        patch: { name, referentType: refType },
      });
    }

    if (supportsWorkMeta) {
      store.getState().dispatchCommand({
        kind: 'updateNodeRole',
        diagram: diagramId,
        node: nodeId,
        roleId: roleId || null,
      });
      store.getState().dispatchCommand({
        kind: 'updateNodeAbc',
        diagram: diagramId,
        node: nodeId,
        abc: { frequency: freq, duration, costs, overrideChildren },
      });
      if (Object.keys(udpVals).length > 0) {
        store.getState().dispatchCommand({
          kind: 'setEntityUdps',
          target: { kind: 'node', diagram: diagramId, node: nodeId },
          udps: udpVals,
        });
      }
      store.getState().dispatchCommand({
        kind: 'setNodeDataUsage',
        diagram: diagramId,
        node: nodeId,
        dataUsage,
      });
    }

    store.getState().dispatchCommand({
      kind: 'updateStyle',
      target: nodeId,
      style: { fill, stroke, textSize },
    });
    onClose();
  };

  const incident = diag.relations.filter(
    (r) =>
      ('node' in r.from.at && r.from.at.node === nodeId) ||
      ('node' in r.to.at && r.to.at.node === nodeId),
  );

  return (
    <DialogFrame
      title={`${isRu ? 'Свойства объекта' : 'Object Properties'}: ${code || node.kind}`}
      onClose={onClose}
      widthClass="w-[580px]"
      testId="dialog-node-props"
    >
      <div className="flex flex-wrap gap-1 border-b border-[#808080]">
        <button type="button" data-active={tab === 'general'} onClick={() => setTab('general')} className="bpwin-tab">
          {t.generalTab}
        </button>
        {supportsWorkMeta && (
          <button type="button" data-active={tab === 'abc'} onClick={() => setTab('abc')} className="bpwin-tab">
            {isRu ? 'Затраты (ABC)' : 'Costs (ABC)'}
          </button>
        )}
        {supportsWorkMeta && (
          <button type="button" data-testid="tab-node-udp" data-active={tab === 'udp'} onClick={() => setTab('udp')} className="bpwin-tab">
            UDP
          </button>
        )}
        {supportsWorkMeta && (
          <button type="button" data-testid="tab-node-crud" data-active={tab === 'crud'} onClick={() => setTab('crud')} className="bpwin-tab">
            Data Usage (CRUD)
          </button>
        )}
        {node.kind === 'uow' && (
          <button type="button" data-active={tab === 'elab'} onClick={() => setTab('elab')} className="bpwin-tab">
            Elaboration
          </button>
        )}
        <button type="button" data-active={tab === 'style'} onClick={() => setTab('style')} className="bpwin-tab">
          {t.styleTab}
        </button>
        <button type="button" data-active={tab === 'icom'} onClick={() => setTab('icom')} className="bpwin-tab">
          {t.icomTab}
        </button>
      </div>

      {tab === 'general' && (
        <div className="space-y-2">
          {(node.kind === 'activity' || node.kind === 'process' || node.kind === 'uow' || node.kind === 'objectState' || node.kind === 'referent') && (
            <div>
              <label className="block mb-0.5 font-semibold">{t.name}</label>
              <input
                data-testid="prop-node-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bpwin-sunken px-2 py-1 bg-white"
              />
            </div>
          )}
          {supportsWorkMeta && roles.length > 0 && (
            <div>
              <label className="block mb-0.5 font-semibold">{isRu ? 'Роль / Подразделение' : 'Assigned Role'}</label>
              <select
                value={roleId}
                onChange={(e) => setRoleId(e.target.value)}
                className="w-full bpwin-sunken px-2 py-1 bg-white"
              >
                <option value="">{isRu ? '(не назначена)' : '(None)'}</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          {node.kind === 'referent' && (
            <div>
              <label className="block mb-0.5 font-semibold">{isRu ? 'Тип референта' : 'Referent Type'}</label>
              <select
                value={refType}
                onChange={(e) =>
                  setRefType(e.target.value as 'uow' | 'object' | 'goto' | 'elab' | 'call')
                }
                className="w-full bpwin-sunken px-2 py-1 bg-white"
              >
                <option value="uow">UOW</option>
                <option value="object">OBJECT</option>
                <option value="goto">GOTO</option>
                <option value="elab">ELAB</option>
                <option value="call">CALL</option>
              </select>
            </div>
          )}
          {node.kind === 'objectState' && (
            <div>
              <label className="block mb-0.5 font-semibold">{isRu ? 'Код состояния' : 'State Code'}</label>
              <input
                value={stateCode}
                onChange={(e) => setStateCode(e.target.value)}
                className="w-full bpwin-sunken px-2 py-1 bg-white bpwin-mono"
              />
            </div>
          )}
          {node.kind === 'uow' && (
            <div>
              <label className="block mb-0.5">{isRu ? 'Контекст (Context)' : 'Context'}</label>
              <input
                value={context}
                onChange={(e) => setContext(e.target.value)}
                className="w-full bpwin-sunken px-2 py-1 bg-white"
              />
            </div>
          )}
          {node.kind === 'note' && (
            <div>
              <label className="block mb-0.5 font-semibold">{isRu ? 'Текст заметки' : 'Note Text'}</label>
              <textarea
                rows={4}
                value={text}
                onChange={(e) => setText(e.target.value)}
                className="w-full bpwin-sunken px-2 py-1 bg-white"
              />
            </div>
          )}
          {(node.kind === 'external' || node.kind === 'store') && (
            <div>
              <label className="block mb-0.5 font-semibold">{isRu ? 'Запись словаря' : 'Dictionary Entry'}</label>
              <select
                value={conceptId}
                onChange={(e) => setConceptId(e.target.value as ConceptId)}
                className="w-full bpwin-sunken px-2 py-1 bg-white"
              >
                {model.dictionary
                  .filter((c) => c.kind === node.kind)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </div>
          )}
          {(node.kind === 'activity' || node.kind === 'process' || node.kind === 'objectState') && (
            <div>
              <label className="block mb-0.5 font-semibold">{t.definition}</label>
              <textarea
                rows={3}
                value={definition}
                onChange={(e) => setDefinition(e.target.value)}
                className="w-full bpwin-sunken px-2 py-1 bg-white"
              />
            </div>
          )}
          {dec && (
            <div className="p-2 bg-slate-100 border border-slate-300 flex items-center justify-between">
              <span>{isRu ? `Декомпозиция: ${dec.policy}` : `Decomposition: ${dec.policy}`}</span>
              <button
                type="button"
                className="bpwin-btn px-2 py-0.5"
                onClick={() => {
                  store.getState().openDiagramWindow(dec.child);
                  onClose();
                }}
              >
                {isRu ? 'Открыть' : 'Open'}
              </button>
            </div>
          )}
        </div>
      )}

      {tab === 'abc' && (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[11px] font-semibold">{isRu ? 'Частота' : 'Frequency'}</label>
              <input
                type="number"
                min={0}
                step={0.1}
                value={freq}
                onChange={(e) => setFreq(Number(e.target.value) || 0)}
                className="w-full bpwin-sunken px-2 py-1 bg-white bpwin-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold">
                {isRu ? `Длительность (${model.abcSettings?.durationUnit ?? 'min'})` : `Duration (${model.abcSettings?.durationUnit ?? 'min'})`}
              </label>
              <input
                type="number"
                min={0}
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value) || 0)}
                className="w-full bpwin-sunken px-2 py-1 bg-white bpwin-mono"
              />
            </div>
            <label className="flex items-center gap-1.5 pt-4 cursor-pointer">
              <input
                type="checkbox"
                checked={overrideChildren}
                onChange={(e) => setOverrideChildren(e.target.checked)}
              />
              <span>{isRu ? 'Перекрыть дочерние' : 'Override Children'}</span>
            </label>
          </div>
          <div className="space-y-1.5">
            <div className="font-semibold">{isRu ? 'Затраты по центрам (Cost Centers):' : 'Costs by Cost Center:'}</div>
            {costCenters.length === 0 ? (
              <div className="text-slate-500">{isRu ? 'Нет центров затрат (добавьте в Модель → ABC).' : 'No Cost Centers defined.'}</div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {costCenters.map((cc) => (
                  <div key={cc.id}>
                    <label className="block text-[11px]">{cc.name}</label>
                    <input
                      type="number"
                      min={0}
                      value={costs[cc.id] ?? 0}
                      onChange={(e) =>
                        setCosts((prev) => ({ ...prev, [cc.id]: Math.max(0, Number(e.target.value) || 0) }))
                      }
                      className="w-full bpwin-sunken px-2 py-1 bg-white bpwin-mono"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'udp' && (
        <div className="space-y-2 max-h-[240px] overflow-y-auto">
          {udpDefs.length === 0 ? (
            <div className="text-slate-500">{isRu ? 'Нет UDP для работ.' : 'No activity UDP definitions.'}</div>
          ) : (
            udpDefs.map((u) => {
              const currVal = udpVals[u.id] ?? u.defaultValue ?? '';
              return (
                <div key={u.id}>
                  <label className="block mb-0.5 font-semibold">{u.name}</label>
                  {u.dataType === 'list' ? (
                    <select
                      value={String(currVal)}
                      onChange={(e) => setUdpVals((prev) => ({ ...prev, [u.id]: e.target.value }))}
                      className="w-full bpwin-sunken px-2 py-1 bg-white"
                    >
                      {(u.listValues ?? []).map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : u.dataType === 'boolean' ? (
                    <input
                      type="checkbox"
                      checked={Boolean(currVal === true || currVal === 'true')}
                      onChange={(e) => setUdpVals((prev) => ({ ...prev, [u.id]: e.target.checked }))}
                    />
                  ) : (
                    <input
                      data-testid={`udp-input-${u.id}`}
                      type={u.dataType === 'integer' || u.dataType === 'number' ? 'number' : u.dataType === 'date' ? 'date' : 'text'}
                      value={String(currVal)}
                      onChange={(e) =>
                        setUdpVals((prev) => ({
                          ...prev,
                          [u.id]:
                            u.dataType === 'integer' || u.dataType === 'number'
                              ? Number(e.target.value)
                              : e.target.value,
                        }))
                      }
                      className="w-full bpwin-sunken px-2 py-1 bg-white"
                    />
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === 'crud' && supportsWorkMeta && (
        <div className="bpwin-sunken bg-white max-h-[200px] overflow-y-auto">
          {(model.entities ?? []).length === 0 ? (
            <div className="p-3 text-slate-500">
              {isRu ? 'Создайте сущности в Словарь → Сущности и атрибуты.' : 'Add entities in Dictionary → Entities.'}
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead className="bg-[#ECE9D8]">
                <tr>
                  <th className="p-1.5 border-b border-slate-300">{isRu ? 'Сущность' : 'Entity'}</th>
                  <th className="p-1.5 border-b border-slate-300 text-center">C</th>
                  <th className="p-1.5 border-b border-slate-300 text-center">R</th>
                  <th className="p-1.5 border-b border-slate-300 text-center">U</th>
                  <th className="p-1.5 border-b border-slate-300 text-center">D</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {(model.entities ?? []).map((ent) => {
                  const row = dataUsage.find((u) => u.entityId === ent.id) ?? { entityId: ent.id };
                  const toggleFlag = (k: 'create' | 'retrieve' | 'update' | 'delete') => {
                    setDataUsage((prev) => {
                      const ex = prev.find((x) => x.entityId === ent.id);
                      const nextRow = { ...row, [k]: !row[k] };
                      return ex
                        ? prev.map((x) => (x.entityId === ent.id ? nextRow : x))
                        : [...prev, nextRow];
                    });
                  };
                  return (
                    <tr key={ent.id}>
                      <td className="p-1.5 font-semibold">{ent.name}</td>
                      {(['create', 'retrieve', 'update', 'delete'] as const).map((k) => (
                        <td key={k} className="p-1.5 text-center">
                          <input type="checkbox" checked={Boolean(row[k])} onChange={() => toggleFlag(k)} />
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === 'elab' && node.kind === 'uow' && (
        <div className="space-y-2">
          <div>
            <label className="block mb-0.5 font-semibold">Objects</label>
            <input value={elabObjects} onChange={(e) => setElabObjects(e.target.value)} className="w-full bpwin-sunken px-2 py-1 bg-white" />
          </div>
          <div>
            <label className="block mb-0.5 font-semibold">Facts</label>
            <input value={elabFacts} onChange={(e) => setElabFacts(e.target.value)} className="w-full bpwin-sunken px-2 py-1 bg-white" />
          </div>
          <div>
            <label className="block mb-0.5 font-semibold">Constraints</label>
            <input value={elabConstraints} onChange={(e) => setElabConstraints(e.target.value)} className="w-full bpwin-sunken px-2 py-1 bg-white" />
          </div>
          <div>
            <label className="block mb-0.5 font-semibold">Description</label>
            <textarea rows={2} value={elaboration} onChange={(e) => setElaboration(e.target.value)} className="w-full bpwin-sunken px-2 py-1 bg-white" />
          </div>
        </div>
      )}

      {tab === 'style' && (
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="block mb-1">{isRu ? 'Цвет заливки' : 'Fill Color'}</label>
            <input type="color" value={fill} onChange={(e) => setFill(e.target.value)} className="w-full h-8" />
          </div>
          <div>
            <label className="block mb-1">{isRu ? 'Цвет рамки' : 'Stroke Color'}</label>
            <input type="color" value={stroke} onChange={(e) => setStroke(e.target.value)} className="w-full h-8" />
          </div>
          <div>
            <label className="block mb-1">{isRu ? 'Размер шрифта' : 'Font Size'}</label>
            <input
              type="number"
              min={9}
              max={20}
              value={textSize}
              onChange={(e) => setTextSize(Number(e.target.value))}
              className="w-full bpwin-sunken px-2 py-1 bg-white"
            />
          </div>
        </div>
      )}

      {tab === 'icom' && (
        <div className="bpwin-sunken bg-white max-h-[200px] overflow-y-auto divide-y divide-slate-200">
          {incident.length === 0 ? (
            <div className="p-2 text-slate-500">{isRu ? 'Нет подключённых стрелок.' : 'No incident arrows.'}</div>
          ) : (
            incident.map((r) => (
              <div key={r.id} className="px-2 py-1 flex items-center justify-between">
                <span className="bpwin-mono text-[11px]">
                  {'node' in r.from.at && r.from.at.node === nodeId
                    ? `OUT (${r.from.at.side})`
                    : `IN (${'node' in r.to.at ? r.to.at.side : ''})`}
                </span>
                <span className="truncate max-w-[240px]">
                  {r.kind === 'segment' || r.kind === 'dataFlow'
                    ? model.dictionary.find((c) => c.id === r.concept)?.name ?? ''
                    : r.label}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      <div className="flex justify-end gap-2 pt-2 border-t border-[#808080]">
        <button type="button" data-testid="prop-node-ok" onClick={handleApply} className="bpwin-btn px-4 py-1 font-semibold">
          {t.ok}
        </button>
        <button type="button" onClick={onClose} className="bpwin-btn px-4 py-1">
          {t.cancel}
        </button>
      </div>
    </DialogFrame>
  );
}

export function ArrowPropertiesDialog({
  diagramId,
  relationId,
  initialTab = 'general',
  onClose,
}: {
  diagramId: DiagramId;
  relationId: RelationId;
  initialTab?: ArrowPropertyTab;
  onClose: () => void;
}) {
  const { store, ids } = useWorkbenchRuntime();
  const locale = useWorkbenchSelector((s) => s.locale);
  const doc = useWorkbenchSelector((s) => s.doc);
  const isRu = locale === 'ru';
  const model = doc.models[0];
  const diag = model.diagrams.find((d) => d.id === diagramId);
  const rel = diag?.relations.find((r) => r.id === relationId);
  const relPres = doc.presentation.relations[relationId];

  const isFlowBacked = rel?.kind === 'segment' || rel?.kind === 'dataFlow';
  const currentConcept = isFlowBacked
    ? model.dictionary.find((c) => c.id === rel.concept)
    : undefined;

  const [tab, setTab] = useState(initialTab);
  const [arrowEntityIds, setArrowEntityIds] = useState<string[]>(
    rel && 'arrowEntityIds' in rel && rel.arrowEntityIds ? [...rel.arrowEntityIds] : [],
  );
  const [label, setLabel] = useState(
    isFlowBacked ? currentConcept?.name ?? '' : rel ? rel.label : '',
  );
  const [role, setRole] = useState<'icom' | 'call'>(
    rel?.kind === 'segment' ? rel.role ?? 'icom' : 'icom',
  );
  const [arrowHead, setArrowHead] = useState<'single' | 'double'>(
    rel?.kind === 'dataFlow' ? rel.arrowHead ?? 'single' : 'single',
  );
  const [showSquiggle, setShowSquiggle] = useState(Boolean(relPres?.showSquiggle));
  const [tunnelFrom, setTunnelFrom] = useState(Boolean(rel?.from.tunnelBelow));
  const [tunnelTo, setTunnelTo] = useState(Boolean(rel?.to.tunnelBelow));
  const [parts, setParts] = useState<ConceptId[]>(
    currentConcept && currentConcept.kind === 'flow' ? currentConcept.parts : [],
  );
  const [udpVals, setUdpVals] = useState<Record<string, UdpValue>>(
    rel && 'udps' in rel && rel.udps ? { ...rel.udps } : {},
  );

  if (!rel || !diag) return null;

  const t = CATALOG[locale].common;
  const arrowUdpDefs = (model.udpDefinitions ?? []).filter((u) => u.target === 'arrow');
  const flowConcepts = model.dictionary.filter((c) => c.kind === 'flow' && c.id !== currentConcept?.id);

  const handleSave = () => {
    if (isFlowBacked) {
      const existingMatch = model.dictionary.find(
        (c) => c.kind === 'flow' && c.name.trim() === label.trim(),
      );
      if (existingMatch) {
        store.getState().dispatchCommand({
          kind: 'updateConcept',
          concept: existingMatch.id,
          patch: { parts },
        });
        store.getState().dispatchCommand({
          kind: 'updateRelation',
          diagram: diagramId,
          relation: relationId,
          patch: {
            concept: existingMatch.id,
            role: rel.kind === 'segment' ? role : undefined,
            arrowHead: rel.kind === 'dataFlow' ? arrowHead : undefined,
            showSquiggle,
          },
        });
      } else if (currentConcept) {
        const newCid = ids.nextId('con') as ConceptId;
        store.getState().dispatchCommand({
          kind: 'createConcept',
          concept: { id: newCid, kind: 'flow', name: label.trim() || 'Flow', definition: '', parts },
        });
        store.getState().dispatchCommand({
          kind: 'updateRelation',
          diagram: diagramId,
          relation: relationId,
          patch: {
            concept: newCid,
            role: rel.kind === 'segment' ? role : undefined,
            arrowHead: rel.kind === 'dataFlow' ? arrowHead : undefined,
            showSquiggle,
          },
        });
      }
      if (Object.keys(udpVals).length > 0) {
        store.getState().dispatchCommand({
          kind: 'setEntityUdps',
          target: { kind: 'relation', diagram: diagramId, relation: relationId },
          udps: udpVals,
        });
      }
      store.getState().dispatchCommand({
        kind: 'setRelationEntities',
        diagram: diagramId,
        relation: relationId,
        entityIds: arrowEntityIds,
      });
    } else {
      store.getState().dispatchCommand({
        kind: 'updateRelation',
        diagram: diagramId,
        relation: relationId,
        patch: { label, showSquiggle },
      });
    }

    if (tunnelFrom !== Boolean(rel.from.tunnelBelow)) {
      store.getState().dispatchCommand({
        kind: 'setTunnel',
        diagram: diagramId,
        target: { end: rel.from.id },
        tunneled: tunnelFrom,
      });
    }
    if (tunnelTo !== Boolean(rel.to.tunnelBelow)) {
      store.getState().dispatchCommand({
        kind: 'setTunnel',
        diagram: diagramId,
        target: { end: rel.to.id },
        tunneled: tunnelTo,
      });
    }
    onClose();
  };

  return (
    <DialogFrame
      title={isRu ? 'Свойства стрелки / связи' : 'Arrow / Link Properties'}
      onClose={onClose}
      widthClass="w-[520px]"
      testId="dialog-relation-props"
    >
      <div className="flex gap-1 border-b border-[#808080]">
        <button type="button" data-active={tab === 'general'} onClick={() => setTab('general')} className="bpwin-tab">
          {t.generalTab}
        </button>
        {isFlowBacked && (
          <button type="button" data-active={tab === 'parts'} onClick={() => setTab('parts')} className="bpwin-tab">
            {isRu ? 'Состав потока' : 'Compound Parts'}
          </button>
        )}
        {isFlowBacked && (
          <button type="button" data-active={tab === 'entities'} onClick={() => setTab('entities')} className="bpwin-tab">
            {isRu ? 'Сущности' : 'Entities'}
          </button>
        )}
        <button type="button" data-active={tab === 'tunnel'} onClick={() => setTab('tunnel')} className="bpwin-tab">
          {isRu ? 'Туннель и трасса' : 'Tunnel & Route'}
        </button>
        {isFlowBacked && (
          <button type="button" data-active={tab === 'udp'} onClick={() => setTab('udp')} className="bpwin-tab">
            UDP
          </button>
        )}
      </div>

      {tab === 'general' && (
        <div className="space-y-2">
          <div>
            <label className="block mb-0.5 font-semibold">{t.name}</label>
            <input
              data-testid="prop-rel-name"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              className="w-full bpwin-sunken px-2 py-1 bg-white"
            />
          </div>

          {rel.kind === 'segment' && (
            <div>
              <label className="block mb-0.5 font-semibold">{isRu ? 'Роль IDEF0' : 'IDEF0 Arrow Role'}</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as 'icom' | 'call')}
                className="w-full bpwin-sunken px-2 py-1 bg-white"
              >
                <option value="icom">ICOM</option>
                <option value="call">Call (вызов снизу)</option>
              </select>
            </div>
          )}

          {rel.kind === 'dataFlow' && (
            <div>
              <label className="block mb-0.5 font-semibold">{isRu ? 'Наконечник потока' : 'Data Flow Arrowhead'}</label>
              <select
                value={arrowHead}
                onChange={(e) => setArrowHead(e.target.value as 'single' | 'double')}
                className="w-full bpwin-sunken px-2 py-1 bg-white"
              >
                <option value="single">{isRu ? 'Однонаправленный' : 'Single Arrowhead'}</option>
                <option value="double">{isRu ? 'Двунаправленный (Dialog)' : 'Double-Headed'}</option>
              </select>
            </div>
          )}
        </div>
      )}

      {tab === 'parts' && isFlowBacked && (
        <div className="bpwin-sunken bg-white p-2 max-h-[180px] overflow-y-auto space-y-1">
          {flowConcepts.map((fc) => (
            <label key={fc.id} className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={parts.includes(fc.id)}
                onChange={() =>
                  setParts((prev) =>
                    prev.includes(fc.id) ? prev.filter((x) => x !== fc.id) : [...prev, fc.id],
                  )
                }
              />
              <span>{fc.name}</span>
            </label>
          ))}
        </div>
      )}

      {tab === 'entities' && isFlowBacked && (
        <div className="bpwin-sunken bg-white p-2 max-h-[180px] overflow-y-auto space-y-1">
          {(model.entities ?? []).length === 0 ? (
            <div className="text-slate-500">{isRu ? 'Нет сущностей.' : 'No entities.'}</div>
          ) : (
            (model.entities ?? []).map((ent) => (
              <label key={ent.id} className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={arrowEntityIds.includes(ent.id)}
                  onChange={() =>
                    setArrowEntityIds((prev) =>
                      prev.includes(ent.id) ? prev.filter((x) => x !== ent.id) : [...prev, ent.id],
                    )
                  }
                />
                <span>{ent.name}</span>
              </label>
            ))
          )}
        </div>
      )}

      {tab === 'tunnel' && (
        <div className="space-y-2">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={showSquiggle}
              onChange={(e) => setShowSquiggle(e.target.checked)}
            />
            <span>{isRu ? 'Показывать волнистую выноску (Squiggle)' : 'Show Squiggle Line'}</span>
          </label>
          {rel.kind === 'segment' && (
            <div className="pt-1 border-t border-slate-300 space-y-1">
              {'node' in rel.from.at && (
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={tunnelFrom} onChange={(e) => setTunnelFrom(e.target.checked)} />
                  <span>{isRu ? 'Туннелировать начало (в дочернюю)' : 'Tunnel Start Below ( )'}</span>
                </label>
              )}
              {'node' in rel.to.at && (
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={tunnelTo} onChange={(e) => setTunnelTo(e.target.checked)} />
                  <span>{isRu ? 'Туннелировать конец (в дочернюю)' : 'Tunnel Target Below ( )'}</span>
                </label>
              )}
            </div>
          )}
          <button
            type="button"
            onClick={() =>
              store.getState().dispatchCommand({
                kind: 'updateRelation',
                diagram: diagramId,
                relation: relationId,
                patch: { waypoints: [], labelAt: null },
              })
            }
            className="bpwin-btn px-2 py-1"
          >
            {isRu ? 'Сбросить ручные изгибы трассы' : 'Reset Manual Waypoints'}
          </button>
        </div>
      )}

      {tab === 'udp' && (
        <div className="space-y-2">
          {arrowUdpDefs.length === 0 ? (
            <div className="text-slate-500">{isRu ? 'Нет UDP для стрелок.' : 'No arrow UDP definitions.'}</div>
          ) : (
            arrowUdpDefs.map((u) => (
              <div key={u.id}>
                <label className="block mb-0.5 font-semibold">{u.name}</label>
                <input
                  value={String(udpVals[u.id] ?? u.defaultValue ?? '')}
                  onChange={(e) => setUdpVals((prev) => ({ ...prev, [u.id]: e.target.value }))}
                  className="w-full bpwin-sunken px-2 py-1 bg-white"
                />
              </div>
            ))
          )}
        </div>
      )}

      <div className="flex justify-end gap-2 pt-2 border-t border-[#808080]">
        <button type="button" data-testid="prop-rel-ok" onClick={handleSave} className="bpwin-btn px-4 py-1 font-semibold">
          {t.ok}
        </button>
        <button type="button" onClick={onClose} className="bpwin-btn px-4 py-1">
          {t.cancel}
        </button>
      </div>
    </DialogFrame>
  );
}

export function DiagramPropertiesDialog({
  diagramId,
  onClose,
}: {
  diagramId: DiagramId;
  onClose: () => void;
}) {
  const { store } = useWorkbenchRuntime();
  const locale = useWorkbenchSelector((s) => s.locale);
  const doc = useWorkbenchSelector((s) => s.doc);
  const diag = doc.models[0].diagrams.find((d) => d.id === diagramId);
  const page = doc.presentation.pages[diagramId];

  const [title, setTitle] = useState(diag?.title ?? '');
  const [author, setAuthor] = useState(page?.frame.author ?? '');
  const [usedAt, setUsedAt] = useState(page?.frame.usedAt ?? '');
  const [rev, setRev] = useState(page?.frame.rev ?? '1');
  const [status, setStatus] = useState<KitStatus>(page?.frame.status ?? 'WORKING');
  const [showFrame, setShowFrame] = useState(page?.showFrame ?? true);
  const [frameTemplate, setFrameTemplate] = useState<'kit-ru' | 'kit-en'>(page?.frameTemplate ?? 'kit-ru');

  if (!diag) return null;

  const handleSave = () => {
    store.getState().dispatchCommand({
      kind: 'updateDiagram',
      diagram: diagramId,
      patch: {
        title,
        showFrame,
        frameTemplate,
        frame: { author, usedAt, rev, status },
      },
    });
    onClose();
  };

  return (
    <DialogFrame
      title={locale === 'ru' ? 'Свойства диаграммы и рамки KIT' : 'Diagram & KIT Frame Properties'}
      onClose={onClose}
    >
      <div className="space-y-2">
        <div>
          <label className="block mb-0.5 font-semibold">{CATALOG[locale].common.name}</label>
          <input value={title} onChange={(e) => setTitle(e.target.value)} className="w-full bpwin-sunken px-2 py-1 bg-white" />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block mb-0.5">{locale === 'ru' ? 'Автор' : 'Author'}</label>
            <input value={author} onChange={(e) => setAuthor(e.target.value)} className="w-full bpwin-sunken px-2 py-1 bg-white" />
          </div>
          <div>
            <label className="block mb-0.5">{locale === 'ru' ? 'Используется в (Used At)' : 'Used At'}</label>
            <input value={usedAt} onChange={(e) => setUsedAt(e.target.value)} className="w-full bpwin-sunken px-2 py-1 bg-white" />
          </div>
          <div>
            <label className="block mb-0.5">{locale === 'ru' ? 'Статус KIT' : 'Lifecycle Status'}</label>
            <select value={status} onChange={(e) => setStatus(e.target.value as KitStatus)} className="w-full bpwin-sunken px-2 py-1 bg-white">
              <option value="WORKING">WORKING</option>
              <option value="DRAFT">DRAFT</option>
              <option value="RECOMMENDED">RECOMMENDED</option>
              <option value="PUBLICATION">PUBLICATION</option>
            </select>
          </div>
          <div>
            <label className="block mb-0.5">{locale === 'ru' ? 'Шаблон рамки' : 'Frame Template'}</label>
            <select value={frameTemplate} onChange={(e) => setFrameTemplate(e.target.value as 'kit-ru' | 'kit-en')} className="w-full bpwin-sunken px-2 py-1 bg-white">
              <option value="kit-ru">Р 50.1.028 (RU)</option>
              <option value="kit-en">FIPS 183 KIT (EN)</option>
            </select>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 items-center">
          <div>
            <label className="block mb-0.5">{locale === 'ru' ? 'Ревизия (рамка)' : 'Frame Rev'}</label>
            <input value={rev} onChange={(e) => setRev(e.target.value)} className="w-full bpwin-sunken px-2 py-1 bg-white" />
          </div>
          <label className="flex items-center gap-2 pt-4 cursor-pointer">
            <input type="checkbox" checked={showFrame} onChange={(e) => setShowFrame(e.target.checked)} />
            <span>{locale === 'ru' ? 'Показывать рамку KIT' : 'Show KIT Frame'}</span>
          </label>
        </div>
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

export function ModelPropertiesDialog({ onClose }: { onClose: () => void }) {
  const { store } = useWorkbenchRuntime();
  const locale = useWorkbenchSelector((s) => s.locale);
  const doc = useWorkbenchSelector((s) => s.doc);
  const model = doc.models[0];

  const [title, setTitle] = useState(model.title);
  const [author, setAuthor] = useState(model.author);
  const [purpose, setPurpose] = useState(model.purpose);
  const [viewpoint, setViewpoint] = useState(model.viewpoint);
  const [status, setStatus] = useState<ModelStatus>(model.status ?? 'WORKING');
  const [scope, setScope] = useState(model.scope ?? '');
  const [timeFrame, setTimeFrame] = useState(model.timeFrame ?? '');
  const [source, setSource] = useState(model.source ?? '');

  const handleSave = () => {
    store.getState().dispatchCommand({
      kind: 'updateModelMeta',
      patch: { projectTitle: title, modelTitle: title, author, purpose, viewpoint },
    });
    store.getState().dispatchCommand({
      kind: 'updateModelExtendedMeta',
      patch: { status, scope, timeFrame, source },
    });
    onClose();
  };

  return (
    <DialogFrame
      title={locale === 'ru' ? 'Свойства модели (Model Properties)' : 'Model Properties'}
      onClose={onClose}
      widthClass="w-[540px]"
      testId="dialog-model-props"
    >
      <div className="space-y-2">
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block mb-0.5 font-semibold">{CATALOG[locale].common.name}</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} className="w-full bpwin-sunken px-2 py-1 bg-white" />
          </div>
          <div>
            <label className="block mb-0.5 font-semibold">{locale === 'ru' ? 'Автор' : 'Author'}</label>
            <input value={author} onChange={(e) => setAuthor(e.target.value)} className="w-full bpwin-sunken px-2 py-1 bg-white" />
          </div>
        </div>
        <div>
          <label className="block mb-0.5 font-semibold">{locale === 'ru' ? 'Цель (Purpose)' : 'Purpose'}</label>
          <textarea rows={2} value={purpose} onChange={(e) => setPurpose(e.target.value)} className="w-full bpwin-sunken px-2 py-1 bg-white" />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block mb-0.5 font-semibold">{locale === 'ru' ? 'Точка зрения (Viewpoint)' : 'Viewpoint'}</label>
            <input value={viewpoint} onChange={(e) => setViewpoint(e.target.value)} className="w-full bpwin-sunken px-2 py-1 bg-white" />
          </div>
          <div>
            <label className="block mb-0.5 font-semibold">{locale === 'ru' ? 'Статус модели' : 'Model Status'}</label>
            <select value={status} onChange={(e) => setStatus(e.target.value as ModelStatus)} className="w-full bpwin-sunken px-2 py-1 bg-white">
              <option value="WORKING">WORKING</option>
              <option value="DRAFT">DRAFT</option>
              <option value="RECOMMENDED">RECOMMENDED</option>
              <option value="PUBLICATION">PUBLICATION</option>
            </select>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="block mb-0.5">{locale === 'ru' ? 'Область (Scope)' : 'Scope'}</label>
            <input value={scope} onChange={(e) => setScope(e.target.value)} className="w-full bpwin-sunken px-2 py-1 bg-white" />
          </div>
          <div>
            <label className="block mb-0.5">{locale === 'ru' ? 'Временные рамки' : 'Time Frame'}</label>
            <input value={timeFrame} onChange={(e) => setTimeFrame(e.target.value)} className="w-full bpwin-sunken px-2 py-1 bg-white" />
          </div>
          <div>
            <label className="block mb-0.5">{locale === 'ru' ? 'Источник (Source)' : 'Source'}</label>
            <input value={source} onChange={(e) => setSource(e.target.value)} className="w-full bpwin-sunken px-2 py-1 bg-white" />
          </div>
        </div>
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
