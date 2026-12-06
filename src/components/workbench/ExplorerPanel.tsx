'use client';

import { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BookOpen,
  ChevronRight,
  FolderTree,
  Layers,
  Plus,
  Search,
} from 'lucide-react';
import { collectDepthFirstDiagrams } from '@/core/generators/report-plan';
import {
  deriveDisplayCodes,
  type Concept,
  type ConceptId,
  type Diagram,
  type DiagramId,
  type Diagnostic,
  type EntityId,
  type Node,
  type NodeId,
  type Notation,
  type ProcessModel,
} from '@/core/schema';
import type { ExplorerTab } from '@/store/workbench-store';
import { NOTATION_LABELS_RU, WORKBENCH_COPY_RU } from '@/i18n/ru';

export interface ExplorerPanelProps {
  readonly model: ProcessModel | undefined;
  readonly activeDiagram: Diagram | undefined;
  readonly selectedEntityId: EntityId | null;
  readonly activeTab: ExplorerTab;
  readonly diagnostics: readonly Diagnostic[];
  readonly onChangeTab: (tab: ExplorerTab) => void;
  readonly onSelectDiagram: (diagramId: DiagramId) => void;
  readonly onSelectNodeInDiagram: (diagramId: DiagramId, nodeId: NodeId) => void;
  readonly onSelectConcept: (conceptId: ConceptId) => void;
  readonly onInsertExistingActor: (concept: Concept) => void;
  readonly onOpenNodeTree?: (() => void) | undefined;
  readonly onOpenDictionaryEditor?: (() => void) | undefined;
  readonly onOpenDecomposeWizard?: ((node: Node) => void) | undefined;
  readonly onCollapse: () => void;
}

function NotationSquareIcon({ notation }: { notation: Notation }) {
  if (notation === 'IDEF0') {
    return (
      <span
        aria-hidden="true"
        className="inline-block h-2.5 w-3 shrink-0 rounded-[1px] border border-emerald-900 bg-emerald-500"
      />
    );
  }
  if (notation === 'DFD') {
    return (
      <span
        aria-hidden="true"
        className="inline-block h-2.5 w-3 shrink-0 rounded-[4px] border border-sky-900 bg-sky-500"
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className="inline-block h-2.5 w-3 shrink-0 rounded-[1px] border border-amber-900 bg-amber-400"
    />
  );
}

export function ExplorerPanel({
  model,
  activeDiagram,
  selectedEntityId,
  activeTab,
  diagnostics,
  onChangeTab,
  onSelectDiagram,
  onSelectNodeInDiagram,
  onSelectConcept,
  onInsertExistingActor,
  onOpenNodeTree,
  onOpenDictionaryEditor,
  onOpenDecomposeWizard,
  onCollapse,
}: ExplorerPanelProps) {
  const [dictQuery, setDictQuery] = useState('');
  if (!model) return null;

  const codes = deriveDisplayCodes(model);
  const conceptNames = new Map(model.dictionary.map((c) => [c.id, c.name]));
  const orderedDiagrams = collectDepthFirstDiagrams(model);
  const decByChild = new Map(model.decompositions.map((d) => [d.child, d]));

  const depthByDiagram = new Map<DiagramId, number>();
  depthByDiagram.set(model.root, 0);
  for (const d of orderedDiagrams) {
    const parentDec = decByChild.get(d.id);
    if (!parentDec) continue;
    const pDiagram = model.diagrams.find((pd) =>
      pd.nodes.some((n) => n.id === parentDec.parentNode),
    );
    depthByDiagram.set(d.id, pDiagram ? (depthByDiagram.get(pDiagram.id) ?? 0) + 1 : 1);
  }

  const diagSeverityByDiagram = new Map<DiagramId, 'error' | 'warning'>();
  for (const d of diagnostics) {
    const cur = diagSeverityByDiagram.get(d.diagramId);
    if (d.severity === 'error' || !cur) {
      diagSeverityByDiagram.set(d.diagramId, d.severity);
    }
  }

  const conceptUsageCount = new Map<ConceptId, number>();
  const conceptOccurrences = new Map<
    ConceptId,
    Array<{ readonly diagramId: DiagramId; readonly code: string; readonly subject: EntityId }>
  >();
  const addOccurrence = (conceptId: ConceptId, diagramId: DiagramId, subject: EntityId) => {
    conceptUsageCount.set(conceptId, (conceptUsageCount.get(conceptId) ?? 0) + 1);
    const list = conceptOccurrences.get(conceptId) ?? [];
    if (!list.some((item) => item.diagramId === diagramId)) {
      list.push({ diagramId, code: codes.diagramCodes.get(diagramId) ?? 'A0', subject });
      conceptOccurrences.set(conceptId, list);
    }
  };
  for (const d of model.diagrams) {
    for (const n of d.nodes) {
      if (n.kind === 'external' || n.kind === 'store') {
        addOccurrence(n.concept, d.id, n.id);
      }
    }
    for (const b of d.boundaries) {
      addOccurrence(b.concept, d.id, b.id);
    }
    for (const r of d.relations) {
      if (r.kind === 'segment' || r.kind === 'dataFlow') {
        addOccurrence(r.concept, d.id, r.id);
      }
    }
  }
  const normalizedDictQuery = dictQuery.trim().toLocaleLowerCase('ru');
  const matchesDictionaryQuery = (c: Concept) =>
    !normalizedDictQuery ||
    c.name.toLocaleLowerCase('ru').includes(normalizedDictQuery) ||
    c.definition.toLocaleLowerCase('ru').includes(normalizedDictQuery);

  const formatNodeName = (n: Node): string => {
    if (n.kind === 'external' || n.kind === 'store') {
      return conceptNames.get(n.concept) ?? n.concept;
    }
    if (n.kind === 'junction') {
      return `Перекрёсток (${n.op})`;
    }
    if (n.kind === 'activity' || n.kind === 'process' || n.kind === 'uow' || n.kind === 'referent') {
      return n.name;
    }
    return '';
  };

  return (
    <aside
      data-testid="workbench-explorer"
      aria-label={WORKBENCH_COPY_RU.explorer.title}
      className="flex w-[260px] max-w-full shrink-0 flex-col border-r border-slate-200 bg-white"
    >
      <div className="flex h-8 shrink-0 items-center justify-between border-b border-[#E2E8F0] bg-[#F1F5F9] px-2.5">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-600">
          {WORKBENCH_COPY_RU.explorer.title}
        </span>
        <button
          type="button"
          onClick={onCollapse}
          aria-label={WORKBENCH_COPY_RU.explorer.collapse}
          className="rounded px-1.5 py-0.5 text-xs text-slate-500 hover:bg-slate-200"
        >
          ×
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-2">
        {activeTab === 'diagrams' && (
          <div className="space-y-3">
            {onOpenNodeTree && (
              <button
                type="button"
                data-testid="explorer-open-node-tree"
                onClick={onOpenNodeTree}
                className="flex w-full items-center justify-between rounded border border-slate-200 bg-slate-50 px-2 py-1 text-left text-[11px] font-medium text-[#1e3a5f] hover:border-[#2563eb] hover:bg-blue-50"
              >
                <span>{WORKBENCH_COPY_RU.bpwin.menus.nodeTree}</span>
                <span className="font-mono text-[10px] text-slate-500">Node Tree</span>
              </button>
            )}
            <div>
              <div className="mb-1 text-[10.5px] font-semibold uppercase tracking-wide text-slate-400">
                {WORKBENCH_COPY_RU.explorer.diagramsSection} ({orderedDiagrams.length})
              </div>
              <ul className="space-y-0.5">
                {orderedDiagrams.map((diagram) => {
                  const code = codes.diagramCodes.get(diagram.id) ?? 'A0';
                  const depth = depthByDiagram.get(diagram.id) ?? 0;
                  const isActive = diagram.id === activeDiagram?.id;
                  const sev = diagSeverityByDiagram.get(diagram.id);
                  return (
                    <li key={diagram.id} style={{ paddingLeft: `${depth * 10}px` }}>
                      <button
                        type="button"
                        data-testid={`explorer-diagram-${diagram.id}`}
                        onClick={() => onSelectDiagram(diagram.id)}
                        className={`flex w-full items-center justify-between gap-1.5 rounded px-1.5 py-1 text-left text-xs transition ${
                          isActive
                            ? 'bg-[#2563EB]/12 font-semibold text-[#1D4ED8]'
                            : 'text-slate-800 hover:bg-slate-100'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-1.5">
                          <NotationSquareIcon notation={diagram.notation} />
                          <span className="shrink-0 whitespace-nowrap font-mono text-[11px]">
                            {code}
                          </span>
                          <span className="truncate">{diagram.title}</span>
                        </span>
                        <span className="flex shrink-0 items-center gap-1">
                          {sev === 'error' && <AlertCircle className="h-3 w-3 text-red-600" />}
                          {sev === 'warning' && <AlertTriangle className="h-3 w-3 text-amber-600" />}
                          <span className="whitespace-nowrap rounded border border-slate-200 bg-white px-1 text-[9.5px] font-medium text-slate-500">
                            {diagram.notation}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>

            {activeDiagram && (
              <div className="border-t border-[#E2E8F0] pt-2">
                <div className="mb-1 flex items-center justify-between text-[10.5px] font-semibold uppercase tracking-wide text-slate-400">
                  <span>{WORKBENCH_COPY_RU.explorer.nodesSection}</span>
                  <span className="font-mono text-[10px] text-slate-500">
                    {NOTATION_LABELS_RU[activeDiagram.notation]}
                  </span>
                </div>
                <ul className="space-y-0.5">
                  {activeDiagram.nodes.map((node) => (
                    <li key={node.id}>
                      <button
                        type="button"
                        data-testid={`explorer-node-${node.id}`}
                        onClick={() => onSelectNodeInDiagram(activeDiagram.id, node.id)}
                        className={`flex w-full items-center justify-between gap-2 rounded px-1.5 py-1 text-left text-xs ${
                          selectedEntityId === node.id
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-1.5">
                          <NotationSquareIcon notation={activeDiagram.notation} />
                          <span className="truncate">{formatNodeName(node)}</span>
                        </span>
                        <span className="shrink-0 whitespace-nowrap font-mono text-[10.5px] opacity-80">
                          {codes.nodeCodes.get(node.id) ?? ''}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {activeTab === 'tree' && (
          <div className="space-y-1.5">
            {orderedDiagrams.map((diagram) => {
              const dCode = codes.diagramCodes.get(diagram.id) ?? diagram.title;
              const depth = depthByDiagram.get(diagram.id) ?? 0;
              return (
                <div key={diagram.id} style={{ paddingLeft: `${depth * 10}px` }}>
                  <button
                    type="button"
                    onClick={() => onSelectDiagram(diagram.id)}
                    className="flex w-full items-center gap-1.5 rounded px-1.5 py-1 text-left text-xs font-semibold text-slate-800 hover:bg-slate-100"
                  >
                    <ChevronRight className="h-3 w-3 shrink-0 text-slate-400" />
                    <NotationSquareIcon notation={diagram.notation} />
                    <span className="shrink-0 whitespace-nowrap font-mono text-[11px] text-[#1D4ED8]">
                      {dCode}
                    </span>
                    <span className="truncate">{diagram.title}</span>
                  </button>
                  <ul className="mt-0.5 space-y-0.5 pl-4">
                    {diagram.nodes.map((node) => {
                      const canWiz =
                        onOpenDecomposeWizard &&
                        (node.kind === 'activity' || node.kind === 'process' || node.kind === 'uow') &&
                        !model.decompositions.some((d) => d.parentNode === node.id);
                      return (
                        <li key={node.id} className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onSelectNodeInDiagram(diagram.id, node.id)}
                            className={`flex min-w-0 flex-1 items-center justify-between gap-2 rounded px-1.5 py-0.5 text-left text-[11px] ${
                              selectedEntityId === node.id
                                ? 'bg-blue-50 font-semibold text-[#1D4ED8]'
                                : 'text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            <span className="truncate">{formatNodeName(node)}</span>
                            <span className="shrink-0 whitespace-nowrap font-mono text-[10px] text-slate-500">
                              {codes.nodeCodes.get(node.id) ?? ''}
                            </span>
                          </button>
                          {canWiz && (
                            <button
                              type="button"
                              title="Декомпозировать…"
                              onClick={() => onOpenDecomposeWizard(node)}
                              className="shrink-0 rounded border border-slate-200 px-1 text-[10px] text-slate-500 hover:border-[#2563EB] hover:text-[#1D4ED8]"
                            >
                              +
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>
        )}

        {activeTab === 'dictionary' && (
          <div className="space-y-3">
            {onOpenDictionaryEditor && (
              <button
                type="button"
                data-testid="explorer-open-dictionary-editor"
                onClick={onOpenDictionaryEditor}
                className="flex w-full items-center justify-center gap-1.5 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-[#1e3a5f] hover:border-[#2563eb] hover:bg-blue-50"
              >
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{WORKBENCH_COPY_RU.bpwin.palette.dictionary}…</span>
              </button>
            )}
            <label className="flex items-center gap-1.5 rounded border border-slate-200 bg-slate-50 px-2 py-1 text-xs">
              <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
              <input
                type="search"
                data-testid="dictionary-search-input"
                aria-label="Фильтр словаря"
                placeholder="Поиск в словаре…"
                value={dictQuery}
                onChange={(e) => setDictQuery(e.target.value)}
                className="min-w-0 flex-1 bg-transparent text-xs text-slate-800 focus:outline-none"
              />
            </label>
            <div>
              <div className="mb-1 text-[10.5px] font-semibold uppercase tracking-wide text-slate-400">
                {WORKBENCH_COPY_RU.explorer.dictionaryFlows}
              </div>
              <ul className="space-y-1">
                {model.dictionary
                  .filter((c) => c.kind === 'flow' && matchesDictionaryQuery(c))
                  .map((concept) => {
                    const occs = conceptOccurrences.get(concept.id) ?? [];
                    return (
                      <li key={concept.id} className="space-y-0.5">
                        <button
                          type="button"
                          data-testid={`dictionary-item-${concept.id}`}
                          onClick={() => onSelectConcept(concept.id)}
                          className={`flex w-full items-center justify-between gap-2 rounded px-1.5 py-1 text-left text-xs ${
                            selectedEntityId === concept.id
                              ? 'bg-blue-50 font-semibold text-[#1D4ED8]'
                              : 'text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <span className="truncate">{concept.name}</span>
                          <span className="shrink-0 font-mono text-[10px] text-slate-500">
                            ×{conceptUsageCount.get(concept.id) ?? 0}
                          </span>
                        </button>
                        {occs.length > 0 && (
                          <div className="flex flex-wrap gap-1 px-1.5">
                            {occs.map((occ) => (
                              <button
                                key={occ.diagramId}
                                type="button"
                                onClick={() => onSelectNodeInDiagram(occ.diagramId, occ.subject as NodeId)}
                                className="rounded border border-slate-200 bg-slate-50 px-1 font-mono text-[9.5px] text-slate-600 hover:border-[#2563EB] hover:text-[#1D4ED8]"
                              >
                                {occ.code}
                              </button>
                            ))}
                          </div>
                        )}
                      </li>
                    );
                  })}
              </ul>
            </div>

            <div className="border-t border-[#E2E8F0] pt-2">
              <div className="mb-1 text-[10.5px] font-semibold uppercase tracking-wide text-slate-400">
                {WORKBENCH_COPY_RU.explorer.dictionaryActors}
              </div>
              <ul className="space-y-1">
                {model.dictionary
                  .filter((c) => c.kind !== 'flow' && matchesDictionaryQuery(c))
                  .map((concept) => {
                    const occs = conceptOccurrences.get(concept.id) ?? [];
                    return (
                      <li key={concept.id} className="space-y-0.5 rounded px-1 py-0.5 hover:bg-slate-50">
                        <div className="flex items-center justify-between gap-1">
                          <button
                            type="button"
                            data-testid={`dictionary-item-${concept.id}`}
                            onClick={() => onSelectConcept(concept.id)}
                            className={`min-w-0 flex-1 truncate rounded px-1 py-0.5 text-left text-xs ${
                              selectedEntityId === concept.id
                                ? 'font-semibold text-[#1D4ED8]'
                                : 'text-slate-700'
                            }`}
                          >
                            {concept.kind === 'store' ? '[D] ' : '[E] '}
                            {concept.name}
                          </button>
                          {activeDiagram?.notation === 'DFD' && (
                            <button
                              type="button"
                              title={WORKBENCH_COPY_RU.explorer.addFromDictionary}
                              data-testid={`insert-actor-${concept.id}`}
                              onClick={() => onInsertExistingActor(concept)}
                              className="shrink-0 rounded border border-[#E2E8F0] bg-white p-1 text-slate-600 hover:border-[#2563EB] hover:text-[#2563EB]"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                        {occs.length > 0 && (
                          <div className="flex flex-wrap gap-1 px-1">
                            {occs.map((occ) => (
                              <button
                                key={occ.diagramId}
                                type="button"
                                onClick={() => onSelectNodeInDiagram(occ.diagramId, occ.subject as NodeId)}
                                className="rounded border border-slate-200 bg-slate-50 px-1 font-mono text-[9.5px] text-slate-600 hover:border-[#2563EB] hover:text-[#1D4ED8]"
                              >
                                {occ.code}
                              </button>
                            ))}
                          </div>
                        )}
                      </li>
                    );
                  })}
              </ul>
            </div>
          </div>
        )}
      </div>

      {/* BPwin-authentic bottom tabs: Диаграммы | Дерево | Словарь */}
      <div className="grid shrink-0 grid-cols-3 border-t border-[#CBD5E1] bg-[#E2E8F0] text-[10.5px] font-medium">
        <button
          type="button"
          data-testid="explorer-tab-diagrams"
          onClick={() => onChangeTab('diagrams')}
          className={`flex items-center justify-center gap-1 whitespace-nowrap px-1 py-1.5 ${
            activeTab === 'diagrams'
              ? 'border-t-2 border-t-[#2563EB] bg-white font-semibold text-[#1D4ED8]'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <Layers className="h-3 w-3 shrink-0" />
          <span>Диаграммы</span>
        </button>
        <button
          type="button"
          data-testid="explorer-tab-tree"
          onClick={() => onChangeTab('tree')}
          className={`flex items-center justify-center gap-1 whitespace-nowrap border-l border-[#CBD5E1] px-1 py-1.5 ${
            activeTab === 'tree'
              ? 'border-t-2 border-t-[#2563EB] bg-white font-semibold text-[#1D4ED8]'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <FolderTree className="h-3 w-3 shrink-0" />
          <span>Дерево</span>
        </button>
        <button
          type="button"
          data-testid="explorer-tab-dictionary"
          onClick={() => onChangeTab('dictionary')}
          className={`flex items-center justify-center gap-1 whitespace-nowrap border-l border-[#CBD5E1] px-1 py-1.5 ${
            activeTab === 'dictionary'
              ? 'border-t-2 border-t-[#2563EB] bg-white font-semibold text-[#1D4ED8]'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <BookOpen className="h-3 w-3 shrink-0" />
          <span>Словарь</span>
        </button>
      </div>
    </aside>
  );
}
