'use client';

import { useRef, useState } from 'react';
import { extractSubtreeAsProject } from '../../../core/engine/split-merge';
import { decompositionIdSchema, type NodeId } from '../../../core/schema/common/ids';
import { deriveDisplayCodes } from '../../../core/schema/process/display-codes';
import { decodeProjectDocument } from '../../../core/validators/structure';
import { CATALOG } from '../../../i18n/catalog';
import { useWorkbenchRuntime, useWorkbenchSelector } from '../WorkbenchContext';
import { DialogFrame } from './DialogFrame';

export function ModelSplitMergeDialog({ onClose }: { onClose: () => void }) {
  const { store, ids, clock, downloader } = useWorkbenchRuntime();
  const locale = useWorkbenchSelector((s) => s.locale);
  const doc = useWorkbenchSelector((s) => s.doc);
  const isRu = locale === 'ru';
  const model = doc.models[0];
  const codes = deriveDisplayCodes(model);

  const decomposedNodes = model.decompositions.map((dec) => {
    const diag = model.diagrams.find((d) => d.nodes.some((n) => n.id === dec.parentNode));
    const node = diag?.nodes.find((n) => n.id === dec.parentNode);
    return {
      nodeId: dec.parentNode,
      label: `${codes.nodeCodes[dec.parentNode] ?? ''} — ${node && 'name' in node ? node.name : dec.parentNode}`,
    };
  });

  const leafNodes = model.diagrams.flatMap((d) =>
    d.nodes
      .filter(
        (n) =>
          (n.kind === 'activity' || n.kind === 'process' || n.kind === 'uow') &&
          !model.decompositions.some((dec) => dec.parentNode === n.id),
      )
      .map((n) => ({
        nodeId: n.id,
        label: `${codes.nodeCodes[n.id] ?? ''} — ${'name' in n ? n.name : ''}`,
      })),
  );

  const [splitTarget, setSplitTarget] = useState<NodeId>(decomposedNodes[0]?.nodeId ?? ('' as NodeId));
  const [mergeTarget, setMergeTarget] = useState<NodeId>(leafNodes[0]?.nodeId ?? ('' as NodeId));
  const [msg, setMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleSplit = () => {
    if (!splitTarget) return;
    const subDoc = extractSubtreeAsProject(doc, splitTarget, ids, clock.nowIso());
    if (!subDoc) return;
    downloader.download({
      bytes: new TextEncoder().encode(JSON.stringify(subDoc, null, 2)),
      filename: `${(subDoc.meta.title || 'split').replace(/\s+/g, '_')}.bpw.json`,
      mimeType: 'application/json',
    });
    setMsg(isRu ? 'Поддерево выгружено в отдельный файл .bpw.json.' : 'Subtree exported as standalone .bpw.json.');
  };

  const handleMergeFile = async (file: File) => {
    if (!mergeTarget) return;
    try {
      const parsed = JSON.parse(await file.text()) as unknown;
      const decoded = decodeProjectDocument(parsed);
      if (!decoded.ok) {
        setMsg(isRu ? 'Файл повреждён или несовместим.' : 'Invalid project file.');
        return;
      }
      const res = store.getState().dispatchCommand({
        kind: 'mergeSubtreeModel',
        parentNode: mergeTarget,
        sourceDoc: decoded.value,
        decompositionId: decompositionIdSchema.parse(ids.nextId('dec')),
        idPrefix: ids.nextId('mrg'),
      });
      if (res.ok) {
        setMsg(isRu ? 'Модель успешно присоединена!' : 'Subtree merged successfully!');
      } else {
        setMsg(isRu ? 'Не удалось объединить модели.' : 'Merge failed.');
      }
    } catch {
      setMsg(isRu ? 'Ошибка чтения JSON файла.' : 'JSON read error.');
    }
  };

  return (
    <DialogFrame
      title={isRu ? 'Разделение и слияние моделей (Split / Merge)' : 'Model Split / Merge'}
      onClose={onClose}
      widthClass="w-[540px]"
      testId="dialog-split-merge"
    >
      <div className="space-y-4">
        <div className="bpwin-raised p-2.5 space-y-2">
          <div className="font-semibold">{isRu ? 'Разделить модель (Split Subtree)' : 'Split Subtree into New Model'}</div>
          <div className="flex gap-2">
            <select
              value={splitTarget}
              onChange={(e) => setSplitTarget(e.target.value as NodeId)}
              className="flex-1 bpwin-sunken px-2 py-1 bg-white"
            >
              {decomposedNodes.map((n) => (
                <option key={n.nodeId} value={n.nodeId}>
                  {n.label}
                </option>
              ))}
            </select>
            <button type="button" onClick={handleSplit} className="bpwin-btn px-3 py-1 font-semibold">
              {isRu ? 'Выделить…' : 'Split…'}
            </button>
          </div>
        </div>

        <div className="bpwin-raised p-2.5 space-y-2">
          <div className="font-semibold">{isRu ? 'Присоединить модель (Merge into Leaf Node)' : 'Merge Model into Leaf Activity'}</div>
          <div className="flex gap-2">
            <select
              value={mergeTarget}
              onChange={(e) => setMergeTarget(e.target.value as NodeId)}
              className="flex-1 bpwin-sunken px-2 py-1 bg-white"
            >
              {leafNodes.map((n) => (
                <option key={n.nodeId} value={n.nodeId}>
                  {n.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!mergeTarget}
              onClick={() => fileRef.current?.click()}
              className="bpwin-btn px-3 py-1 font-semibold"
            >
              {isRu ? 'Выбрать .bpw.json…' : 'Choose .bpw.json…'}
            </button>
          </div>
        </div>

        {msg && <div className="p-2 bg-emerald-50 border border-emerald-400 text-emerald-900">{msg}</div>}
      </div>

      <input
        ref={fileRef}
        type="file"
        accept=".json,.bpw.json,application/json"
        className="hidden"
        onChange={(ev) => {
          const f = ev.target.files?.[0];
          if (f) void handleMergeFile(f);
        }}
      />

      <div className="flex justify-end pt-2 border-t border-[#808080]">
        <button type="button" onClick={onClose} className="bpwin-btn px-4 py-1">
          {CATALOG[locale].common.close}
        </button>
      </div>
    </DialogFrame>
  );
}
