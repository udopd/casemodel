'use client';

import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { AlertCircle, AlertTriangle } from 'lucide-react';
import { asEntityId, type DiagramId } from '../../core/schema/common/ids';
import { deriveDisplayCodes } from '../../core/schema/process/display-codes';
import { CATALOG } from '../../i18n/catalog';
import type { ActiveDialog } from '../../store/workbench-store';
import { useWorkbenchRuntime, useWorkbenchSelector } from './WorkbenchContext';
import './model-explorer.css';

type Action = { label: string; run: () => void };
type Item = {
  key: string;
  label: string;
  icon: 'model' | 'folder' | 'activity' | 'diagram' | 'object';
  testId?: string;
  selected?: boolean;
  decomposed?: boolean;
  severity?: 'error' | 'warning';
  children?: Item[];
  select?: () => void;
  actions?: Action[];
};
type Popup = { x: number; y: number; owner: HTMLElement; actions: Action[] };
const tabs = ['activities', 'diagrams', 'objects'] as const;

export function ModelExplorer() {
  const { store } = useWorkbenchRuntime();
  const locale = useWorkbenchSelector((s) => s.locale);
  const model = useWorkbenchSelector((s) => s.doc.models[0]);
  const visible = useWorkbenchSelector((s) => s.showExplorer);
  const tab = useWorkbenchSelector((s) => s.explorerTab);
  const active = useWorkbenchSelector((s) => s.activeWindowId);
  const selection = useWorkbenchSelector((s) => s.selection);
  const validation = useWorkbenchSelector((s) => s.validationState);
  const codes = useMemo(() => deriveDisplayCodes(model), [model]);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [cursor, setCursor] = useState('');
  const [popup, setPopup] = useState<Popup | null>(null);
  const [width, setWidth] = useState(180);
  const tree = useRef<HTMLDivElement>(null);
  if (!visible) return null;

  const ru = locale === 'ru';
  const t = CATALOG[locale].explorer;
  const titles = {
    activities: ru ? 'Работы' : 'Activities',
    diagrams: t.diagramsTab,
    objects: t.objectsTab,
  };
  const show = (dialog: ActiveDialog) => () => store.getState().setActiveDialog(dialog);
  const properties = (dialog: ActiveDialog): Action => ({
    label: ru ? 'Свойства…' : 'Properties…',
    run: show(dialog),
  });
  const diagrams = new Map(model.diagrams.map((d) => [d.id, d]));
  const children = new Map(model.decompositions.map((d) => [d.parentNode, d.child]));
  const severity = new Map<DiagramId, 'error' | 'warning'>();
  if (validation.status === 'errors' || validation.status === 'warnings') {
    for (const issue of validation.issues) {
      if (severity.get(issue.diagramId) !== 'error') severity.set(issue.diagramId, issue.severity);
    }
  }

  function activities(id: DiagramId, recursive: boolean): Item[] {
    const diagram = diagrams.get(id);
    if (!diagram) return [];
    return diagram.nodes.flatMap((node): Item[] => {
      if (node.kind !== 'activity' && node.kind !== 'process' && node.kind !== 'uow') return [];
      const child = children.get(node.id);
      const subject = asEntityId(node.id);
      return [
        {
          key: 'activity-' + node.id,
          label: [codes.nodeCodes[node.id], node.name].filter(Boolean).join(' '),
          icon: 'activity',
          decomposed: Boolean(child),
          selected: selection?.diagramId === id && selection.ids.includes(subject),
          children: recursive && child ? activities(child, true) : [],
          select: () => store.getState().navigateToSubject(id, subject),
          actions: [
            properties({ kind: 'nodeProps', diagramId: id, nodeId: node.id }),
            child
              ? {
                  label: ru ? 'Открыть декомпозицию' : 'Open decomposition',
                  run: () => store.getState().openDiagramWindow(child),
                }
              : {
                  label: CATALOG[locale].diagramMenu.decompose,
                  run: show({ kind: 'decompose', nodeId: node.id }),
                },
          ],
        },
      ];
    });
  }

  function diagramItems(id: DiagramId): Item[] {
    const diagram = diagrams.get(id);
    if (!diagram) return [];
    const notation = diagram.notation === 'IDEF3_OSTN' ? 'OSTN' : diagram.notation;
    return [
      {
        key: 'diagram-' + id,
        testId: 'explorer-diag-' + id,
        label: [codes.diagramCodes[id], diagram.title, '(' + notation + ')']
          .filter(Boolean)
          .join(' '),
        icon: 'diagram',
        severity: severity.get(id),
        selected: active === id,
        select: () => store.getState().openDiagramWindow(id),
        actions: [properties({ kind: 'diagramProps', diagramId: id })],
        children: diagram.nodes.flatMap((node) => {
          const child = children.get(node.id);
          return child ? diagramItems(child) : [];
        }),
      },
    ];
  }

  function contents(): Item[] {
    if (tab === 'activities') return activities(model.root, true);
    if (tab === 'diagrams') {
      const result = diagramItems(model.root);
      for (const [notation, label] of Object.entries({
        FEO: t.feoGroup,
        NODE_TREE: t.nodeTreesGroup,
        TEXT_ONLY: ru ? 'Текстовые диаграммы' : 'Text-Only',
        ORG_CHART: ru ? 'Оргструктуры' : 'Org Charts',
      })) {
        const items = model.diagrams
          .filter((d) => d.notation === notation)
          .flatMap((d) => diagramItems(d.id));
        if (items.length) result.push({ key: notation, label, icon: 'folder', children: items });
      }
      return result;
    }
    const groups: Item[] = [
      {
        key: 'works',
        label: t.activitiesGroup,
        icon: 'folder',
        children: model.diagrams.flatMap((d) => activities(d.id, false)),
      },
    ];
    function group(
      key: string,
      label: string,
      entries: readonly { id: string; name: string }[],
      dialog: ActiveDialog,
    ) {
      if (!entries.length && key !== 'flow') return;
      groups.push({
        key,
        label,
        icon: 'folder',
        children: entries.map((entry) => ({
          key: key + '-' + entry.id,
          label: entry.name,
          icon: 'object',
          select: show(dialog),
          actions: [properties(dialog)],
        })),
      });
    }
    for (const kind of ['flow', 'external', 'store'] as const) {
      group(
        kind,
        { flow: t.arrowsGroup, external: t.externalsGroup, store: t.storesGroup }[kind],
        model.dictionary.filter((entry) => entry.kind === kind),
        { kind: 'dictionary', tab: kind },
      );
    }
    group('roles', ru ? 'Роли' : 'Roles', model.roles ?? [], { kind: 'rolesSwimLanes' });
    group('costs', ru ? 'Центры затрат (ABC)' : 'Cost Centers', model.costCenters ?? [], {
      kind: 'abcCosting',
    });
    group('entities', ru ? 'Сущности (ERwin)' : 'Entities', model.entities ?? [], {
      kind: 'entityEditor',
      tab: 'entities',
    });
    group('resources', ru ? 'Ресурсы' : 'Resources', model.resources ?? [], {
      kind: 'entityEditor',
      tab: 'resources',
    });
    return groups;
  }

  const rows: { item: Item; parent: number; lines: boolean[]; size: number; position: number }[] =
    [];
  function append(items: Item[], parent: number, lines: boolean[]) {
    items.forEach((item, index) => {
      const row = rows.length;
      rows.push({ item, parent, lines, size: items.length, position: index + 1 });
      if (item.children && !collapsed[item.key])
        append(item.children, row, [...lines, index < items.length - 1]);
    });
  }
  append(
    [
      {
        key: 'root-' + tab,
        label: model.title,
        icon: 'model',
        children: contents(),
        actions: [properties({ kind: 'modelProps' })],
      },
    ],
    -1,
    [],
  );
  const focused = rows.some(({ item }) => item.key === cursor)
    ? cursor
    : (rows.find(({ item }) => item.selected)?.item.key ?? 'root-' + tab);
  const toggle = (key: string) => setCollapsed((prev) => ({ ...prev, [key]: !prev[key] }));
  const focus = (index: number) =>
    tree.current?.querySelectorAll<HTMLElement>('[role=treeitem]')[index]?.focus();
  function navigate(event: KeyboardEvent<HTMLDivElement>, index: number) {
    const row = rows[index];
    if (!row) return;
    const { item, parent } = row;
    const branch = Boolean(item.children?.length);
    switch (event.key) {
      case 'ArrowDown':
        focus(index + 1);
        break;
      case 'ArrowUp':
        focus(index - 1);
        break;
      case 'Home':
        focus(0);
        break;
      case 'End':
        focus(rows.length - 1);
        break;
      case 'ArrowRight':
        if (branch && collapsed[item.key]) toggle(item.key);
        else if (branch) focus(index + 1);
        break;
      case 'ArrowLeft':
        if (branch && !collapsed[item.key]) toggle(item.key);
        else focus(parent);
        break;
      case 'Enter':
      case ' ':
        if (event.altKey) item.actions?.[0]?.run();
        else if (item.select) item.select();
        else if (branch) toggle(item.key);
        else item.actions?.[0]?.run();
        break;
      default:
        return;
    }
    event.preventDefault();
    event.stopPropagation();
  }

  const close = ru ? 'Закрыть навигатор модели' : 'Close Model Explorer';
  const resize = ru ? 'Ширина навигатора модели' : 'Model Explorer width';
  const clamp = (value: number) => Math.max(145, Math.min(560, value));
  return (
    <aside
      data-testid="model-explorer"
      className="bp-explorer"
      aria-label={t.title}
      style={{ width }}
    >
      <div className="be-grip">
        <button
          type="button"
          className="bpwin-btn"
          title={close}
          aria-label={close}
          onClick={() => store.getState().togglePanel('explorer')}
        >
          ×
        </button>
      </div>
      <div
        role="tabpanel"
        id="be-panel"
        aria-labelledby={'be-' + tab}
        className="be-panel bpwin-sunken"
      >
        <div ref={tree} role="tree" aria-label={titles[tab]} key={tab}>
          {rows.map(({ item, lines, position, size }, index) => {
            const branch = Boolean(item.children?.length);
            const open = branch && !collapsed[item.key];
            const issue =
              item.severity === 'error'
                ? ru
                  ? 'Ошибка'
                  : 'Error'
                : item.severity
                  ? ru
                    ? 'Предупреждение'
                    : 'Warning'
                  : '';
            return (
              <div
                key={item.key}
                role="treeitem"
                className="be-row"
                data-testid={item.testId}
                aria-label={[item.label, issue].filter(Boolean).join(', ')}
                title={item.label}
                aria-level={lines.length + 1}
                aria-posinset={position}
                aria-setsize={size}
                aria-expanded={branch ? open : undefined}
                aria-selected={item.selected}
                tabIndex={focused === item.key ? 0 : -1}
                onFocus={() => setCursor(item.key)}
                onKeyDown={(e) => navigate(e, index)}
                onClick={(e) => {
                  e.currentTarget.focus();
                  item.select?.();
                }}
                onDoubleClick={() => item.actions?.[0]?.run()}
                onContextMenu={(e) => {
                  if (!item.actions) return;
                  e.preventDefault();
                  const owner = e.currentTarget;
                  owner.focus();
                  const rect = owner.getBoundingClientRect();
                  setPopup({
                    owner,
                    x: e.clientX || rect.left + 20,
                    y: e.clientY || rect.bottom,
                    actions: item.actions,
                  });
                }}
              >
                {lines.slice(1).map((line, i) => (
                  <span key={i} className={line ? 'be-line' : 'be-space'} />
                ))}
                {lines.length > 0 && <span className="be-elbow" data-last={position === size} />}
                <span
                  className="be-toggle"
                  aria-hidden="true"
                  onDoubleClick={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    e.currentTarget.parentElement?.focus();
                    if (branch) toggle(item.key);
                  }}
                >
                  {branch && <b>{open ? '−' : '+'}</b>}
                </span>
                <span aria-hidden="true" className={'be-icon be-' + item.icon} data-decomposed={item.decomposed} />
                {item.severity === 'error' && <AlertCircle size={13} color="#b00000" />}
                {item.severity === 'warning' && <AlertTriangle size={13} color="#965500" />}
                <span className="be-label">{item.label}</span>
              </div>
            );
          })}
        </div>
      </div>
      <div role="tablist" aria-label={t.title} className="be-tabs">
        {tabs.map((key, index) => (
          <button
            key={key}
            id={'be-' + key}
            type="button"
            role="tab"
            aria-controls="be-panel"
            aria-selected={tab === key}
            tabIndex={tab === key ? 0 : -1}
            data-active={tab === key}
            data-testid={'explorer-tab-' + key}
            title={titles[key]}
            onClick={() => store.getState().setExplorerTab(key)}
            onKeyDown={(e) => {
              const next = {
                ArrowRight: (index + 1) % 3,
                ArrowLeft: (index + 2) % 3,
                Home: 0,
                End: 2,
              }[e.key];
              if (next === undefined) return;
              const nextTab = tabs[next];
              if (!nextTab) return;
              e.preventDefault();
              e.currentTarget.parentElement?.querySelectorAll('button')[next]?.focus();
              store.getState().setExplorerTab(nextTab);
            }}
          >
            <span
              aria-hidden="true"
              className={
                'be-icon be-' +
                { activities: 'model', diagrams: 'diagram', objects: 'objects-tab' }[key]
              }
            />
            {titles[key]}
          </button>
        ))}
      </div>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={resize}
        title={resize}
        aria-valuemin={145}
        aria-valuemax={560}
        aria-valuenow={width}
        tabIndex={0}
        className="be-split"
        onDoubleClick={() => setWidth(180)}
        onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
        onPointerMove={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
          const left = e.currentTarget.parentElement?.getBoundingClientRect().left ?? 0;
          setWidth(clamp(Math.round(e.clientX - left)));
        }}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
          e.preventDefault();
          setWidth(clamp(width + (e.key === 'ArrowLeft' ? -10 : 10)));
        }}
      />
      {popup && (
        <div
          role="menu"
          className="be-menu bpwin-raised"
          style={{
            left: Math.max(0, Math.min(popup.x, window.innerWidth - 202)),
            top: Math.max(0, Math.min(popup.y, window.innerHeight - 52)),
          }}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) setPopup(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              popup.owner.focus();
              setPopup(null);
            } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              const buttons = Array.from(e.currentTarget.querySelectorAll('button'));
              const index = buttons.findIndex((b) => b === e.target);
              buttons[
                (index + (e.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length
              ]?.focus();
            } else return;
            e.stopPropagation();
            e.preventDefault();
          }}
        >
          {popup.actions.map((action, i) => (
            <button
              key={action.label}
              type="button"
              role="menuitem"
              autoFocus={i === 0}
              onClick={() => {
                popup.owner.focus();
                setPopup(null);
                action.run();
              }}
            >
              {action.label}
            </button>
          ))}
        </div>
      )}
    </aside>
  );
}
