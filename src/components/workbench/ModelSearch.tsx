'use client';

import { useId, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { FileText, GitFork, Search, Square, X } from 'lucide-react';
import type { DerivedDiagramCodes, DiagramId, EntityId, ProcessModel } from '@/core/schema';
import { WORKBENCH_COPY_RU } from '@/i18n/ru';

interface SearchResult {
  id: EntityId;
  diagramId: DiagramId;
  diagramCode: string;
  kind: 'diagram' | 'node' | 'relation' | 'boundary';
  code: string | undefined;
  title: string;
  terms: string;
}

const copy = WORKBENCH_COPY_RU.search;
const icons = { diagram: FileText, node: Square, relation: GitFork, boundary: GitFork };

function normalize(text: string) {
  return text.toLocaleLowerCase('ru').replaceAll('ё', 'е');
}

export function ModelSearch({
  dialogRef,
  model,
  codes,
  onChoose,
}: {
  dialogRef: RefObject<HTMLDialogElement | null>;
  model: ProcessModel | undefined;
  codes: DerivedDiagramCodes | null;
  onChoose: (diagramId: DiagramId, subject?: EntityId) => void;
}) {
  const headingId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const resultRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [query, setQuery] = useState('');
  const results = useMemo(() => {
    if (!model || !codes) return [];
    const concepts = new Map(model.dictionary.map((concept) => [concept.id, concept.name]));
    return model.diagrams.flatMap((diagram) => {
      const diagramCode = codes.diagramCodes.get(diagram.id) ?? diagram.notation;
      const makeResult = (id: EntityId, kind: SearchResult['kind'], title: string, code?: string): SearchResult => ({
        id, diagramId: diagram.id, diagramCode, kind, title, code,
        terms: normalize([title, code, diagramCode, diagram.notation, copy.kinds[kind]].join(' ')),
      });
      return [
        makeResult(diagram.id, 'diagram', diagram.title, diagramCode),
        ...diagram.nodes.map((node) =>
          makeResult(node.id, 'node', 'name' in node ? node.name
            : 'concept' in node ? concepts.get(node.concept) || copy.kinds.node
              : WORKBENCH_COPY_RU.toolbar.addJunction, codes.nodeCodes.get(node.id))),
        ...diagram.relations.map((relation) =>
          makeResult(relation.id, 'relation', ('concept' in relation
            ? concepts.get(relation.concept) : relation.label) || copy.kinds.relation)),
        ...diagram.boundaries.map((boundary) =>
          makeResult(boundary.id, 'boundary', concepts.get(boundary.concept) || copy.kinds.boundary,
            codes.icomLabels.get(boundary.id))),
      ];
    });
  }, [codes, model]);
  const tokens = normalize(query.trim()).split(/\s+/).filter(Boolean);
  const matches = tokens.length
    ? results.filter((result) => tokens.every((token) => result.terms.includes(token)))
    : results.filter((result) => result.kind === 'diagram');

  function choose(result: SearchResult) {
    dialogRef.current?.close();
    onChoose(result.diagramId, result.kind === 'diagram' ? undefined : result.id);
  }

  function moveFocus(event: KeyboardEvent, index: number) {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const next = index + (event.key === 'ArrowDown' ? 1 : -1);
    if (next < 0 && index >= 0) inputRef.current?.focus();
    else if (next >= 0 && next < matches.length) resultRefs.current[next]?.focus();
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={headingId}
      data-testid="model-search-dialog"
      className="workbench-dialog w-[min(34rem,calc(100%-2rem))]"
      onClose={() => setQuery('')}
    >
      <header className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5">
        <h1 id={headingId} className="text-sm font-semibold">{copy.title}</h1>
        <form method="dialog">
          <button type="submit" className="workbench-button" aria-label={copy.close}><X size={16} aria-hidden="true" /></button>
        </form>
      </header>
      <div className="flex items-center gap-2 border-b border-slate-200 px-4">
        <Search size={16} aria-hidden="true" className="shrink-0 text-slate-500" />
        <input
          ref={inputRef}
          autoFocus
          type="search"
          data-testid="model-search-input"
          aria-label={copy.placeholder}
          placeholder={copy.placeholder}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
            if (event.key === 'Enter' && matches[0]) {
              event.preventDefault();
              choose(matches[0]);
            } else moveFocus(event, -1);
          }}
          className="min-w-0 flex-1 bg-white py-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        />
      </div>
      <div className="max-h-[min(23rem,54dvh)] overflow-auto p-2">
        {matches.length === 0 ? (
          <p role="status" className="px-3 py-5 text-sm text-slate-600">{copy.empty}</p>
        ) : (
          <ul>
            {matches.map((result, index) => {
              const Icon = icons[result.kind];
              return (
                <li key={result.id}>
                  <button
                    ref={(button) => { resultRefs.current[index] = button; }}
                    type="button"
                    data-testid={`model-search-result-${result.id}`}
                    onClick={() => choose(result)}
                    onKeyDown={(event) => moveFocus(event, index)}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left hover:bg-slate-100 focus-visible:bg-blue-50 focus-visible:outline-2 focus-visible:outline-blue-600"
                  >
                    <Icon size={16} aria-hidden="true" className="shrink-0 text-blue-700" />
                    {result.code && <span className="shrink-0 font-mono text-xs font-semibold text-slate-600">{result.code}</span>}
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{result.title}</span>
                    <span className="shrink-0 text-xs text-slate-500">{result.kind === 'diagram' ? copy.kinds.diagram : result.diagramCode}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </dialog>
  );
}
