'use client';

import { useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, GitBranchPlus, Trash2 } from 'lucide-react';
import {
  KIT_DEFAULT_PAGE,
  KIT_SIDE_ANCHOR_INSET,
  KIT_WORK_BOTTOM_PAD,
  KIT_WORK_TOP,
} from '@/core/layout/kit-frame';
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
  type BoundaryId,
  type Concept,
  type ConceptId,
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
  type Target,
  type VertexId,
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
  readonly readOnly: boolean;
  readonly clock: ClockPort;
  readonly ids: IdGeneratorPort;
  readonly titleDraft: string;
  readonly onTitleDraftChange: (v: string) => void;
  readonly onCommitProjectTitle: () => void;
  readonly onDispatch: (action: Action) => boolean;
  readonly onDecompose: (policy: Decomposition['policy']) => void;
  readonly onReplaceDecomposition: (dec: Decomposition, policy: Decomposition['policy']) => void;
  readonly onDeleteDecomposition: (dec: Decomposition) => void;
  readonly onOpenDiagram: (diagramId: DiagramId) => void;
  readonly onDeleteSelected: () => void;
  readonly onCollapse: () => void;
}

function CommitInput({ value, testId, disabled, onCommit }: {
  value: string;
  testId?: string;
  disabled?: boolean;
  onCommit: (next: string) => boolean | void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      data-testid={testId}
      disabled={disabled}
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
      className="mt-1 w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600 disabled:bg-slate-50 disabled:text-slate-500"
    />
  );
}

function CommitTextarea({ value, testId, rows = 2, disabled, onCommit }: {
  value: string;
  testId?: string;
  rows?: number;
  disabled?: boolean;
  onCommit: (next: string) => boolean | void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <textarea
      data-testid={testId}
      rows={rows}
      disabled={disabled}
      value={draft ?? value}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => {
        if (draft !== null && draft !== value) onCommit(draft);
        setDraft(null);
      }}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
        if (event.key === 'Escape') setDraft(null);
        if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
          event.preventDefault();
          event.currentTarget.blur();
        }
      }}
      className="mt-1 w-full rounded border border-[#E2E8F0] bg-white px-2 py-1 text-xs text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600 disabled:bg-slate-50 disabled:text-slate-500"
    />
  );
}

export function InspectorPanel({
  document,
  model,
  activeDiagram,
  selectedEntityId,
  readOnly,
  ids,
  titleDraft,
  onTitleDraftChange,
  onCommitProjectTitle,
  onDispatch,
  onDecompose,
  onReplaceDecomposition,
  onDeleteDecomposition,
  onOpenDiagram,
  onDeleteSelected,
  onCollapse,
}: InspectorPanelProps) {
  const [branchTargetKey, setBranchTargetKey] = useState<string>('');
  const [branchTargetSide, setBranchTargetSide] = useState<Side>('left');
  const [branchVertexKind, setBranchVertexKind] = useState<'branch' | 'join'>('branch');
  const [confirmAction, setConfirmAction] = useState<
    | null
    | { readonly kind: 'deleteDec' }
    | { readonly kind: 'replaceDec'; readonly policy: Decomposition['policy'] }
  >(null);
  const [bindingTargetSelection, setBindingTargetSelection] = useState<Record<string, string>>({});
  const [bindingExcludeReason, setBindingExcludeReason] = useState<Record<string, string>>({});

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
    const defaultNode =
      activeDiagram.nodes.find((n) => 'node' in rel.to.at && n.id !== rel.to.at.node) ??
      activeDiagram.nodes[0];
    const effectiveKey =
      branchTargetKey || (defaultNode ? `nod:${defaultNode.id}` : activeDiagram.boundaries[0] ? `bnd:${activeDiagram.boundaries[0].id}` : '');
    if (!effectiveKey) return;

    let newEndpoint: Endpoint;
    if (effectiveKey.startsWith('bnd:')) {
      newEndpoint = { boundary: effectiveKey.slice(4) as BoundaryId };
    } else {
      newEndpoint = { node: effectiveKey.slice(4) as NodeId, side: branchTargetSide };
    }

    const fromPt =
      'node' in rel.from.at
        ? document.presentation.nodes[rel.from.at.node]?.bounds
        : undefined;
    const midPt = fromPt
      ? { x: Math.round(fromPt.x + fromPt.width + 45), y: Math.round(fromPt.y + 40) }
      : { x: 320, y: 240 };

    onDispatch({
      kind: 'splitSegment',
      diagram: activeDiagram.id,
      segment: rel.id,
      vertexId: vertexIdSchema.parse(ids.nextId('vtx')),
      vertexKind: branchVertexKind,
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

  const resolveBindingConceptLabel = (binding: BoundaryBinding, dec: Decomposition): string => {
    if (binding.state === 'orphan') return binding.formerEnd;
    const parentDiagram = model.diagrams.find((d) =>
      d.nodes.some((n) => n.id === dec.parentNode),
    );
    const parentRel = parentDiagram?.relations.find(
      (r) => r.from.id === binding.parent || r.to.id === binding.parent,
    );
    if (parentRel && (parentRel.kind === 'segment' || parentRel.kind === 'dataFlow')) {
      return conceptById.get(parentRel.concept)?.name ?? '';
    }
    return '';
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

    const sameSideCount = activeDiagram.boundaries.filter((b) => b.side === side).length;
    const pageBounds = activePage?.bounds ?? KIT_DEFAULT_PAGE;
    const staggeredAnchor =
      side === 'left'
        ? {
            x: KIT_SIDE_ANCHOR_INSET,
            y: Math.min(pageBounds.height - KIT_WORK_BOTTOM_PAD - 12, KIT_WORK_TOP + 36 + sameSideCount * 64),
          }
        : side === 'right'
          ? {
              x: pageBounds.width - KIT_SIDE_ANCHOR_INSET,
              y: Math.min(pageBounds.height - KIT_WORK_BOTTOM_PAD - 12, KIT_WORK_TOP + 36 + sameSideCount * 64),
            }
          : side === 'top'
            ? { x: Math.min(pageBounds.width - 72, 140 + sameSideCount * 110), y: KIT_WORK_TOP + 12 }
            : { x: Math.min(pageBounds.width - 72, 140 + sameSideCount * 110), y: pageBounds.height - KIT_WORK_BOTTOM_PAD };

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
        newBoundaries: [{ boundary: newBnd, anchor: staggeredAnchor }],
      },
    });
  };

  const renderConceptAssignSelect = (
    kind: Concept['kind'],
    currentConceptId: ConceptId,
    onSelect: (nextConceptId: ConceptId) => void,
  ) => {
    const candidates = model.dictionary.filter((c) => c.kind === kind);
    if (candidates.length <= 1) return null;
    return (
      <label className="block text-xs text-slate-600">
        Понятие из словаря
        <select
          data-testid="assign-existing-concept-select"
          disabled={readOnly}
          value={currentConceptId}
          onChange={(e) => onSelect(e.target.value as ConceptId)}
          className="mt-1 w-full rounded border border-[#E2E8F0] bg-white px-2 py-1 text-xs disabled:bg-slate-50"
        >
          {candidates.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
    );
  };

  const renderConceptEditor = (concept: Concept) => (
    <div className="space-y-2 rounded border border-[#E2E8F0] bg-[#F8FAFC] p-2">
      <label className="block text-xs text-slate-600">
        Название понятия
        <CommitInput
          key={concept.id}
          testId="concept-name-input"
          disabled={readOnly}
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
        <CommitTextarea
          key={`${concept.id}-def`}
          testId="concept-definition-input"
          disabled={readOnly}
          rows={2}
          value={concept.definition}
          onCommit={(definition) =>
            onDispatch({
              kind: 'updateConcept',
              concept: concept.id,
              definition,
            })
          }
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
                      disabled={readOnly}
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
                disabled={readOnly}
                onClick={onDeleteSelected}
                className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-45"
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
                <CommitInput
                  key={selectedNode.id}
                  testId="node-name-input"
                  disabled={readOnly}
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
                return (
                  <div className="space-y-2">
                    {renderConceptAssignSelect(selectedNode.kind, selectedNode.concept, (concept) =>
                      onDispatch({
                        kind: 'updateNode',
                        diagram: activeDiagram.id,
                        node: selectedNode.id,
                        patch: { concept },
                      }),
                    )}
                    {actorConcept && renderConceptEditor(actorConcept)}
                  </div>
                );
              })()}

            {selectedNode.kind === 'uow' && (
              <>
                <label className="block text-xs text-slate-600">
                  Контекст UOW (нижняя строка IDEF3)
                  <CommitInput
                    key={`${selectedNode.id}-ctx`}
                    disabled={readOnly}
                    value={selectedNode.context}
                    onCommit={(context) =>
                      onDispatch({
                        kind: 'updateNode',
                        diagram: activeDiagram.id,
                        node: selectedNode.id,
                        patch: { context },
                      })
                    }
                  />
                </label>
                <label className="block text-xs text-slate-600">
                  Разработка / Описание (Elaboration)
                  <CommitTextarea
                    key={`${selectedNode.id}-elab`}
                    rows={2}
                    disabled={readOnly}
                    value={selectedNode.elaboration}
                    onCommit={(elaboration) =>
                      onDispatch({
                        kind: 'updateNode',
                        diagram: activeDiagram.id,
                        node: selectedNode.id,
                        patch: { elaboration },
                      })
                    }
                  />
                </label>
              </>
            )}

            {selectedNode.kind === 'junction' && (
              <div className="space-y-2">
                <label className="block text-xs text-slate-600">
                  Логика перекрёстка
                  <select
                    disabled={readOnly}
                    value={selectedNode.op}
                    onChange={(e) =>
                      onDispatch({
                        kind: 'updateNode',
                        diagram: activeDiagram.id,
                        node: selectedNode.id,
                        patch: { op: e.target.value as JunctionOp },
                      })
                    }
                    className="mt-1 w-full rounded border border-[#E2E8F0] bg-white px-2 py-1 text-xs disabled:bg-slate-50"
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
                    disabled={readOnly}
                    value={selectedNode.intent}
                    onChange={(e) =>
                      onDispatch({
                        kind: 'updateNode',
                        diagram: activeDiagram.id,
                        node: selectedNode.id,
                        patch: { intent: e.target.value as 'in' | 'out' },
                      })
                    }
                    className="mt-1 w-full rounded border border-[#E2E8F0] bg-white px-2 py-1 text-xs disabled:bg-slate-50"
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
                  disabled={readOnly}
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
                  {model.diagrams.flatMap((d) => {
                    const dCode = codes.diagramCodes.get(d.id) ?? d.notation;
                    return d.nodes
                      .filter((n) => n.id !== selectedNode.id)
                      .map((n) => (
                        <option key={n.id} value={`nod:${n.id}`}>
                          [{dCode}] Объект {codes.nodeCodes.get(n.id) ?? n.id}
                        </option>
                      ));
                  })}
                </select>
              </label>
            )}

            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                disabled={readOnly}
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
                  <div className="space-y-1.5">
                    <button
                      type="button"
                      data-testid="open-child-diagram-button"
                      onClick={() => onOpenDiagram(selectedNodeDecomposition.child)}
                      className="w-full rounded bg-[#2563EB] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
                    >
                      {WORKBENCH_COPY_RU.inspector.openChildDiagram} (
                      {codes.diagramCodes.get(selectedNodeDecomposition.child) ?? ''})
                    </button>
                    {!readOnly && (
                      <div className="space-y-1.5 rounded border border-slate-200 bg-slate-50 p-2 text-[11px]">
                        {selectedNode.kind === 'activity' && (
                          <div className="flex flex-wrap items-center gap-1">
                            <span className="w-full text-slate-500">
                              {WORKBENCH_COPY_RU.inspector.replaceDecomposition}:
                            </span>
                            {(['icom', 'toDfd', 'toIdef3'] as const)
                              .filter((p) => p !== selectedNodeDecomposition.policy)
                              .map((p) => (
                                <button
                                  key={p}
                                  type="button"
                                  data-testid={`replace-dec-${p}`}
                                  onClick={() => setConfirmAction({ kind: 'replaceDec', policy: p })}
                                  className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-medium text-slate-700 hover:border-[#2563EB] hover:text-[#2563EB]"
                                >
                                  {p === 'icom' ? 'IDEF0' : p === 'toDfd' ? 'DFD' : 'IDEF3'}
                                </button>
                              ))}
                          </div>
                        )}
                        <button
                          type="button"
                          data-testid="delete-decomposition-button"
                          onClick={() => setConfirmAction({ kind: 'deleteDec' })}
                          className="w-full rounded border border-red-200 bg-red-50 px-2 py-1 text-left font-medium text-red-700 hover:bg-red-100"
                        >
                          {WORKBENCH_COPY_RU.inspector.deleteDecomposition}
                        </button>
                        {confirmAction && (
                          <div className="space-y-1.5 rounded border border-amber-300 bg-amber-50 p-2 text-amber-950">
                            <p>
                              {confirmAction.kind === 'deleteDec'
                                ? WORKBENCH_COPY_RU.inspector.confirmDeleteDecomposition
                                : WORKBENCH_COPY_RU.inspector.confirmReplaceDecomposition}
                            </p>
                            <div className="flex gap-1">
                              <button
                                type="button"
                                data-testid="confirm-decomposition-action"
                                onClick={() => {
                                  const act = confirmAction;
                                  setConfirmAction(null);
                                  if (act.kind === 'deleteDec') {
                                    onDeleteDecomposition(selectedNodeDecomposition);
                                  } else {
                                    onReplaceDecomposition(selectedNodeDecomposition, act.policy);
                                  }
                                }}
                                className="rounded bg-red-600 px-2 py-0.5 font-medium text-white hover:bg-red-700"
                              >
                                Подтвердить
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmAction(null)}
                                className="rounded border border-slate-300 bg-white px-2 py-0.5 text-slate-700"
                              >
                                Отмена
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-1">
                    {selectedNode.kind === 'activity' && (
                      <>
                        <button
                          type="button"
                          data-testid="decompose-idef0"
                          disabled={readOnly}
                          onClick={() => onDecompose('icom')}
                          className="rounded border border-[#E2E8F0] px-1.5 py-1 text-xs font-medium text-slate-700 hover:border-[#2563EB] hover:text-[#2563EB] disabled:opacity-45"
                        >
                          {WORKBENCH_COPY_RU.inspector.decomposeIdef0}
                        </button>
                        <button
                          type="button"
                          data-testid="decompose-dfd"
                          disabled={readOnly}
                          onClick={() => onDecompose('toDfd')}
                          className="rounded border border-[#E2E8F0] px-1.5 py-1 text-xs font-medium text-slate-700 hover:border-[#2563EB] hover:text-[#2563EB] disabled:opacity-45"
                        >
                          {WORKBENCH_COPY_RU.inspector.decomposeDfd}
                        </button>
                        <button
                          type="button"
                          data-testid="decompose-idef3"
                          disabled={readOnly}
                          onClick={() => onDecompose('toIdef3')}
                          className="rounded border border-[#E2E8F0] px-1.5 py-1 text-xs font-medium text-slate-700 hover:border-[#2563EB] hover:text-[#2563EB] disabled:opacity-45"
                        >
                          {WORKBENCH_COPY_RU.inspector.decomposeIdef3}
                        </button>
                      </>
                    )}
                    {selectedNode.kind === 'process' && (
                      <button
                        type="button"
                        data-testid="decompose-dfd"
                        disabled={readOnly}
                        onClick={() => onDecompose('balance')}
                        className="col-span-3 rounded border border-[#E2E8F0] px-2 py-1 text-xs font-medium text-slate-700 hover:border-[#2563EB] disabled:opacity-45"
                      >
                        Декомпозировать процесс (DFD)
                      </button>
                    )}
                    {selectedNode.kind === 'uow' && (
                      <button
                        type="button"
                        data-testid="decompose-idef3"
                        disabled={readOnly}
                        onClick={() => onDecompose('scenario')}
                        className="col-span-3 rounded border border-[#E2E8F0] px-2 py-1 text-xs font-medium text-slate-700 hover:border-[#2563EB] disabled:opacity-45"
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
                disabled={readOnly}
                onClick={onDeleteSelected}
                className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-45"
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
                    {renderConceptAssignSelect('flow', selectedRelation.concept, (concept) =>
                      onDispatch({
                        kind: 'updateRelation',
                        diagram: activeDiagram.id,
                        relation: selectedRelation.id,
                        concept,
                      }),
                    )}
                    {flowConcept && renderConceptEditor(flowConcept)}
                    {('node' in selectedRelation.from.at || 'node' in selectedRelation.to.at) && (
                      <div className="space-y-1 text-xs">
                        {'node' in selectedRelation.from.at && (
                          <label className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              disabled={readOnly}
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
                              disabled={readOnly}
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

                    {selectedRelation.kind === 'segment' &&
                      (activeDiagram.nodes.length >= 2 || activeDiagram.boundaries.length >= 1) && (() => {
                        const defaultNode =
                          activeDiagram.nodes.find((n) => 'node' in selectedRelation.to.at && n.id !== selectedRelation.to.at.node) ??
                          activeDiagram.nodes[0];
                        const effectiveTargetKey =
                          branchTargetKey ||
                          (defaultNode
                            ? `nod:${defaultNode.id}`
                            : activeDiagram.boundaries[0]
                              ? `bnd:${activeDiagram.boundaries[0].id}`
                              : '');
                        return (
                          <div className="space-y-1.5 rounded border border-[#E2E8F0] p-2 text-xs">
                            <div className="font-medium text-slate-700">Ветвление / слияние (Branch & Join)</div>
                            <select
                              disabled={readOnly}
                              data-testid="split-kind-select"
                              value={branchVertexKind}
                              onChange={(e) => setBranchVertexKind(e.target.value as 'branch' | 'join')}
                              className="w-full rounded border border-[#E2E8F0] bg-white px-1.5 py-1 text-xs disabled:bg-slate-50"
                            >
                              <option value="branch">Разветвить (Branch)</option>
                              <option value="join">Объединить (Join)</option>
                            </select>
                            <div className="grid grid-cols-2 gap-1">
                              <select
                                disabled={readOnly}
                                data-testid="split-target-select"
                                value={effectiveTargetKey}
                                onChange={(e) => setBranchTargetKey(e.target.value)}
                                className="rounded border border-[#E2E8F0] bg-white px-1.5 py-1 text-xs disabled:bg-slate-50"
                              >
                                {activeDiagram.nodes.map((n) => (
                                  <option key={n.id} value={`nod:${n.id}`}>
                                    {codes.nodeCodes.get(n.id) ?? n.id}
                                  </option>
                                ))}
                                {activeDiagram.boundaries.map((b) => (
                                  <option key={b.id} value={`bnd:${b.id}`}>
                                    Граница {codes.icomLabels.get(b.id) ?? b.side}
                                  </option>
                                ))}
                              </select>
                              {!effectiveTargetKey.startsWith('bnd:') && (
                                <select
                                  disabled={readOnly}
                                  data-testid="split-side-select"
                                  value={branchTargetSide}
                                  onChange={(e) => setBranchTargetSide(e.target.value as Side)}
                                  className="rounded border border-[#E2E8F0] bg-white px-1.5 py-1 text-xs disabled:bg-slate-50"
                                >
                                  <option value="left">Вход (I)</option>
                                  <option value="top">Упр. (C)</option>
                                  <option value="right">Выход (O)</option>
                                  <option value="bottom">Мех. (M)</option>
                                </select>
                              )}
                            </div>
                            <button
                              type="button"
                              disabled={readOnly}
                              data-testid="split-segment-button"
                              onClick={() => handleSplitBranch(selectedRelation)}
                              className="inline-flex w-full items-center justify-center gap-1 rounded bg-slate-800 px-2 py-1 text-xs font-medium text-white hover:bg-slate-900 disabled:opacity-45"
                            >
                              <GitBranchPlus className="h-3.5 w-3.5" />
                              <span>{branchVertexKind === 'branch' ? 'Создать ответвление' : 'Создать слияние'}</span>
                            </button>
                          </div>
                        );
                      })()}
                  </>
                );
              })()
            ) : (
              <div className="space-y-2 text-xs">
                <label className="block text-slate-600">
                  Подпись связи IDEF3
                  <CommitInput
                    key={selectedRelation.id}
                    testId="relation-name-input"
                    disabled={readOnly}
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
                    disabled={readOnly}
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

            {/* Endpoint reconnection & manual route reset */}
            <div className="space-y-1.5 rounded border border-[#E2E8F0] bg-[#F8FAFC] p-2 text-xs">
              <div className="font-medium text-slate-700">Подключение концов стрелки</div>
              {([
                { label: 'Начало', end: selectedRelation.from, testPrefix: 'reconnect-from' },
                { label: 'Конец', end: selectedRelation.to, testPrefix: 'reconnect-to' },
              ] as const).map(({ label, end, testPrefix }) => {
                const targetValue =
                  'node' in end.at
                    ? `nod:${end.at.node}`
                    : 'boundary' in end.at
                      ? `bnd:${end.at.boundary}`
                      : `vtx:${end.at.vertex}`;
                const nodeSide = 'node' in end.at ? end.at.side : null;
                return (
                  <div key={end.id} className="space-y-1">
                    <div className="text-[11px] text-slate-500">{label}</div>
                    <div className="flex gap-1">
                      <select
                        disabled={readOnly}
                        data-testid={`${testPrefix}-target`}
                        value={targetValue}
                        onChange={(e) => {
                          const v = e.target.value;
                          let nextAt: Endpoint;
                          if (v.startsWith('bnd:')) {
                            nextAt = { boundary: v.slice(4) as BoundaryId };
                          } else if (v.startsWith('vtx:')) {
                            nextAt = { vertex: v.slice(4) as VertexId };
                          } else {
                            nextAt = { node: v.slice(4) as NodeId, side: nodeSide ?? 'left' };
                          }
                          onDispatch({
                            kind: 'reconnect',
                            diagram: activeDiagram.id,
                            end: end.id,
                            at: nextAt,
                            order: end.order,
                          });
                        }}
                        className="min-w-0 flex-1 rounded border border-[#E2E8F0] bg-white px-1.5 py-1 text-[11px] disabled:bg-slate-50"
                      >
                        {activeDiagram.nodes.map((n) => (
                          <option key={n.id} value={`nod:${n.id}`}>
                            {codes.nodeCodes.get(n.id) ?? n.id}
                          </option>
                        ))}
                        {activeDiagram.boundaries.map((b) => (
                          <option key={b.id} value={`bnd:${b.id}`}>
                            {codes.icomLabels.get(b.id) ?? b.side}
                          </option>
                        ))}
                        {activeDiagram.networks.flatMap((net) =>
                          net.vertices.map((v) => (
                            <option key={v.id} value={`vtx:${v.id}`}>
                              Узел ({v.kind === 'branch' ? 'ветвл.' : 'слиян.'})
                            </option>
                          )),
                        )}
                      </select>
                      {nodeSide && 'node' in end.at && (
                        <select
                          disabled={readOnly}
                          data-testid={`${testPrefix}-side`}
                          value={nodeSide}
                          onChange={(e) => {
                            if (!('node' in end.at)) return;
                            onDispatch({
                              kind: 'reconnect',
                              diagram: activeDiagram.id,
                              end: end.id,
                              at: { node: end.at.node, side: e.target.value as Side },
                              order: end.order,
                            });
                          }}
                          className="w-24 rounded border border-[#E2E8F0] bg-white px-1 py-1 text-[11px] disabled:bg-slate-50"
                        >
                          <option value="left">Лево (I)</option>
                          <option value="top">Верх (C)</option>
                          <option value="right">Право (O)</option>
                          <option value="bottom">Низ (M)</option>
                        </select>
                      )}
                    </div>
                  </div>
                );
              })}
              {(() => {
                const relPres = document.presentation.relations[selectedRelation.id];
                if (!relPres || (relPres.waypoints.length === 0 && !relPres.labelAt)) return null;
                return (
                  <button
                    type="button"
                    disabled={readOnly}
                    data-testid="reset-route-button"
                    onClick={() =>
                      onDispatch({
                        kind: 'updateRelation',
                        diagram: activeDiagram.id,
                        relation: selectedRelation.id,
                        waypoints: [],
                        labelAt: null,
                      })
                    }
                    className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-100 disabled:opacity-45"
                  >
                    Сбросить ручной маршрут и подпись
                  </button>
                );
              })()}
            </div>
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
                disabled={readOnly}
                onClick={onDeleteSelected}
                className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-45"
              >
                <Trash2 className="h-3 w-3" />
                <span>{WORKBENCH_COPY_RU.inspector.deleteSelected}</span>
              </button>
            </div>
            {(() => {
              const bConcept = conceptById.get(selectedBoundary.concept);
              return (
                <div className="space-y-2">
                  {renderConceptAssignSelect('flow', selectedBoundary.concept, (concept) =>
                    onDispatch({
                      kind: 'updateBoundary',
                      diagram: activeDiagram.id,
                      boundary: selectedBoundary.id,
                      concept,
                    }),
                  )}
                  {bConcept ? renderConceptEditor(bConcept) : null}
                </div>
              );
            })()}
            <label className="block text-xs text-slate-600">
              Грань страницы
              <select
                disabled={readOnly}
                value={selectedBoundary.side}
                onChange={(e) =>
                  onDispatch({
                    kind: 'updateBoundary',
                    diagram: activeDiagram.id,
                    boundary: selectedBoundary.id,
                    side: e.target.value as Side,
                  })
                }
                className="mt-1 w-full rounded border border-[#E2E8F0] bg-white px-2 py-1 text-xs disabled:bg-slate-50"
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
                disabled={readOnly}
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
                disabled={readOnly}
                data-testid="delete-concept-button"
                onClick={() =>
                  onDispatch({ kind: 'deleteConcept', concept: selectedConcept.id })
                }
                className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2 py-0.5 text-xs text-red-700 hover:bg-red-100 disabled:opacity-45"
              >
                <Trash2 className="h-3 w-3" />
                <span>Удалить</span>
              </button>
            </div>
            {renderConceptEditor(selectedConcept)}
          </section>
        )}

        {/* Pending / Orphan Bindings Reconciliation for current child diagram */}
        {parentDec && activeDiagram && parentDec.bindings.some((b) => b.state === 'pending' || b.state === 'orphan') && (
          <section className="space-y-2 border-b border-[#E2E8F0] pb-3">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-amber-700">
              {WORKBENCH_COPY_RU.inspector.bindingsSection}
            </h2>
            <ul className="space-y-1.5 text-xs">
              {parentDec.bindings
                .filter((b) => b.state === 'pending' || b.state === 'orphan')
                .map((b) => {
                  const conceptLabel = resolveBindingConceptLabel(b, parentDec);
                  const existingChoices: Array<{ key: string; label: string; target: Target }> = [
                    ...activeDiagram.boundaries.map((bnd) => ({
                      key: `bnd:${bnd.id}`,
                      label: `Граница ${codes.icomLabels.get(bnd.id) ?? bnd.side} (${conceptById.get(bnd.concept)?.name ?? ''})`,
                      target: { boundary: bnd.id } as Target,
                    })),
                    ...(parentDec.policy === 'toDfd' || parentDec.policy === 'toIdef3'
                      ? activeDiagram.nodes.map((n) => ({
                          key: `nod:${n.id}`,
                          label: `Узел ${codes.nodeCodes.get(n.id) ?? n.id}`,
                          target: { node: n.id } as Target,
                        }))
                      : []),
                  ];
                  const selectedTargetKey =
                    bindingTargetSelection[b.id] ?? existingChoices[0]?.key ?? '';
                  const reasonDraft = bindingExcludeReason[b.id] ?? 'Исключено автором';

                  return (
                    <li
                      key={b.id}
                      className="space-y-1.5 rounded border border-amber-200 bg-amber-50/70 p-2 text-slate-800"
                    >
                      <div className="font-mono text-[11px] font-semibold">
                        {b.state === 'pending' ? 'Ожидает сопоставления' : 'Потеряна связь (orphan)'} ·{' '}
                        {b.role}
                        {b.order}
                        {conceptLabel ? ` · ${conceptLabel}` : ''}
                      </div>
                      {b.state === 'pending' && (
                        <div className="space-y-1.5">
                          {existingChoices.length > 0 && (
                            <div className="flex gap-1">
                              <select
                                disabled={readOnly}
                                value={selectedTargetKey}
                                onChange={(e) =>
                                  setBindingTargetSelection((prev) => ({ ...prev, [b.id]: e.target.value }))
                                }
                                className="min-w-0 flex-1 rounded border border-amber-300 bg-white px-1 py-0.5 text-[11px]"
                              >
                                {existingChoices.map((ch) => (
                                  <option key={ch.key} value={ch.key}>
                                    {ch.label}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                disabled={readOnly}
                                onClick={() => {
                                  const match = existingChoices.find((ch) => ch.key === selectedTargetKey);
                                  if (!match) return;
                                  onDispatch({
                                    kind: 'reconcileBinding',
                                    decomposition: parentDec.id,
                                    binding: b.id,
                                    resolution: { mode: 'bind', targets: [match.target] },
                                  });
                                }}
                                className="shrink-0 rounded border border-[#2563EB] bg-white px-1.5 py-0.5 text-[11px] font-medium text-[#1D4ED8] hover:bg-blue-50 disabled:opacity-45"
                              >
                                Связать
                              </button>
                            </div>
                          )}
                          <div className="flex flex-wrap gap-1">
                            <button
                              type="button"
                              disabled={readOnly}
                              onClick={() => handleResolvePendingBinding(b, parentDec)}
                              className="rounded bg-[#2563EB] px-1.5 py-0.5 text-[11px] text-white disabled:opacity-45"
                            >
                              Создать границу
                            </button>
                            <input
                              type="text"
                              disabled={readOnly}
                              aria-label="Причина исключения"
                              value={reasonDraft}
                              onChange={(e) =>
                                setBindingExcludeReason((prev) => ({ ...prev, [b.id]: e.target.value }))
                              }
                              className="min-w-0 flex-1 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[11px]"
                            />
                            <button
                              type="button"
                              disabled={readOnly}
                              onClick={() =>
                                onDispatch({
                                  kind: 'reconcileBinding',
                                  decomposition: parentDec.id,
                                  binding: b.id,
                                  resolution: {
                                    mode: 'exclude',
                                    reason: reasonDraft.trim() || 'Исключено автором',
                                  },
                                })
                              }
                              className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[11px] disabled:opacity-45"
                            >
                              Исключить
                            </button>
                          </div>
                        </div>
                      )}
                      {b.state === 'orphan' && (
                        <button
                          type="button"
                          disabled={readOnly}
                          onClick={() =>
                            onDispatch({
                              kind: 'reconcileBinding',
                              decomposition: parentDec.id,
                              binding: b.id,
                              resolution: { mode: 'clearOrphan' },
                            })
                          }
                          className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[11px] disabled:opacity-45"
                        >
                          Снять пометку
                        </button>
                      )}
                    </li>
                  );
                })}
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
              <label className="block text-slate-600">
                {WORKBENCH_COPY_RU.inspector.diagramTitleLabel}
                <CommitInput
                  key={`${activeDiagram.id}-title`}
                  disabled={readOnly}
                  value={activeDiagram.title}
                  onCommit={(title) =>
                    onDispatch({
                      kind: 'updateDiagram',
                      diagram: activeDiagram.id,
                      title,
                    })
                  }
                />
              </label>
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
                          disabled={readOnly || idx === 0}
                          onClick={() => handleMoveNodeOrder(idx, -1)}
                          aria-label="Переместить вверх"
                          className="rounded p-0.5 hover:bg-slate-200 disabled:opacity-30"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={readOnly || idx === activeDiagram.nodes.length - 1}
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
                disabled={readOnly}
                value={titleDraft}
                onChange={(e) => onTitleDraftChange(e.target.value)}
                onBlur={onCommitProjectTitle}
                className="mt-1 w-full rounded border border-[#E2E8F0] bg-[#FFFFFF] px-2 py-1 text-xs text-slate-900 focus:border-[#2563EB] focus:outline-none disabled:bg-slate-50 disabled:text-slate-500"
              />
            </label>
          </form>

          <label className="block text-xs text-slate-600">
            {WORKBENCH_COPY_RU.inspector.projectAuthorLabel}
            <CommitInput
              key={`${model.id}-author`}
              disabled={readOnly}
              value={model.author}
              onCommit={(author) => onDispatch({ kind: 'updateModelMeta', author })}
            />
          </label>

          <label className="block text-xs text-slate-600">
            {WORKBENCH_COPY_RU.inspector.purposeLabel}
            <CommitTextarea
              key={`${model.id}-purpose`}
              rows={2}
              disabled={readOnly}
              value={model.purpose}
              onCommit={(purpose) => onDispatch({ kind: 'updateModelMeta', purpose })}
            />
          </label>

          <label className="block text-xs text-slate-600">
            {WORKBENCH_COPY_RU.inspector.viewpointLabel}
            <CommitInput
              key={`${model.id}-viewpoint`}
              disabled={readOnly}
              value={model.viewpoint}
              onCommit={(viewpoint) => onDispatch({ kind: 'updateModelMeta', viewpoint })}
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
                disabled={readOnly}
                value={activePage.frame.lifecycleStatus}
                onChange={(e) =>
                  onDispatch({
                    kind: 'updateDiagram',
                    diagram: activeDiagram.id,
                    frame: { lifecycleStatus: e.target.value as LifecycleStatus },
                  })
                }
                className="mt-1 w-full rounded border border-[#E2E8F0] bg-white px-2 py-1 text-xs disabled:bg-slate-50"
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
                <CommitInput
                  key={`${activeDiagram.id}-usedAt`}
                  disabled={readOnly}
                  value={activePage.frame.usedAt}
                  onCommit={(usedAt) =>
                    onDispatch({
                      kind: 'updateDiagram',
                      diagram: activeDiagram.id,
                      frame: { usedAt },
                    })
                  }
                />
              </label>
              <label className="block text-slate-600">
                Шаблон рамки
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
                  className="mt-1 w-full rounded border border-[#E2E8F0] bg-white px-2 py-1 text-xs disabled:bg-slate-50"
                >
                  <option value="ru">Русский ГОСТ/KIT</option>
                  <option value="kit-en">Классический KIT EN</option>
                </select>
              </label>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <label className="block text-slate-600">
                {WORKBENCH_COPY_RU.inspector.frameAuthorLabel}
                <CommitInput
                  key={`${activeDiagram.id}-fauthor`}
                  disabled={readOnly}
                  value={activePage.frame.author}
                  onCommit={(author) =>
                    onDispatch({ kind: 'updateDiagram', diagram: activeDiagram.id, frame: { author } })
                  }
                />
              </label>
              <label className="block text-slate-600">
                {WORKBENCH_COPY_RU.inspector.dateLabel}
                <CommitInput
                  key={`${activeDiagram.id}-fdate`}
                  disabled={readOnly}
                  value={activePage.frame.date}
                  onCommit={(date) =>
                    onDispatch({ kind: 'updateDiagram', diagram: activeDiagram.id, frame: { date } })
                  }
                />
              </label>
              <label className="block text-slate-600">
                Рев. рамки
                <CommitInput
                  key={`${activeDiagram.id}-frev`}
                  disabled={readOnly}
                  value={activePage.frame.revision}
                  onCommit={(revision) =>
                    onDispatch({ kind: 'updateDiagram', diagram: activeDiagram.id, frame: { revision } })
                  }
                />
              </label>
              <label className="block text-slate-600">
                {WORKBENCH_COPY_RU.inspector.frameNumberLabel}
                <CommitInput
                  key={`${activeDiagram.id}-fnum`}
                  disabled={readOnly}
                  value={activePage.frame.number}
                  onCommit={(number) =>
                    onDispatch({ kind: 'updateDiagram', diagram: activeDiagram.id, frame: { number } })
                  }
                />
              </label>
            </div>
            <div className="space-y-1">
              <div className="text-slate-600">{WORKBENCH_COPY_RU.inspector.frameNotesLabel}</div>
              <div className="flex flex-wrap gap-1">
                {Array.from({ length: 10 }, (_, idx) => idx + 1).map((noteNum) => {
                  const noteKey = String(noteNum);
                  const active = activePage.frame.notes.includes(noteKey);
                  return (
                    <button
                      key={noteNum}
                      type="button"
                      disabled={readOnly}
                      aria-pressed={active}
                      onClick={() => {
                        const nextNotes = active
                          ? activePage.frame.notes.filter((n) => n !== noteKey)
                          : [...activePage.frame.notes, noteKey].sort((a, b) => Number(a) - Number(b));
                        onDispatch({
                          kind: 'updateDiagram',
                          diagram: activeDiagram.id,
                          frame: { notes: nextNotes },
                        });
                      }}
                      className={`h-5 min-w-5 rounded border px-1 font-mono text-[10px] font-semibold ${
                        active
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                      } disabled:opacity-45`}
                    >
                      {noteNum}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        )}
      </div>
    </aside>
  );
}
