'use client';

import type { JunctionOp, Notation } from '@/core/schema';
import type { CanvasTool } from '@/store/workbench-store';
import { JUNCTION_OP_LABELS_RU, WORKBENCH_COPY_RU } from '@/i18n/ru';
import {
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpFromLine,
  ArrowUpRight,
  BookOpen,
  Database,
  GitFork,
  LayoutGrid,
  MousePointer2,
  Parentheses,
  SlidersHorizontal,
  Square,
  SquareStack,
  type LucideIcon,
} from 'lucide-react';

export interface ToolboxPaletteProps {
  notation: Notation;
  activeTool: CanvasTool;
  selectedJunctionOp: JunctionOp;
  defaultIdef3RelationKind: 'precedence' | 'relational' | 'objectFlow';
  hasAutoLayout: boolean;
  readOnly: boolean;
  canGoParent: boolean;
  canGoOrDecomposeChild: boolean;
  canGoSibling: boolean;
  onSelectTool: (tool: CanvasTool) => void;
  onCreateBoundary: () => void;
  onChangeJunctionOp: (op: JunctionOp) => void;
  onOpenJunctionPicker: () => void;
  onChangeDefaultIdef3RelationKind: (kind: 'precedence' | 'relational' | 'objectFlow') => void;
  onAutoLayout: () => void;
  onGoParent: () => void;
  onGoOrDecomposeChild: () => void;
  onGoSibling: () => void;
  onOpenDictionary: () => void;
}

const toolbar = WORKBENCH_COPY_RU.toolbar;
const copy = WORKBENCH_COPY_RU.palette;
const bpPal = WORKBENCH_COPY_RU.bpwin.palette;

interface Tool {
  id: string;
  tool: CanvasTool;
  name: string;
  caption: string;
  icon: LucideIcon;
}

const notationTools: Record<Notation, Tool[]> = {
  IDEF0: [{ id: 'add-node-button', tool: 'addActivity', name: toolbar.addNode, caption: copy.activity, icon: Square }],
  DFD: [
    { id: 'add-node-button', tool: 'addProcess', name: toolbar.addProcess, caption: copy.process, icon: Square },
    { id: 'add-external-button', tool: 'addExternal', name: toolbar.addExternal, caption: copy.external, icon: SquareStack },
    { id: 'add-store-button', tool: 'addStore', name: toolbar.addStore, caption: copy.store, icon: Database },
  ],
  IDEF3: [
    { id: 'add-node-button', tool: 'addUow', name: toolbar.addUow, caption: copy.uow, icon: Square },
    { id: 'add-junction-button', tool: 'addJunction', name: toolbar.addJunction, caption: copy.junction, icon: GitFork },
    { id: 'add-referent-button', tool: 'addReferent', name: toolbar.addReferent, caption: copy.referent, icon: SquareStack },
  ],
};

export function ToolboxPalette({
  notation,
  activeTool,
  selectedJunctionOp,
  defaultIdef3RelationKind,
  hasAutoLayout,
  readOnly,
  canGoParent,
  canGoOrDecomposeChild,
  canGoSibling,
  onSelectTool,
  onCreateBoundary,
  onChangeJunctionOp,
  onOpenJunctionPicker,
  onChangeDefaultIdef3RelationKind,
  onAutoLayout,
  onGoParent,
  onGoOrDecomposeChild,
  onGoSibling,
  onOpenDictionary,
}: ToolboxPaletteProps) {
  function renderTool({ id, tool, name, caption, icon: Icon }: Tool) {
    return (
      <button
        key={id}
        type="button"
        data-testid={id}
        title={name}
        aria-label={name}
        aria-pressed={activeTool === tool}
        disabled={readOnly && tool !== 'select'}
        onClick={() => onSelectTool(tool)}
        className="workbench-tool workbench-labeled-tool"
      >
        <Icon size={17} aria-hidden="true" className="shrink-0" />
        <span className="hidden lg:inline">{caption}</span>
      </button>
    );
  }

  return (
    <nav
      data-testid="bpwin-toolbox"
      aria-label={toolbar.primaryTool}
      className="flex w-13 shrink-0 flex-col items-center gap-1 overflow-y-auto border-r border-slate-200 bg-white px-1.5 py-2 lg:w-29 lg:items-stretch xl:w-33"
    >
      {renderTool({
        id: 'select-tool',
        tool: 'select',
        name: toolbar.selectTool,
        caption: copy.select,
        icon: MousePointer2,
      })}
      {renderTool({
        id: 'connect-tool',
        tool: 'connect',
        name: toolbar.connectTool,
        caption: copy.arrow,
        icon: ArrowRight,
      })}
      {notation !== 'IDEF3' &&
        renderTool({
          id: 'tunnel-tool',
          tool: 'tunnel',
          name: toolbar.tunnelTool,
          caption: bpPal.tunnel,
          icon: Parentheses,
        })}

      <hr className="my-1 w-full border-slate-200" />
      {notationTools[notation].map(renderTool)}

      {notation === 'IDEF3' ? (
        <div className="w-full space-y-1">
          <select
            disabled={readOnly}
            aria-label={copy.junctionType}
            title={copy.junctionType}
            value={selectedJunctionOp}
            onChange={(event) => {
              const op = Object.keys(JUNCTION_OP_LABELS_RU).find(
                (key) => key === event.target.value,
              ) as JunctionOp | undefined;
              if (op) onChangeJunctionOp(op);
            }}
            className="w-full rounded border border-slate-300 bg-white px-0.5 py-1 text-[11px]"
          >
            {Object.entries(JUNCTION_OP_LABELS_RU).map(([op, label]) => (
              <option key={op} value={op}>
                {label}
              </option>
            ))}
          </select>
          <button
            type="button"
            data-testid="open-junction-picker-button"
            disabled={readOnly}
            title={bpPal.junctionPicker}
            onClick={onOpenJunctionPicker}
            className="workbench-tool workbench-labeled-tool"
          >
            <SlidersHorizontal size={15} aria-hidden="true" className="shrink-0" />
            <span className="hidden lg:inline">{bpPal.junctionPicker}</span>
          </button>
          <select
            disabled={readOnly}
            aria-label={bpPal.idef3ArrowDefault}
            title={bpPal.idef3ArrowDefault}
            value={defaultIdef3RelationKind}
            onChange={(e) =>
              onChangeDefaultIdef3RelationKind(
                e.target.value as 'precedence' | 'relational' | 'objectFlow',
              )
            }
            className="w-full rounded border border-slate-300 bg-white px-0.5 py-1 text-[11px]"
          >
            <option value="precedence">Предшеств.</option>
            <option value="relational">Связь</option>
            <option value="objectFlow">Объектная</option>
          </select>
        </div>
      ) : (
        <button
          type="button"
          data-testid="add-boundary-button"
          title={toolbar.addBoundary}
          aria-label={toolbar.addBoundary}
          onClick={onCreateBoundary}
          disabled={readOnly}
          className="workbench-tool workbench-labeled-tool"
        >
          <ArrowUpRight size={17} aria-hidden="true" className="shrink-0" />
          <span className="hidden lg:inline">{copy.boundary}</span>
        </button>
      )}

      <hr className="my-1 w-full border-slate-200" />
      <button
        type="button"
        data-testid="toolbox-parent-button"
        title={toolbar.goToParent}
        aria-label={toolbar.goToParent}
        disabled={!canGoParent}
        onClick={onGoParent}
        className="workbench-tool workbench-labeled-tool"
      >
        <ArrowUpFromLine size={15} aria-hidden="true" className="shrink-0" />
        <span className="hidden lg:inline">Родитель</span>
      </button>
      <button
        type="button"
        data-testid="toolbox-child-button"
        title={toolbar.goToChild}
        aria-label={toolbar.goToChild}
        disabled={!canGoOrDecomposeChild}
        onClick={onGoOrDecomposeChild}
        className="workbench-tool workbench-labeled-tool"
      >
        <ArrowDownToLine size={15} aria-hidden="true" className="shrink-0" />
        <span className="hidden lg:inline">Дочерняя</span>
      </button>
      <button
        type="button"
        data-testid="toolbox-sibling-button"
        title={toolbar.goToSibling}
        aria-label={toolbar.goToSibling}
        disabled={!canGoSibling}
        onClick={onGoSibling}
        className="workbench-tool workbench-labeled-tool"
      >
        <ArrowLeftRight size={15} aria-hidden="true" className="shrink-0" />
        <span className="hidden lg:inline">{bpPal.sibling}</span>
      </button>
      <button
        type="button"
        data-testid="toolbox-dictionary-button"
        title={bpPal.dictionary}
        aria-label={bpPal.dictionary}
        onClick={onOpenDictionary}
        className="workbench-tool workbench-labeled-tool"
      >
        <BookOpen size={15} aria-hidden="true" className="shrink-0" />
        <span className="hidden lg:inline">{bpPal.dictionary}</span>
      </button>

      {hasAutoLayout && (
        <>
          <hr className="my-1 w-full border-slate-200" />
          <button
            type="button"
            data-testid="auto-layout-button"
            title={toolbar.autoLayout}
            aria-label={toolbar.autoLayout}
            onClick={onAutoLayout}
            disabled={readOnly}
            className="workbench-tool workbench-labeled-tool"
          >
            <LayoutGrid size={17} aria-hidden="true" className="shrink-0" />
            <span className="hidden lg:inline">{copy.layout}</span>
          </button>
        </>
      )}
    </nav>
  );
}
