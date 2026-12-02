'use client';

import { useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, GitBranchPlus, Trash2 } from 'lucide-react';
import type { ClockPort, IdGeneratorPort } from '@/core/ports';
import {
  boundaryIdSchema,
  conceptIdSchema,
  deriveDisplayCodes,
  endIdSchema,
  nodeIdSchema,
  relationIdSchema,
  vertexIdSchema,
  type Action,
  type Boundary,
  type BoundaryBinding,
  type Concept,
  type Decomposition,
  type Diagram,
  type DiagramId,
  type EntityId,
  type Endpoint,
  type JunctionOp,
  type KitFields,
  type LifecycleStatus,
  type Node,
  type NodeId,
  type ProcessModel,
  type ProjectDocument,
  type ReferentTarget,
  type Relation,
  type Side,
} from '@/core/schema';
import {
  JUNCTION_OP_LABELS_RU,
  LIFECYCLE_LABELS_RU,
  NOTATION_LABELS_RU,
  SIDE_LABELS_RU,
  WORKBENCH_COPY_RU,
} from '@/i18n/ru';

export interface InspectorPanelProps {
  readonly document: ProjectDocument;
  readonly model: ProcessModel | undefined;
  readonly activeDiagram: Diagram | undefined;
  readonly selectedEntityId: EntityId | null;
  readonly clock: ClockPort;
  readonly ids: IdGeneratorPort;
  readonly titleDraft: string;
  readonly onTitleDraftChange: (v: string) => void;
  readonly onCommitProjectTitle: () => void;
  readonly onDispatch: (action: Action) => boolean;
  readonly onDecompose: (policy: Decomposition['policy']) => void;
  readonly onOpenDiagram: (diagramId: DiagramId) => void;
  readonly onDeleteSelected: () => void;
  readonly onCollapse: () => void;
}

function NameInput({ value, testId, onCommit }: {
  value: string;
  testId: string;
  onCommit: (name: string) => boolean;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      data-testid={testId}
      value={draft ?? value}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => {
        if (draft !== null && draft !== value) onCommit(draft);
        setDraft(null);
      }}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
        if (event.key === 'Escape') setDraft(null);
        if (event.key === 'Enter') {
          event.preventDefault();
          event.currentTarget.blur();
        }
      }}
      className="mt-1 w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600"
    />
  );
}

export function InspectorPanel({
  document,
  model,
  activeDiagram,
  selectedEntityId,
  ids,
  titleDraft,
  onTitleDraftChange,
  onCommitProjectTitle,
  onDispatch,
  onDecompose,
  onOpenDiagram,
  onDeleteSelected,
  onCollapse,
}: InspectorPanelProps) {
  const [branchTargetId, setBranchTargetId] = useState<string>('');
  const [branchTargetSide, setBranchTargetSide] = useState<Side>('left');

  if (!model) return null;

  const codes = deriveDisplayCodes(model);
  const conceptById = new Map(model.dictionary.map((c) => [c.id, c]));

  const selectedNode: Node | null =
    activeDiagram?.nodes.find((n) => n.id === selectedEntityId) ?? null;
  const selectedRelation: Relation | null =
    activeDiagram?.relations.find((r) => r.id === selectedEntityId) ?? null;
  const selectedBoundary: Boundary | null =
    activeDiagram?.boundaries.find((b) => b.id === selectedEntityId) ?? null;
  const selectedConcept: Concept | null =
    model.dictionary.find((c) => c.id === selectedEntityId) ?? null;

  const selectedNodeDecomposition = selectedNode
    ? model.decompositions.find((d) => d.parentNode === selectedNode.id)
    : undefined;
  const parentDec = activeDiagram
    ? model.decompositions.find((d) => d.child === activeDiagram.id)
    : undefined;
  const activePage = activeDiagram ? document.presentation.pages[activeDiagram.id] : undefined;

  const handleTitleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    onCommitProjectTitle();
  };

  const handleMoveNodeOrder = (idx: number, delta: -1 | 1) => {
    if (!activeDiagram) return;
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= activeDiagram.nodes.length) return;
    const order = activeDiagram.nodes.map((n) => n.id);
    const tmp = order[idx]!;
    order[idx] = order[nextIdx]!;
    order[nextIdx] = tmp;
    onDispatch({
      kind: 'updateDiagram',
      diagram: activeDiagram.id,
      nodeOrder: order,
    });
  };

  const handleSplitBranch = (rel: Extract<Relation, { kind: 'segment' }>) => {
    if (!activeDiagram) return;
    const targetNodeId =
      (branchTargetId as NodeId) ||
      activeDiagram.nodes.find((n) => 'node' in rel.to.at && n.id !== rel.to.at.node)?.id ||
      activeDiagram.nodes[0]?.id;
    if (!targetNodeId) return;

    const fromPt =
      'node' in rel.from.at
        ? document.presentation.nodes[rel.from.at.node]?.bounds
        : undefined;
    const midPt = fromPt
      ? { x: Math.round(fromPt.x + fromPt.width + 45), y: Math.round(fromPt.y + 40) }
      : { x: 320, y: 240 };

    const newEndpoint: Endpoint = { node: targetNodeId, side: branchTargetSide };
    onDispatch({
      kind: 'splitSegment',
      diagram: activeDiagram.id,
      segment: rel.id,
      vertexId: vertexIdSchema.parse(ids.nextId('vtx')),
      vertexKind: 'branch',
      vertexAnchor: midPt,
      trunkVertexEndId: endIdSchema.parse(ids.nextId('end')),
      continuationRelationId: relationIdSchema.parse(ids.nextId('rel')),
      continuationVertexEndId: endIdSchema.parse(ids.nextId('end')),
      branchRelationId: relationIdSchema.parse(ids.nextId('rel')),
      branchFromEndId: endIdSchema.parse(ids.nextId('end')),
      branchToEndId: endIdSchema.parse(ids.nextId('end')),
      newEndpoint,
      newConcepts: [],
    });
  };

  const handleResolvePendingBinding = (binding: BoundaryBinding, dec: Decomposition) => {
    if (!activeDiagram || binding.state === 'orphan') return;
    const parentDiagram = model.diagrams.find((d) =>
      d.nodes.some((n) => n.id === dec.parentNode),
    );
    const parentRel = parentDiagram?.relations.find(
      (r) => r.from.id === binding.parent || r.to.id === binding.parent,
    );
    const conceptId =
      parentRel && (parentRel.kind === 'segment' || parentRel.kind === 'dataFlow')
        ? parentRel.concept
        : conceptIdSchema.parse(ids.nextId('con'));

    const side: Side =
      binding.role === 'O' || binding.role === 'out'
        ? 'right'
        : binding.role === 'C'
          ? 'top'
          : binding.role === 'M'
            ? 'bottom'
            : 'left';

    const newBnd: Boundary = {
      id: boundaryIdSchema.parse(ids.nextId('bnd')),
      side,
      order: binding.order,
      concept: conceptId,
      origin: 'generated',
    };

    onDispatch({
      kind: 'reconcileBinding',
      decomposition: dec.id,
      binding: binding.id,
      resolution: {
        mode: 'bind',
        targets: [{ boundary: newBnd.id }],
        newBoundaries: [
          {
            boundary: newBnd,
            anchor:
              side === 'left'
                ? { x: 36, y: 180 }
                : side === 'right'
                  ? { x: 980, y: 180 }
                  : side === 'top'
                    ? { x: 260, y: 112 }
                    : { x: 260, y: 560 },
          },
        ],
      },
    });
  };

  const renderConceptEditor = (concept: Concept) => (
    <div className="space-y-2 rounded border border-[#E2E8F0] bg-[#F8FAFC] p-2">
      <label className="block text-xs text-slate-600">
        Название понятия
        <NameInput
          key={concept.id}
          testId="concept-name-input"
          value={concept.name}
          onCommit={(name) =>
            onDispatch({
              kind: 'updateConcept',
              concept: concept.id,
              name,
            })
          }
        />
      </label>
      <label className="block text-xs text-slate-600">
        Определение (Dictionary)
        <textarea
          data-testid="concept-definition-input"
          rows={2}
          value={concept.definition}
          onChange={(e) =>
            onDispatch({
              kind: 'updateConcept',
              concept: concept.id,
              definition: e.target.value,
            })
          }
          className="mt-1 w-full rounded border border-[#E2E8F0] bg-white px-2 py-1 text-xs text-slate-900"
        />
      </label>
      {concept.kind === 'flow' && model.dictionary.filter((c) => c.kind === 'flow' && c.id !== concept.id).length > 0 && (
        <div className="text-[11px] text-slate-600">
          <div className="mb-1 font-medium">Составные части (parts):</div>
          <div className="max-h-24 space-y-0.5 overflow-y-auto rounded border border-[#E2E8F0] bg-white p-1.5">
            {model.dictionary
              .filter((c) => c.kind === 'flow' && c.id !== concept.id)
              .map((candidate) => {
                const checked = concept.parts.includes(candidate.id);
                return (
                  <label key={candidate.id} className="flex items-center gap-1.5 text-[11px]">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => {
                        const nextParts = checked
                          ? concept.parts.filter((id) => id !== candidate.id)
                          : [...concept.parts, candidate.id];
                        onDispatch({
                          kind: 'updateConcept',
                          concept: concept.id,
                          parts: nextParts,
                        });
                      }}
                    />
                    <span className="truncate">{candidate.name}</span>
                  </label>
                );
              })}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <aside
      data-testid="workbench-inspector"
      aria-label={WORKBENCH_COPY_RU.inspector.title}
      className="flex w-[280px] max-w-full shrink-0 flex-col border-l border-slate-200 bg-white"
    >
      <div className="flex h-8 items-center justify-between border-b border-[#E2E8F0] bg-[#F1F5F9] px-3">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-600">
          {WORKBENCH_COPY_RU.inspector.title}
        </span>
        <button
          type="button"
          onClick={onCollapse}
          aria-label={WORKBENCH_COPY_RU.inspector.collapse}
          className="rounded px-1.5 py-0.5 text-xs text-slate-500 hover:bg-slate-200"
        >
          ×
        </button>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-3 text-sm">
        {/* Selected Entity Editor */}
        {selectedNode && activeDiagram && (
          <section className="space-y-2.5 border-b border-[#E2E8F0] pb-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-[#1D4ED8]">
                {WORKBENCH_COPY_RU.inspector.selectionSection}:{' '}
                {codes.nodeCodes.get(selectedNode.id) ?? selectedNode.kind}
              </h2>
              <button
                type="button"
                data-testid="delete-selected-button"
                onClick={onDeleteSelected}
                className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700 hover:bg-red-100"
              >
                <Trash2 className="h-3 w-3" />
                <span>{WORKBENCH_COPY_RU.inspector.deleteSelected}</span>
              </button>
            </div>

            {(selectedNode.kind === 'activity' ||
              selectedNode.kind === 'process' ||
              selectedNode.kind === 'uow' ||
              selectedNode.kind === 'referent') && (
              <label className="block text-xs text-slate-600">
                Название блока
                <NameInput
                  key={selectedNode.id}
                  testId="node-name-input"
                  value={selectedNode.name}
                  onCommit={(name) =>
                    onDispatch({
                      kind: 'updateNode',
                      diagram: activeDiagram.id,
                      node: selectedNode.id,
                      patch: { name },
                    })
                  }
                />
              </label>
            )}

            {(selectedNode.kind === 'external' || selectedNode.kind === 'store') &&
              (() => {
                const actorConcept = conceptById.get(selectedNode.concept);
                return actorConcept ? renderConceptEditor(actorConcept) : null;
              })()}

            {selectedNode.kind === 'uow' && (
              <>
                <label className="block text-xs text-slate-600">
                  Контекст UOW (нижняя строка IDEF3)
                  <input
                    value={selectedNode.context}
                    onChange={(e) =>
                      onDispatch({
                        kind: 'updateNode',
                        diagram: activeDiagram.id,
                        node: selectedNode.id,
                        patch: { context: e.target.value },
                      })
                    }
                    className="mt-1 w-full rounded border border-[#E2E8F0] px-2 py-1 text-xs"
                  />
                </label>
                <label className="block text-xs text-slate-600">
                  Разработка / Описание (Elaboration)
                  <textarea
                    rows={2}
                    value={selectedNode.elaboration}
                    onChange={(e) =>
                      onDispatch({
                        kind: 'updateNode',
                        diagram: activeDiagram.id,
                        node: selectedNode.id,
                        patch: { elaboration: e.target.value },
                      })
                    }
                    className="mt-1 w-full rounded border border-[#E2E8F0] px-2 py-1 text-xs"
                  />
                </label>
              </>
            )}

            {selectedNode.kind === 'junction' && (
              <div className="space-y-2">
                <label className="block text-xs text-slate-600">
                  Логика перекрёстка
                  <select
                    value={selectedNode.op}
                    onChange={(e) =>
                      onDispatch({
                        kind: 'updateNode',
                        diagram: activeDiagram.id,
                        node: selectedNode.id,
                        patch: { op: e.target.value as JunctionOp },
                      })
                    }
                    className="mt-1 w-full rounded border border-[#E2E8F0] bg-white px-2 py-1 text-xs"
                  >
                    {(Object.keys(JUNCTION_OP_LABELS_RU) as JunctionOp[]).map((op) => (
                      <option key={op} value={op}>
                        {JUNCTION_OP_LABELS_RU[op]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-xs text-slate-600">
                  Назначение
                  <select
                    value={selectedNode.intent}
                    onChange={(e) =>
                      onDispatch({
                        kind: 'updateNode',
                        diagram: activeDiagram.id,
                        node: selectedNode.id,
                        patch: { intent: e.target.value as 'in' | 'out' },
                      })
                    }
                    className="mt-1 w-full rounded border border-[#E2E8F0] bg-white px-2 py-1 text-xs"
                  >
                    <option value="out">Ветвление (fan-out)</option>
                    <option value="in">Слияние (fan-in)</option>
                  </select>
                </label>
              </div>
            )}

            {selectedNode.kind === 'referent' && (
              <label className="block text-xs text-slate-600">
                Ссылка референта
                <select
                  value={
                    'diagram' in selectedNode.target
                      ? `dgm:${selectedNode.target.diagram}`
                      : 'node' in selectedNode.target
                        ? `nod:${selectedNode.target.node}`
                        : ''
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    let target: ReferentTarget;
                    if (val.startsWith('dgm:')) {
                      target = { diagram: val.slice(4) as DiagramId };
                    } else if (val.startsWith('nod:')) {
                      target = { node: nodeIdSchema.parse(val.slice(4)) };
                    } else {
                      target = { unresolved: 'ref_unresolved' };
                    }
                    onDispatch({
                      kind: 'updateNode',
                      diagram: activeDiagram.id,
                      node: selectedNode.id,
                      patch: { target },
                    });
                  }}
                  className="mt-1 w-full rounded border border-[#E2E8F0] bg-white px-2 py-1 text-xs"
                >
                  <option value="">[Не задано / Не разрешено]</option>
                  {model.diagrams.map((d) => (
                    <option key={d.id} value={`dgm:${d.id}`}>
                      Диаграмма {codes.diagramCodes.get(d.id) ?? d.title}: {d.title}
                    </option>
                  ))}
                  {activeDiagram.nodes
                    .filter((n) => n.id !== selectedNode.id)
                    .map((n) => (
                      <option key={n.id} value={`nod:${n.id}`}>
                        Объект {codes.nodeCodes.get(n.id) ?? n.id}
                      </option>
                    ))}
                </select>
              </label>
            )}

            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={document.presentation.nodes[selectedNode.id]?.pinned ?? false}
                onChange={(e) =>
                  onDispatch({
                    kind: 'updateDiagram',
                    diagram: activeDiagram.id,
                    pinNodes: { [selectedNode.id]: e.target.checked },
                  })
                }
              />
              <span>Зафиксировать позицию (pin при автокомпоновке)</span>
            </label>

            {/* Decomposition actions */}
            {(selectedNode.kind === 'activity' ||
              selectedNode.kind === 'process' ||
              selectedNode.kind === 'uow') && (
              <div className="pt-1">
                <div className="mb-1.5 text-[11px] font-medium text-slate-600">
                  {WORKBENCH_COPY_RU.inspector.decomposeSection}
                </div>
                {selectedNodeDecomposition ? (
                  <button
                    type="button"
                    data-testid="open-child-diagram-button"
                    onClick={() => onOpenDiagram(selectedNodeDecomposition.child)}
                    className="w-full rounded bg-[#2563EB] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
                  >
                    {WORKBENCH_COPY_RU.inspector.openChildDiagram} (
                    {codes.diagramCodes.get(selectedNodeDecomposition.child) ?? ''})
                  </button>
                ) : (
                  <div className="grid grid-cols-3 gap-1">
                    {selectedNode.kind === 'activity' && (
                      <>
                        <button
                          type="button"
                          data-testid="decompose-idef0"
                          onClick={() => onDecompose('icom')}
                          className="rounded border border-[#E2E8F0] px-1.5 py-1 text-xs font-medium text-slate-700 hover:border-[#2563EB] hover:text-[#2563EB]"
                        >
                          {WORKBENCH_COPY_RU.inspector.decomposeIdef0}
                        </button>
                        <button
                          type="button"
                          data-testid="decompose-dfd"
                          onClick={() => onDecompose('toDfd')}
                          className="rounded border border-[#E2E8F0] px-1.5 py-1 text-xs font-medium text-slate-700 hover:border-[#2563EB] hover:text-[#2563EB]"
                        >
                          {WORKBENCH_COPY_RU.inspector.decomposeDfd}
                        </button>
                        <button
                          type="button"
                          data-testid="decompose-idef3"
                          onClick={() => onDecompose('toIdef3')}
                          className="rounded border border-[#E2E8F0] px-1.5 py-1 text-xs font-medium text-slate-700 hover:border-[#2563EB] hover:text-[#2563EB]"
                        >
                          {WORKBENCH_COPY_RU.inspector.decomposeIdef3}
                        </button>
                      </>
                    )}
                    {selectedNode.kind === 'process' && (
                      <button
                        type="button"
                        data-testid="decompose-dfd"
                        onClick={() => onDecompose('balance')}
                        className="col-span-3 rounded border border-[#E2E8F0] px-2 py-1 text-xs font-medium text-slate-700 hover:border-[#2563EB]"
                      >
                        Декомпозировать процесс (DFD)
                      </button>
                    )}
                    {selectedNode.kind === 'uow' && (
                      <button
                        type="button"
                        data-testid="decompose-idef3"
                        onClick={() => onDecompose('scenario')}
                        className="col-span-3 rounded border border-[#E2E8F0] px-2 py-1 text-xs font-medium text-slate-700 hover:border-[#2563EB]"
                      >
                        Вложенный сценарий (IDEF3)
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* Selected Relation Editor */}
        {selectedRelation && activeDiagram && (
          <section className="space-y-2.5 border-b border-[#E2E8F0] pb-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-[#1D4ED8]">
                Связь / Стрелка
              </h2>
              <button
                type="button"
                data-testid="delete-selected-button"
                onClick={onDeleteSelected}
                className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700 hover:bg-red-100"
              >
                <Trash2 className="h-3 w-3" />
                <span>{WORKBENCH_COPY_RU.inspector.deleteSelected}</span>
              </button>
            </div>

            {(selectedRelation.kind === 'segment' || selectedRelation.kind === 'dataFlow') ? (
              (() => {
                const flowConcept = conceptById.get(selectedRelation.concept);
                return (
                  <>
                    {flowConcept && renderConceptEditor(flowConcept)}
                    {('node' in selectedRelation.from.at || 'node' in selectedRelation.to.at) && (
                      <div className="space-y-1 text-xs">
                        {'node' in selectedRelation.from.at && (
                          <label className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              data-testid="tunnel-below-from-toggle"
                              checked={Boolean(selectedRelation.from.tunnelBelow)}
                              onChange={(e) =>
                                onDispatch({
                                  kind: 'setTunnel',
                                  diagram: activeDiagram.id,
                                  target: {
                                    end: selectedRelation.from.id,
                                    tunnelBelow: e.target.checked,
                                  },
                                })
                              }
                            />
                            <span>Туннель снизу (начало стрелки)</span>
                          </label>
                        )}
                        {'node' in selectedRelation.to.at && (
                          <label className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              data-testid="tunnel-below-to-toggle"
                              checked={Boolean(selectedRelation.to.tunnelBelow)}
                              onChange={(e) =>
                                onDispatch({
                                  kind: 'setTunnel',
                                  diagram: activeDiagram.id,
                                  target: {
                                    end: selectedRelation.to.id,
                                    tunnelBelow: e.target.checked,
                                  },
                                })
                              }
                            />
                            <span>Туннель снизу (остриё стрелки)</span>
                          </label>
                        )}
                      </div>
                    )}

                    {selectedRelation.kind === 'segment' && activeDiagram.nodes.length >= 2 && (
                      <div className="space-y-1.5 rounded border border-[#E2E8F0] p-2 text-xs">
                        <div className="font-medium text-slate-700">Разветвить сегмент (Branch)</div>
                        <div className="grid grid-cols-2 gap-1">
                          <select
                            value={branchTargetId}
                            onChange={(e) => setBranchTargetId(e.target.value)}
                            className="rounded border border-[#E2E8F0] bg-white px-1.5 py-1 text-xs"
                          >
                            {activeDiagram.nodes.map((n) => (
                              <option key={n.id} value={n.id}>
                                {codes.nodeCodes.get(n.id) ?? n.id}
                              </option>
                            ))}
                          </select>
                          <select
                            value={branchTargetSide}
                            onChange={(e) => setBranchTargetSide(e.target.value as Side)}
                            className="rounded border border-[#E2E8F0] bg-white px-1.5 py-1 text-xs"
                          >
                            <option value="left">Вход (I)</option>
                            <option value="top">Упр. (C)</option>
                            <option value="bottom">Мех. (M)</option>
                          </select>
                        </div>
                        <button
                          type="button"
                          data-testid="split-segment-button"
                          onClick={() => handleSplitBranch(selectedRelation)}
                          className="inline-flex w-full items-center justify-center gap-1 rounded bg-slate-800 px-2 py-1 text-xs font-medium text-white hover:bg-slate-900"
                        >
                          <GitBranchPlus className="h-3.5 w-3.5" />
                          <span>Создать ответвление</span>
                        </button>
                      </div>
                    )}
                  </>
                );
              })()
            ) : (
              <div className="space-y-2 text-xs">
                <label className="block text-slate-600">
                  Подпись связи IDEF3
                  <NameInput
                    key={selectedRelation.id}
                    testId="relation-name-input"
                    value={selectedRelation.label}
                    onCommit={(label) =>
                      onDispatch({
                        kind: 'updateRelation',
                        diagram: activeDiagram.id,
                        relation: selectedRelation.id,
                        label,
                      })
                    }
                  />
                </label>
                <label className="block text-slate-600">
                  Тип связи IDEF3
                  <select
                    value={selectedRelation.kind}
                    onChange={(e) =>
                      onDispatch({
                        kind: 'updateRelation',
                        diagram: activeDiagram.id,
                        relation: selectedRelation.id,
                        nextKind: e.target.value as 'precedence' | 'relational' | 'objectFlow',
                      })
                    }
                    className="mt-1 w-full rounded border border-[#E2E8F0] bg-white px-2 py-1 text-xs"
                  >
                    <option value="precedence">Предшествование (сплошная)</option>
                    <option value="objectFlow">Объектный поток (двойная стрелка)</option>
                    <option value="relational">Связь отношений (пунктир)</option>
                  </select>
                </label>
              </div>
            )}
          </section>
        )}

        {/* Selected Boundary Editor */}
        {selectedBoundary && activeDiagram && (
          <section className="space-y-2.5 border-b border-[#E2E8F0] pb-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-[#1D4ED8]">
                Граничная стрелка ({codes.icomLabels.get(selectedBoundary.id) ?? selectedBoundary.side})
              </h2>
              <button
                type="button"
                data-testid="delete-selected-button"
                onClick={onDeleteSelected}
                className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700 hover:bg-red-100"
              >
                <Trash2 className="h-3 w-3" />
                <span>{WORKBENCH_COPY_RU.inspector.deleteSelected}</span>
              </button>
            </div>
            {(() => {
              const bConcept = conceptById.get(selectedBoundary.concept);
              return bConcept ? renderConceptEditor(bConcept) : null;
            })()}
            <label className="block text-xs text-slate-600">
              Грань страницы
              <select
                value={selectedBoundary.side}
                onChange={(e) =>
                  onDispatch({
                    kind: 'updateBoundary',
                    diagram: activeDiagram.id,
                    boundary: selectedBoundary.id,
                    side: e.target.value as Side,
                  })
                }
                className="mt-1 w-full rounded border border-[#E2E8F0] bg-white px-2 py-1 text-xs"
              >
                {(Object.keys(SIDE_LABELS_RU) as Side[]).map((s) => (
                  <option key={s} value={s}>
                    {SIDE_LABELS_RU[s]}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                data-testid="tunnel-above-toggle"
                checked={Boolean(selectedBoundary.tunnelAbove)}
                onChange={(e) =>
                  onDispatch({
                    kind: 'setTunnel',
                    diagram: activeDiagram.id,
                    target: {
                      boundary: selectedBoundary.id,
                      tunnelAbove: e.target.checked,
                    },
                  })
                }
              />
              <span>Туннель сверху (разрешить без родителя)</span>
            </label>
          </section>
        )}

        {/* Selected Dictionary Concept */}
        {!selectedNode && !selectedRelation && !selectedBoundary && selectedConcept && (
          <section className="space-y-2 border-b border-[#E2E8F0] pb-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-[#1D4ED8]">
                Понятие словаря
              </h2>
              <button
                type="button"
                data-testid="delete-concept-button"
                onClick={() =>
                  onDispatch({ kind: 'deleteConcept', concept: selectedConcept.id })
                }
                className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2 py-0.5 text-xs text-red-700 hover:bg-red-100"
              >
                <Trash2 className="h-3 w-3" />
                <span>Удалить</span>
              </button>
            </div>
            {renderConceptEditor(selectedConcept)}
          </section>
        )}

        {/* Pending / Orphan Bindings Reconciliation for current child diagram */}
        {parentDec && parentDec.bindings.some((b) => b.state === 'pending' || b.state === 'orphan') && (
          <section className="space-y-2 border-b border-[#E2E8F0] pb-3">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-amber-700">
              {WORKBENCH_COPY_RU.inspector.bindingsSection}
            </h2>
            <ul className="space-y-1.5 text-xs">
              {parentDec.bindings
                .filter((b) => b.state === 'pending' || b.state === 'orphan')
                .map((b) => (
                  <li
                    key={b.id}
                    className="rounded border border-amber-200 bg-amber-50/70 p-2 text-slate-800"
                  >
                    <div className="font-mono text-[11px] font-semibold">
                      {b.state === 'pending' ? 'Ожидает сопоставления' : 'Потеряна связь (orphan)'} ·{' '}
                      {b.role}
                      {b.order}
                    </div>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {b.state === 'pending' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleResolvePendingBinding(b, parentDec)}
                            className="rounded bg-[#2563EB] px-1.5 py-0.5 text-[11px] text-white"
                          >
                            Создать границу
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onDispatch({
                                kind: 'reconcileBinding',
                                decomposition: parentDec.id,
                                binding: b.id,
                                resolution: { mode: 'exclude', reason: 'Исключено автором' },
                              })
                            }
                            className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[11px]"
                          >
                            Исключить
                          </button>
                        </>
                      )}
                      {b.state === 'orphan' && (
                        <button
                          type="button"
                          onClick={() =>
                            onDispatch({
                              kind: 'reconcileBinding',
                              decomposition: parentDec.id,
                              binding: b.id,
                              resolution: { mode: 'clearOrphan' },
                            })
                          }
                          className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[11px]"
                        >
                          Снять пометку
                        </button>
                      )}
                    </div>
                  </li>
                ))}
            </ul>
          </section>
        )}

        {/* Active Diagram Properties + Node Order Reordering */}
        {activeDiagram && (
          <section className="space-y-2 border-b border-[#E2E8F0] pb-3">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              {WORKBENCH_COPY_RU.inspector.diagramSection}
            </h2>
            <div className="space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">{WORKBENCH_COPY_RU.inspector.diagramCodeLabel}</span>
                <span className="font-mono font-semibold text-slate-800">
                  {codes.diagramCodes.get(activeDiagram.id) ?? 'A-0'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">
                  {WORKBENCH_COPY_RU.inspector.diagramNotationLabel}
                </span>
                <span className="font-medium text-slate-800">
                  {NOTATION_LABELS_RU[activeDiagram.notation]}
                </span>
              </div>
            </div>

            {activeDiagram.nodes.length > 1 && (
              <div className="space-y-1 pt-1">
                <div className="text-[11px] font-medium text-slate-500">
                  Порядок нумерации блоков:
                </div>
                <ul className="space-y-1">
                  {activeDiagram.nodes.map((n, idx) => (
                    <li
                      key={n.id}
                      className="flex items-center justify-between gap-1 rounded border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-0.5 text-[11px]"
                    >
                      <span className="truncate font-mono">
                        {codes.nodeCodes.get(n.id)} ·{' '}
                        {n.kind === 'external' || n.kind === 'store'
                          ? (conceptById.get(n.concept)?.name ?? n.concept)
                          : n.kind === 'junction'
                            ? n.op
                            : n.kind === 'activity' ||
                                n.kind === 'process' ||
                                n.kind === 'uow' ||
                                n.kind === 'referent'
                              ? n.name
                              : ''}
                      </span>
                      <span className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMoveNodeOrder(idx, -1)}
                          aria-label="Переместить вверх"
                          className="rounded p-0.5 hover:bg-slate-200 disabled:opacity-30"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === activeDiagram.nodes.length - 1}
                          onClick={() => handleMoveNodeOrder(idx, 1)}
                          aria-label="Переместить вниз"
                          className="rounded p-0.5 hover:bg-slate-200 disabled:opacity-30"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}

        {/* Model & Project Properties */}
        <section className="space-y-2.5 border-b border-[#E2E8F0] pb-3">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            {WORKBENCH_COPY_RU.inspector.projectSection}
          </h2>
          <form onSubmit={handleTitleSubmit}>
            <label className="block text-xs text-slate-600">
              {WORKBENCH_COPY_RU.inspector.projectTitleLabel}
              <input
                data-testid="project-title-input"
                value={titleDraft}
                onChange={(e) => onTitleDraftChange(e.target.value)}
                onBlur={onCommitProjectTitle}
                className="mt-1 w-full rounded border border-[#E2E8F0] bg-[#FFFFFF] px-2 py-1 text-xs text-slate-900 focus:border-[#2563EB] focus:outline-none"
              />
            </label>
          </form>

          <label className="block text-xs text-slate-600">
            {WORKBENCH_COPY_RU.inspector.projectAuthorLabel}
            <input
              value={model.author}
              onChange={(e) => onDispatch({ kind: 'updateModelMeta', author: e.target.value })}
              className="mt-1 w-full rounded border border-[#E2E8F0] px-2 py-1 text-xs"
            />
          </label>

          <label className="block text-xs text-slate-600">
            {WORKBENCH_COPY_RU.inspector.purposeLabel}
            <textarea
              rows={2}
              value={model.purpose}
              onChange={(e) => onDispatch({ kind: 'updateModelMeta', purpose: e.target.value })}
              className="mt-1 w-full rounded border border-[#E2E8F0] px-2 py-1 text-xs"
            />
          </label>

          <label className="block text-xs text-slate-600">
            {WORKBENCH_COPY_RU.inspector.viewpointLabel}
            <input
              value={model.viewpoint}
              onChange={(e) => onDispatch({ kind: 'updateModelMeta', viewpoint: e.target.value })}
              className="mt-1 w-full rounded border border-[#E2E8F0] px-2 py-1 text-xs"
            />
          </label>

          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-500">{WORKBENCH_COPY_RU.inspector.revisionLabel}</span>
            <span data-testid="inspector-revision" className="font-mono font-semibold text-slate-900">
              {document.revision}
            </span>
          </div>
        </section>

        {/* KIT Frame Fields */}
        {activeDiagram && activePage && (
          <section className="space-y-2 text-xs">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              {WORKBENCH_COPY_RU.inspector.kitSection}
            </h2>
            <label className="block text-slate-600">
              {WORKBENCH_COPY_RU.inspector.lifecycleLabel}
              <select
                value={activePage.frame.lifecycleStatus}
                onChange={(e) =>
                  onDispatch({
                    kind: 'updateDiagram',
                    diagram: activeDiagram.id,
                    frame: { lifecycleStatus: e.target.value as LifecycleStatus },
                  })
                }
                className="mt-1 w-full rounded border border-[#E2E8F0] bg-white px-2 py-1 text-xs"
              >
                {(Object.keys(LIFECYCLE_LABELS_RU) as LifecycleStatus[]).map((st) => (
                  <option key={st} value={st}>
                    {LIFECYCLE_LABELS_RU[st]}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              <label className="block text-slate-600">
                {WORKBENCH_COPY_RU.inspector.usedAtLabel}
                <input
                  value={activePage.frame.usedAt}
                  onChange={(e) =>
                    onDispatch({
                      kind: 'updateDiagram',
                      diagram: activeDiagram.id,
                      frame: { usedAt: e.target.value },
                    })
                  }
                  className="mt-1 w-full rounded border border-[#E2E8F0] px-2 py-1 text-xs"
                />
              </label>
              <label className="block text-slate-600">
                Шаблон рамки
                <select
                  value={activePage.frame.template}
                  onChange={(e) =>
                    onDispatch({
                      kind: 'updateDiagram',
                      diagram: activeDiagram.id,
                      frame: { template: e.target.value as KitFields['template'] },
                    })
                  }
                  className="mt-1 w-full rounded border border-[#E2E8F0] bg-white px-2 py-1 text-xs"
                >
                  <option value="ru">Русский ГОСТ/KIT</option>
                  <option value="kit-en">Классический KIT EN</option>
                </select>
              </label>
            </div>
          </section>
        )}
      </div>
    </aside>
  );
}
