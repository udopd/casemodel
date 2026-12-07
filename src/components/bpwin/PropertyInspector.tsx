'use client';

import { useWorkbenchRuntime, useWorkbenchSelector } from './WorkbenchContext';
import type { NodeId, RelationId } from '../../core/schema/common/ids';

export function PropertyInspector() {
  const { store } = useWorkbenchRuntime();
  const locale = useWorkbenchSelector((s) => s.locale);
  const showInspector = useWorkbenchSelector((s) => s.showInspector);
  const doc = useWorkbenchSelector((s) => s.doc);
  const activeWindowId = useWorkbenchSelector((s) => s.activeWindowId);
  const selection = useWorkbenchSelector((s) => s.selection);

  if (!showInspector) return null;

  const model = doc.models[0];
  const diag = model.diagrams.find((d) => d.id === activeWindowId);
  const selId = selection?.diagramId === activeWindowId ? selection.ids[0] : undefined;
  const selNode = diag?.nodes.find((n) => n.id === selId);
  const selRel = diag?.relations.find((r) => r.id === selId);

  return (
    <aside className="w-[260px] shrink-0 bpwin-raised flex flex-col text-xs">
      <div className="bpwin-titlebar-active px-2 py-0.5 text-[11px] font-semibold">
        {locale === 'ru' ? 'Быстрый инспектор' : 'Quick Inspector'}
      </div>
      <div className="p-2 space-y-2 overflow-y-auto flex-1">
        {!selNode && !selRel && (
          <div className="text-slate-600">
            {locale === 'ru'
              ? 'Выберите блок или стрелку на активной диаграмме.'
              : 'Select an activity or arrow on the active diagram.'}
          </div>
        )}
        {selNode && (
          <div className="space-y-2">
            <div className="font-semibold bpwin-mono text-[11px]">
              {selNode.kind.toUpperCase()} — {selNode.id}
            </div>
            {'name' in selNode && (
              <div>
                <label className="block text-[11px] text-slate-700 mb-0.5">
                  {locale === 'ru' ? 'Название' : 'Name'}
                </label>
                <input
                  type="text"
                  value={selNode.name}
                  onChange={(e) =>
                    store.getState().dispatchCommand({
                      kind: 'updateNode',
                      diagram: activeWindowId,
                      node: selNode.id as NodeId,
                      patch: { name: e.target.value },
                    })
                  }
                  className="w-full bpwin-sunken px-1.5 py-1 bg-white"
                />
              </div>
            )}
            <button
              type="button"
              className="bpwin-btn px-2 py-1 w-full"
              onClick={() =>
                store.getState().setActiveDialog({
                  kind: 'nodeProps',
                  diagramId: activeWindowId,
                  nodeId: selNode.id,
                })
              }
            >
              {locale === 'ru' ? 'Все вкладки свойств…' : 'Full Properties Dialog…'}
            </button>
          </div>
        )}
        {selRel && (
          <div className="space-y-2">
            <div className="font-semibold bpwin-mono text-[11px]">
              {selRel.kind.toUpperCase()} — {selRel.id}
            </div>
            <button
              type="button"
              className="bpwin-btn px-2 py-1 w-full"
              onClick={() =>
                store.getState().setActiveDialog({
                  kind: 'relationProps',
                  diagramId: activeWindowId,
                  relationId: selRel.id as RelationId,
                })
              }
            >
              {locale === 'ru' ? 'Свойства стрелки…' : 'Arrow Properties…'}
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
