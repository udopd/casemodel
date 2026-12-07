'use client';

import { useMemo } from 'react';
import { deriveDisplayCodes } from '../../../core/schema/process/display-codes';
import { CATALOG } from '../../../i18n/catalog';
import { useWorkbenchRuntime, useWorkbenchSelector } from '../WorkbenchContext';
import { DialogFrame } from './DialogFrame';

export function DiagramManagerDialog({ onClose }: { onClose: () => void }) {
  const { store } = useWorkbenchRuntime();
  const locale = useWorkbenchSelector((s) => s.locale);
  const doc = useWorkbenchSelector((s) => s.doc);
  const activeWindowId = useWorkbenchSelector((s) => s.activeWindowId);
  const model = doc.models[0];
  const codes = useMemo(() => deriveDisplayCodes(model), [model]);
  const isRu = locale === 'ru';

  const handleDeleteDiagram = (diagId: typeof model.root) => {
    const dec = model.decompositions.find((d) => d.child === diagId);
    if (dec) {
      const parentDiag = model.diagrams.find((d) => d.nodes.some((n) => n.id === dec.parentNode));
      if (!parentDiag) return;
      store.getState().dispatchCommand({
        kind: 'deleteSelection',
        diagram: parentDiag.id,
        targets: [{ decomposition: dec.id }],
        descendants: 'cascade',
      });
    }
  };

  return (
    <DialogFrame
      title={isRu ? 'Диспетчер диаграмм (Diagram Manager)' : 'Diagram Manager'}
      onClose={onClose}
      widthClass="w-[680px]"
      testId="dialog-diagram-manager"
    >
      <div className="bpwin-sunken bg-white max-h-[280px] overflow-y-auto">
        <table className="w-full text-left border-collapse">
          <thead className="bg-[#ECE9D8] sticky top-0">
            <tr>
              <th className="p-1.5 border-b border-slate-300">{isRu ? 'Код' : 'Number'}</th>
              <th className="p-1.5 border-b border-slate-300">{isRu ? 'Название' : 'Title'}</th>
              <th className="p-1.5 border-b border-slate-300">{isRu ? 'Нотация' : 'Notation'}</th>
              <th className="p-1.5 border-b border-slate-300">{isRu ? 'Объектов' : 'Objects'}</th>
              <th className="p-1.5 border-b border-slate-300 text-right">{isRu ? 'Действия' : 'Actions'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {model.diagrams.map((d) => {
              const canDeleteDec = model.decompositions.some((x) => x.child === d.id);
              return (
                <tr key={d.id} className={d.id === activeWindowId ? 'bg-blue-50' : 'hover:bg-slate-50'}>
                  <td className="p-1.5 bpwin-mono font-semibold">{codes.diagramCodes[d.id] ?? ''}</td>
                  <td className="p-1.5">{d.title}</td>
                  <td className="p-1.5 bpwin-mono text-[10px]">{d.notation}</td>
                  <td className="p-1.5 bpwin-mono">{d.nodes.length}</td>
                  <td className="p-1.5 text-right space-x-1">
                    <button
                      type="button"
                      onClick={() => {
                        store.getState().openDiagramWindow(d.id);
                        onClose();
                      }}
                      className="bpwin-btn px-2 py-0.5"
                    >
                      {isRu ? 'Открыть' : 'Open'}
                    </button>
                    <button
                      type="button"
                      onClick={() => store.getState().setActiveDialog({ kind: 'diagramProps', diagramId: d.id })}
                      className="bpwin-btn px-2 py-0.5"
                    >
                      {isRu ? 'Свойства' : 'Props'}
                    </button>
                    {canDeleteDec && (
                      <button
                        type="button"
                        onClick={() => handleDeleteDiagram(d.id)}
                        className="bpwin-btn px-2 py-0.5 text-red-700"
                      >
                        {CATALOG[locale].common.delete}
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap gap-2 items-center justify-between pt-2 border-t border-[#808080]">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() =>
              store.getState().setActiveDialog({ kind: 'createFeo', sourceDiagramId: activeWindowId })
            }
            className="bpwin-btn px-2.5 py-1"
          >
            + FEO
          </button>
          <button
            type="button"
            onClick={() => store.getState().setActiveDialog({ kind: 'createNodeTree' })}
            className="bpwin-btn px-2.5 py-1"
          >
            + Node Tree
          </button>
          <button
            type="button"
            onClick={() => store.getState().setActiveDialog({ kind: 'addTextOnly' })}
            className="bpwin-btn px-2.5 py-1"
          >
            + Text-Only
          </button>
          <button
            type="button"
            onClick={() => store.getState().setActiveDialog({ kind: 'addOrgChart' })}
            data-testid="dm-add-orgchart-btn"
            className="bpwin-btn px-2.5 py-1"
          >
            + {isRu ? 'Оргструктура (Org Chart)' : 'Org Chart'}
          </button>
          <button
            type="button"
            onClick={() => store.getState().setActiveDialog({ kind: 'rolesSwimLanes' })}
            className="bpwin-btn px-2.5 py-1"
          >
            {isRu ? 'Дорожки Swim Lanes…' : 'Swim Lanes…'}
          </button>
        </div>
        <button type="button" onClick={onClose} className="bpwin-btn px-4 py-1 font-semibold">
          {CATALOG[locale].common.close}
        </button>
      </div>
    </DialogFrame>
  );
}
