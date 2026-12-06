'use client';

import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { IdGeneratorPort } from '@/core/ports';
import {
  decompositionIdSchema,
  diagramIdSchema,
  nodeIdSchema,
  type Action,
  type Decomposition,
  type DiagramId,
  type Node,
  type Notation,
  type ProcessModel,
} from '@/core/schema';
import { WORKBENCH_COPY_RU } from '@/i18n/ru';

export interface DecomposeWizardDialogProps {
  readonly open: boolean;
  readonly parentNode: Node | null;
  readonly model: ProcessModel | undefined;
  readonly parentDiagramNotation: Notation | undefined;
  readonly ids: IdGeneratorPort;
  readonly readOnly: boolean;
  readonly onSubmit: (action: Extract<Action, { kind: 'decompose' }>, childId: DiagramId) => void;
  readonly onClose: () => void;
}

type AllowedPolicy = Decomposition['policy'];

function getAllowedPolicies(node: Node | null, parentNotation: Notation | undefined): AllowedPolicy[] {
  if (!node) return [];
  if (node.kind === 'activity') return ['icom', 'toDfd', 'toIdef3'];
  if (node.kind === 'process' && parentNotation === 'DFD') return ['balance'];
  if (node.kind === 'uow' && parentNotation === 'IDEF3') return ['scenario'];
  return [];
}

function labelForPolicy(policy: AllowedPolicy): { readonly badge: string; readonly title: string } {
  switch (policy) {
    case 'icom':
      return { badge: 'IDEF0', title: 'Функциональная диаграмма IDEF0' };
    case 'toDfd':
    case 'balance':
      return { badge: 'DFD', title: 'Диаграмма потоков данных DFD' };
    case 'toIdef3':
    case 'scenario':
      return { badge: 'IDEF3', title: 'Сценарий потока процессов IDEF3' };
  }
}

export function DecomposeWizardDialog({
  open,
  parentNode,
  model,
  parentDiagramNotation,
  ids,
  readOnly,
  onSubmit,
  onClose,
}: DecomposeWizardDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const allowed = getAllowedPolicies(parentNode, parentDiagramNotation);
  const [policy, setPolicy] = useState<AllowedPolicy>('icom');
  const [boxCount, setBoxCount] = useState<number>(3);
  const [prevNodeId, setPrevNodeId] = useState<string | null>(null);

  if (open && parentNode && parentNode.id !== prevNodeId) {
    setPrevNodeId(parentNode.id);
    setPolicy(allowed[0] ?? 'icom');
    setBoxCount(allowed[0] === 'scenario' || allowed[0] === 'toIdef3' ? 3 : 3);
  } else if (!open && prevNodeId !== null) {
    setPrevNodeId(null);
  }

  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    if (open && !dlg.open) dlg.showModal();
    else if (!open && dlg.open) dlg.close();
  }, [open]);

  const title =
    parentNode && (parentNode.kind === 'activity' || parentNode.kind === 'process' || parentNode.kind === 'uow')
      ? parentNode.name
      : model?.title || 'Декомпозиция';

  const handleConfirm = () => {
    if (!parentNode || readOnly || allowed.length === 0) return;
    const chosenPolicy = allowed.includes(policy) ? policy : allowed[0]!;
    const count = Math.max(0, Math.min(8, Math.round(boxCount)));
    const decId = decompositionIdSchema.parse(ids.nextId('dec'));
    const childId = diagramIdSchema.parse(ids.nextId('dgm'));

    const cols = count <= 4 ? count : Math.ceil(count / 2);
    const initialNodes: NonNullable<Extract<Action, { kind: 'decompose' }>['initialNodes']> = [];
    for (let i = 0; i < count; i += 1) {
      const row = count <= 4 ? i : Math.floor(i / cols);
      const col = count <= 4 ? i : i % cols;
      const x = 110 + col * 195;
      const y = count <= 4 ? 120 + i * 96 : 130 + row * 190;
      const nodeId = nodeIdSchema.parse(ids.nextId('nod'));

      if (chosenPolicy === 'icom') {
        initialNodes.push({
          node: { id: nodeId, kind: 'activity', name: `Работа ${i + 1}` },
          bounds: { x, y, width: 170, height: 84 },
        });
      } else if (chosenPolicy === 'toDfd' || chosenPolicy === 'balance') {
        initialNodes.push({
          node: { id: nodeId, kind: 'process', name: `Процесс ${i + 1}` },
          bounds: { x, y, width: 168, height: 80 },
        });
      } else {
        initialNodes.push({
          node: { id: nodeId, kind: 'uow', name: `Действие ${i + 1}`, context: '', elaboration: '' },
          bounds: { x, y, width: 164, height: 78 },
        });
      }
    }

    onSubmit(
      {
        kind: 'decompose',
        parentNode: parentNode.id,
        decomposition: decId,
        child: childId,
        title,
        policy: chosenPolicy,
        initialNodes,
      },
      childId,
    );
    onClose();
  };

  const dCopy = WORKBENCH_COPY_RU.bpwin.dialogs;

  return (
    <dialog
      ref={ref}
      data-testid="bpwin-decompose-dialog"
      aria-labelledby="bpwin-decompose-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="workbench-dialog w-[min(30rem,calc(100%-2rem))]"
    >
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
        <h2 id="bpwin-decompose-title" className="text-sm font-semibold text-slate-900">
          {dCopy.decomposeTitle}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={WORKBENCH_COPY_RU.toolbar.closePanel}
          className="workbench-button"
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      <div className="space-y-4 p-4 text-xs">
        <div className="rounded border border-slate-200 bg-slate-50 px-3 py-2">
          <div className="text-[10.5px] font-medium text-slate-500">{dCopy.decomposeParent}</div>
          <div className="font-semibold text-slate-900">{title}</div>
        </div>

        <fieldset className="space-y-1.5">
          <legend className="font-semibold text-slate-800">{dCopy.decomposeNotation}</legend>
          <div className="grid gap-1.5">
            {allowed.map((p) => {
              const meta = labelForPolicy(p);
              const checked = policy === p;
              return (
                <label
                  key={p}
                  className={`flex cursor-pointer items-center gap-2.5 rounded border px-3 py-2 ${
                    checked
                      ? 'border-[#2563eb] bg-blue-50/70 text-slate-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="bpwin-decompose-policy"
                    data-testid={`wizard-policy-${p}`}
                    checked={checked}
                    onChange={() => setPolicy(p)}
                  />
                  <span className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[10.5px] font-semibold">
                    {meta.badge}
                  </span>
                  <span className="font-medium">{meta.title}</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <div className="space-y-2">
          <label className="block space-y-1">
            <span className="font-semibold text-slate-800">{dCopy.decomposeBoxCount}</span>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={0}
                max={8}
                data-testid="wizard-box-count-input"
                value={boxCount}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (Number.isFinite(val)) setBoxCount(Math.max(0, Math.min(8, Math.round(val))));
                }}
                className="w-20 rounded border border-slate-300 px-2 py-1 font-mono text-sm font-semibold tabular-nums"
              />
              <div className="flex flex-wrap gap-1">
                {[0, 2, 3, 4, 5, 6].map((n) => (
                  <button
                    key={n}
                    type="button"
                    data-testid={`wizard-count-pill-${n}`}
                    onClick={() => setBoxCount(n)}
                    className={`h-7 min-w-7 rounded border px-2 font-mono text-xs font-semibold ${
                      boxCount === n
                        ? 'border-[#2563eb] bg-[#2563eb] text-white'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          </label>
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="workbench-button border border-slate-300 bg-white px-3 text-xs"
          >
            {dCopy.cancel}
          </button>
          <button
            type="button"
            data-testid="wizard-submit-button"
            disabled={readOnly || allowed.length === 0}
            onClick={handleConfirm}
            className="workbench-button workbench-button-primary px-4 text-xs"
          >
            {dCopy.decomposeSubmit}
          </button>
        </div>
      </div>
    </dialog>
  );
}
