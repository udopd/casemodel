'use client';

import { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Coins,
  Database,
  FileCode2,
  FileText,
  Folder,
  FolderOpen,
  GitFork,
  Network,
  Users,
} from 'lucide-react';
import type { DiagramId, EntityId, NodeId } from '../../core/schema/common/ids';
import { deriveDisplayCodes } from '../../core/schema/process/display-codes';
import { CATALOG } from '../../i18n/catalog';
import { useWorkbenchRuntime, useWorkbenchSelector } from './WorkbenchContext';

export function ModelExplorer() {
  const { store } = useWorkbenchRuntime();
  const locale = useWorkbenchSelector((s) => s.locale);
  const doc = useWorkbenchSelector((s) => s.doc);
  const showExplorer = useWorkbenchSelector((s) => s.showExplorer);
  const explorerTab = useWorkbenchSelector((s) => s.explorerTab);
  const activeWindowId = useWorkbenchSelector((s) => s.activeWindowId);
  const validationState = useWorkbenchSelector((s) => s.validationState);

  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const t = CATALOG[locale].explorer;
  const model = doc.models[0];
  const codes = useMemo(() => deriveDisplayCodes(model), [model]);

  const diagSeverity = useMemo(() => {
    const map = new Map<DiagramId, 'error' | 'warning'>();
    if (validationState.status === 'errors' || validationState.status === 'warnings') {
      for (const iss of validationState.issues) {
        const curr = map.get(iss.diagramId);
        if (iss.severity === 'error' || !curr) {
          map.set(iss.diagramId, iss.severity);
        }
      }
    }
    return map;
  }, [validationState]);

  if (!showExplorer) return null;

  const diagramMap = new Map(model.diagrams.map((d) => [d.id, d]));
  const decompByParentNode = new Map<NodeId, DiagramId>();
  for (const dec of model.decompositions) {
    decompByParentNode.set(dec.parentNode, dec.child);
  }

  const toggleNode = (key: string) =>
    setCollapsed((prev) => ({ ...prev, [key]: !prev[key] }));

  const renderDiagramBranch = (diagId: DiagramId, depth: number): React.ReactNode => {
    const diag = diagramMap.get(diagId);
    if (!diag) return null;
    const childDecomps = diag.nodes
      .map((n) => decompByParentNode.get(n.id))
      .filter((id): id is DiagramId => Boolean(id));
    const hasKids = childDecomps.length > 0;
    const isOpen = !collapsed[diagId];
    const isActive = activeWindowId === diagId;
    const sev = diagSeverity.get(diagId);
    const code = codes.diagramCodes[diagId] ?? '';

    return (
      <div key={diagId}>
        <div
          data-testid={`explorer-diag-${diagId}`}
          onClick={() => store.getState().openDiagramWindow(diagId)}
          style={{ paddingLeft: `${depth * 14 + 4}px` }}
          className={`flex items-center gap-1 py-0.5 pr-1.5 text-xs cursor-pointer select-none ${
            isActive ? 'bg-[#0A246A] text-white' : 'hover:bg-slate-200 text-slate-900'
          }`}
        >
          {hasKids ? (
            <button
              type="button"
              onClick={(ev) => {
                ev.stopPropagation();
                toggleNode(diagId);
              }}
              className="w-3.5 h-3.5 flex items-center justify-center shrink-0"
            >
              {isOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
            </button>
          ) : (
            <span className="w-3.5 inline-block shrink-0" />
          )}
          {isOpen && hasKids ? (
            <FolderOpen className="w-3.5 h-3.5 shrink-0 text-amber-600" />
          ) : (
            <Folder className="w-3.5 h-3.5 shrink-0 text-amber-600" />
          )}
          <span className="bpwin-mono text-[10px] opacity-80 shrink-0">{code}</span>
          <span className="truncate flex-1">{diag.title}</span>
          <span className="text-[9px] bpwin-mono opacity-75">{diag.notation === 'IDEF3_OSTN' ? 'OSTN' : diag.notation}</span>
          {sev === 'error' && <AlertCircle className="w-3 h-3 text-red-500 shrink-0" />}
          {sev === 'warning' && <AlertTriangle className="w-3 h-3 text-amber-500 shrink-0" />}
        </div>
        {hasKids && isOpen && childDecomps.map((cid) => renderDiagramBranch(cid, depth + 1))}
      </div>
    );
  };

  const feoDiagrams = model.diagrams.filter((d) => d.notation === 'FEO');
  const nodeTreeDiagrams = model.diagrams.filter((d) => d.notation === 'NODE_TREE');
  const textOnlyDiagrams = model.diagrams.filter((d) => d.notation === 'TEXT_ONLY');
  const orgChartDiagrams = model.diagrams.filter((d) => d.notation === 'ORG_CHART');
  const flows = model.dictionary.filter((c) => c.kind === 'flow');
  const externals = model.dictionary.filter((c) => c.kind === 'external');
  const stores = model.dictionary.filter((c) => c.kind === 'store');

  const renderActivityBranch = (dId: DiagramId, depth: number) => {
    const diag = diagramMap.get(dId);
    if (!diag) return null;
    const workNodes = diag.nodes.filter(
      (n) => n.kind === 'activity' || n.kind === 'process' || n.kind === 'uow',
    );
    return workNodes.map((n) => {
      const childId = decompByParentNode.get(n.id);
      const actKey = `act:${n.id}`;
      const isOpen = !collapsed[actKey];
      const name = 'name' in n ? n.name : '';
      return (
        <div key={n.id}>
          <div
            onClick={() => store.getState().navigateToSubject(dId, n.id as EntityId)}
            onDoubleClick={() =>
              store.getState().setActiveDialog({ kind: 'nodeProps', diagramId: dId, nodeId: n.id })
            }
            style={{ paddingLeft: `${depth * 14 + 4}px` }}
            className="flex items-center gap-1 py-0.5 pr-1.5 text-xs cursor-pointer hover:bg-slate-200 text-slate-900"
          >
            {childId ? (
              <button
                type="button"
                onClick={(ev) => {
                  ev.stopPropagation();
                  toggleNode(actKey);
                }}
                className="w-3.5 h-3.5 flex items-center justify-center shrink-0"
              >
                {isOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
              </button>
            ) : (
              <span className="w-3.5 inline-block shrink-0" />
            )}
            <GitFork className="w-3 h-3 text-blue-800 shrink-0" />
            <span className="bpwin-mono text-[10px] text-slate-500 shrink-0">
              {codes.nodeCodes[n.id]}
            </span>
            <span className="truncate">{name}</span>
          </div>
          {childId && isOpen && renderActivityBranch(childId, depth + 1)}
        </div>
      );
    });
  };

  return (
    <aside
      data-testid="model-explorer"
      className="w-[248px] shrink-0 bpwin-raised flex flex-col select-none"
    >
      <div className="bpwin-titlebar-active px-2 py-0.5 text-[11px] font-semibold flex items-center justify-between">
        <span>{t.title}</span>
      </div>

      {/* Classic 3-Tab BPwin 4.1 Model Explorer: Activities | Diagrams | Objects */}
      <div className="flex items-end px-1 pt-1 gap-0.5 border-b border-[#808080] bg-[#D4D0C8]">
        <button
          type="button"
          data-testid="explorer-tab-activities"
          data-active={explorerTab === 'activities'}
          onClick={() => store.getState().setExplorerTab('activities')}
          className="bpwin-tab"
        >
          {locale === 'ru' ? 'Работы' : 'Activities'}
        </button>
        <button
          type="button"
          data-testid="explorer-tab-diagrams"
          data-active={explorerTab === 'diagrams'}
          onClick={() => store.getState().setExplorerTab('diagrams')}
          className="bpwin-tab"
        >
          {t.diagramsTab}
        </button>
        <button
          type="button"
          data-testid="explorer-tab-objects"
          data-active={explorerTab === 'objects'}
          onClick={() => store.getState().setExplorerTab('objects')}
          className="bpwin-tab"
        >
          {t.objectsTab}
        </button>
      </div>

      <div className="flex-1 bpwin-sunken m-1 overflow-y-auto bg-white p-1">
        {explorerTab === 'activities' ? (
          <div className="space-y-0.5">{renderActivityBranch(model.root, 0)}</div>
        ) : explorerTab === 'diagrams' ? (
          <div className="space-y-1">
            {renderDiagramBranch(model.root, 0)}

            {feoDiagrams.length > 0 && (
              <div className="pt-1 border-t border-slate-200">
                <div className="px-1 text-[10px] font-semibold uppercase text-slate-500">
                  {t.feoGroup}
                </div>
                {feoDiagrams.map((d) => (
                  <div
                    key={d.id}
                    onClick={() => store.getState().openDiagramWindow(d.id)}
                    className={`flex items-center gap-1.5 px-2 py-0.5 text-xs cursor-pointer ${
                      activeWindowId === d.id ? 'bg-[#0A246A] text-white' : 'hover:bg-slate-200'
                    }`}
                  >
                    <FileCode2 className="w-3.5 h-3.5 text-purple-700 shrink-0" />
                    <span className="bpwin-mono text-[10px]">{codes.diagramCodes[d.id]}</span>
                    <span className="truncate">{d.title}</span>
                  </div>
                ))}
              </div>
            )}

            {nodeTreeDiagrams.length > 0 && (
              <div className="pt-1 border-t border-slate-200">
                <div className="px-1 text-[10px] font-semibold uppercase text-slate-500">
                  {t.nodeTreesGroup}
                </div>
                {nodeTreeDiagrams.map((d) => (
                  <div
                    key={d.id}
                    onClick={() => store.getState().openDiagramWindow(d.id)}
                    className={`flex items-center gap-1.5 px-2 py-0.5 text-xs cursor-pointer ${
                      activeWindowId === d.id ? 'bg-[#0A246A] text-white' : 'hover:bg-slate-200'
                    }`}
                  >
                    <Network className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    <span className="bpwin-mono text-[10px]">{codes.diagramCodes[d.id]}</span>
                    <span className="truncate">{d.title}</span>
                  </div>
                ))}
              </div>
            )}

            {textOnlyDiagrams.length > 0 && (
              <div className="pt-1 border-t border-slate-200">
                <div className="px-1 text-[10px] font-semibold uppercase text-slate-500">
                  {locale === 'ru' ? 'Текстовые (Text-Only)' : 'Text-Only'}
                </div>
                {textOnlyDiagrams.map((d) => (
                  <div
                    key={d.id}
                    onClick={() => store.getState().openDiagramWindow(d.id)}
                    className={`flex items-center gap-1.5 px-2 py-0.5 text-xs cursor-pointer ${
                      activeWindowId === d.id ? 'bg-[#0A246A] text-white' : 'hover:bg-slate-200'
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                    <span className="bpwin-mono text-[10px]">{codes.diagramCodes[d.id]}</span>
                    <span className="truncate">{d.title}</span>
                  </div>
                ))}
              </div>
            )}

            {orgChartDiagrams.length > 0 && (
              <div className="pt-1 border-t border-slate-200">
                <div className="px-1 text-[10px] font-semibold uppercase text-slate-500">
                  {locale === 'ru' ? 'Оргструктуры (Org Charts)' : 'Org Charts'}
                </div>
                {orgChartDiagrams.map((d) => (
                  <div
                    key={d.id}
                    onClick={() => store.getState().openDiagramWindow(d.id)}
                    className={`flex items-center gap-1.5 px-2 py-0.5 text-xs cursor-pointer ${
                      activeWindowId === d.id ? 'bg-[#0A246A] text-white' : 'hover:bg-slate-200'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                    <span className="bpwin-mono text-[10px]">{codes.diagramCodes[d.id]}</span>
                    <span className="truncate">{d.title}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-2 text-xs">
            <div>
              <div className="font-semibold text-[11px] text-slate-700 px-1 flex items-center gap-1">
                <GitFork className="w-3 h-3" /> {t.activitiesGroup}
              </div>
              {model.diagrams.flatMap((d) =>
                d.nodes
                  .filter((n) => n.kind === 'activity' || n.kind === 'process' || n.kind === 'uow')
                  .map((n) => (
                    <div
                      key={n.id}
                      onClick={() => store.getState().navigateToSubject(d.id, n.id as EntityId)}
                      className="pl-4 pr-1 py-0.5 hover:bg-slate-200 cursor-pointer flex items-center gap-1.5"
                    >
                      <span className="bpwin-mono text-[10px] text-slate-500">
                        {codes.nodeCodes[n.id]}
                      </span>
                      <span className="truncate">{'name' in n ? n.name : ''}</span>
                    </div>
                  )),
              )}
            </div>
            <div>
              <div className="font-semibold text-[11px] text-slate-700 px-1">{t.arrowsGroup}</div>
              {flows.map((c) => (
                <div
                  key={c.id}
                  onClick={() => store.getState().setActiveDialog({ kind: 'dictionary', tab: 'flow' })}
                  className="pl-4 pr-1 py-0.5 hover:bg-slate-200 cursor-pointer truncate"
                >
                  {c.name}
                </div>
              ))}
            </div>
            {externals.length > 0 && (
              <div>
                <div className="font-semibold text-[11px] text-slate-700 px-1 flex items-center gap-1">
                  <Users className="w-3 h-3" /> {t.externalsGroup}
                </div>
                {externals.map((c) => (
                  <div
                    key={c.id}
                    onClick={() =>
                      store.getState().setActiveDialog({ kind: 'dictionary', tab: 'external' })
                    }
                    className="pl-4 pr-1 py-0.5 hover:bg-slate-200 cursor-pointer truncate"
                  >
                    {c.name}
                  </div>
                ))}
              </div>
            )}
            {stores.length > 0 && (
              <div>
                <div className="font-semibold text-[11px] text-slate-700 px-1 flex items-center gap-1">
                  <Database className="w-3 h-3" /> {t.storesGroup}
                </div>
                {stores.map((c) => (
                  <div
                    key={c.id}
                    onClick={() =>
                      store.getState().setActiveDialog({ kind: 'dictionary', tab: 'store' })
                    }
                    className="pl-4 pr-1 py-0.5 hover:bg-slate-200 cursor-pointer truncate"
                  >
                    {c.name}
                  </div>
                ))}
              </div>
            )}
            {(model.roles ?? []).length > 0 && (
              <div>
                <div className="font-semibold text-[11px] text-slate-700 px-1 flex items-center gap-1">
                  <Users className="w-3 h-3" /> {locale === 'ru' ? 'Роли' : 'Roles'}
                </div>
                {(model.roles ?? []).map((r) => (
                  <div
                    key={r.id}
                    onClick={() => store.getState().setActiveDialog({ kind: 'rolesSwimLanes' })}
                    className="pl-4 pr-1 py-0.5 hover:bg-slate-200 cursor-pointer truncate"
                  >
                    {r.name}
                  </div>
                ))}
              </div>
            )}
            {(model.costCenters ?? []).length > 0 && (
              <div>
                <div className="font-semibold text-[11px] text-slate-700 px-1 flex items-center gap-1">
                  <Coins className="w-3 h-3" /> {locale === 'ru' ? 'Центры затрат (ABC)' : 'Cost Centers'}
                </div>
                {(model.costCenters ?? []).map((cc) => (
                  <div
                    key={cc.id}
                    onClick={() => store.getState().setActiveDialog({ kind: 'abcCosting' })}
                    className="pl-4 pr-1 py-0.5 hover:bg-slate-200 cursor-pointer truncate"
                  >
                    {cc.name}
                  </div>
                ))}
              </div>
            )}
            {(model.entities ?? []).length > 0 && (
              <div>
                <div className="font-semibold text-[11px] text-slate-700 px-1 flex items-center gap-1">
                  <Database className="w-3 h-3" /> {locale === 'ru' ? 'Сущности (ERwin)' : 'Entities'}
                </div>
                {(model.entities ?? []).map((ent) => (
                  <div
                    key={ent.id}
                    onClick={() => store.getState().setActiveDialog({ kind: 'entityEditor', tab: 'entities' })}
                    className="pl-4 pr-1 py-0.5 hover:bg-slate-200 cursor-pointer truncate"
                  >
                    {ent.name}
                  </div>
                ))}
              </div>
            )}
            {(model.resources ?? []).length > 0 && (
              <div>
                <div className="font-semibold text-[11px] text-slate-700 px-1 flex items-center gap-1">
                  <Coins className="w-3 h-3" /> {locale === 'ru' ? 'Ресурсы' : 'Resources'}
                </div>
                {(model.resources ?? []).map((res) => (
                  <div
                    key={res.id}
                    onClick={() => store.getState().setActiveDialog({ kind: 'entityEditor', tab: 'resources' })}
                    className="pl-4 pr-1 py-0.5 hover:bg-slate-200 cursor-pointer truncate"
                  >
                    {res.name}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
