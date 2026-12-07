'use client';

import { memo, useState } from 'react';
import { Handle, NodeResizer, Position, type Node, type NodeProps } from '@xyflow/react';
import type { DiagramId, NodeId } from '../../../core/schema/common/ids';
import type { JunctionOp } from '../../../core/schema/process/diagram';
import { useWorkbenchRuntime } from '../../bpwin/WorkbenchContext';

export interface BpwinNodeData extends Record<string, unknown> {
  diagramId?: DiagramId;
  nodeId?: NodeId;
  entityKind:
    | 'activity'
    | 'process'
    | 'external'
    | 'store'
    | 'uow'
    | 'junction'
    | 'referent'
    | 'objectState'
    | 'note'
    | 'orgUnit'
    | 'vertex'
    | 'boundary'
    | 'nodeTreeItem';
  label: string;
  code: string;
  subLabel?: string;
  decomposed?: boolean;
  duplicate?: boolean;
  dfdStyle?: 'ganeSarson' | 'yourdon';
  junctionOp?: JunctionOp;
  junctionIntent?: 'in' | 'out';
  referentType?: 'uow' | 'object' | 'goto' | 'elab' | 'call';
  vertexKind?: 'branch' | 'join';
  boundarySide?: 'left' | 'top' | 'right' | 'bottom';
  tunnelAbove?: boolean;
  unresolved?: boolean;
  hasError?: boolean;
  hasWarning?: boolean;
  fill?: string;
  stroke?: string;
  lineWidth?: number;
  textSize?: number;
  fontWeight?: 'normal' | 'bold';
  fontStyle?: 'normal' | 'italic';
  showIcomCode?: boolean;
  abcCostLabel?: string;
  roleLabel?: string;
  isInlineEditing?: boolean;
}

export type BpwinFlowNode = Node<BpwinNodeData, 'bpwinNode'>;

const HANDLE_CLS =
  '!w-2.5 !h-2.5 !bg-blue-700 !border !border-white !opacity-75 hover:!opacity-100';

function FourSideHandles({ disabled = false }: { disabled?: boolean }) {
  if (disabled) return null;
  return (
    <>
      <Handle id="left" type="source" position={Position.Left} className={HANDLE_CLS} />
      <Handle id="top" type="source" position={Position.Top} className={HANDLE_CLS} />
      <Handle id="right" type="source" position={Position.Right} className={HANDLE_CLS} />
      <Handle id="bottom" type="source" position={Position.Bottom} className={HANDLE_CLS} />
    </>
  );
}

function InlineLabelEditor({
  initialValue,
  diagramId,
  nodeId,
  entityKind,
}: {
  initialValue: string;
  diagramId: DiagramId;
  nodeId: NodeId;
  entityKind: BpwinNodeData['entityKind'];
}) {
  const { store } = useWorkbenchRuntime();
  const [val, setVal] = useState(initialValue);

  const commit = () => {
    const trimmed = val.trim();
    if (trimmed) {
      store.getState().dispatchCommand({
        kind: 'updateNode',
        diagram: diagramId,
        node: nodeId,
        patch: entityKind === 'note' ? { text: trimmed } : { name: trimmed },
      });
    }
    store.getState().setInlineEditingNodeId(null);
  };

  return (
    <textarea
      autoFocus
      data-testid="inline-node-editor"
      value={val}
      onChange={(e) => setVal(e.target.value)}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onBlur={commit}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          commit();
        } else if (e.key === 'Escape') {
          store.getState().setInlineEditingNodeId(null);
        }
      }}
      className="w-full h-full resize-none bg-amber-50 border border-blue-700 text-center text-xs p-1 focus:outline-none"
    />
  );
}

export const BpwinNodeView = memo(function BpwinNodeView({
  data,
  selected,
}: NodeProps<BpwinFlowNode>) {
  const borderCol = data.hasError
    ? '#DC2626'
    : data.hasWarning
      ? '#D97706'
      : selected
        ? '#0A246A'
        : data.stroke ?? '#111827';
  const fillCol = data.fill ?? '#FFFFFF';
  const lw = data.lineWidth ?? 1.5;
  const textStyle = {
    fontSize: `${data.textSize ?? 12}px`,
    fontWeight: data.fontWeight ?? 'normal',
    fontStyle: data.fontStyle ?? 'normal',
  };

  const renderLabelOrEditor = () => {
    if (data.isInlineEditing && data.diagramId && data.nodeId) {
      return (
        <InlineLabelEditor
          initialValue={data.label}
          diagramId={data.diagramId}
          nodeId={data.nodeId}
          entityKind={data.entityKind}
        />
      );
    }
    return <span>{data.label}</span>;
  };

  if (data.entityKind === 'vertex') {
    return (
      <div
        className="relative flex items-center justify-center rounded-full bg-slate-900 border border-white shadow"
        style={{ width: 12, height: 12 }}
        title={data.vertexKind === 'branch' ? 'Branch' : 'Join'}
      >
        <FourSideHandles />
      </div>
    );
  }

  if (data.entityKind === 'boundary') {
    const pos =
      data.boundarySide === 'left'
        ? Position.Right
        : data.boundarySide === 'right'
          ? Position.Left
          : data.boundarySide === 'top'
            ? Position.Bottom
            : Position.Top;
    return (
      <div
        className="relative flex items-center justify-center rounded-sm border border-slate-700 bg-amber-100 text-[10px] bpwin-mono select-none px-1"
        style={{ minWidth: 22, height: 18 }}
        title={data.label}
      >
        {data.tunnelAbove ? `( ${data.showIcomCode ? data.code : ''} )` : data.showIcomCode ? data.code : '•'}
        <Handle id={data.boundarySide ?? 'left'} type="source" position={pos} className={HANDLE_CLS} />
      </div>
    );
  }

  if (data.entityKind === 'junction') {
    const op = data.junctionOp ?? 'andAsync';
    const isSync = op === 'andSync' || op === 'orSync';
    const glyph = op.startsWith('and') ? '&' : op.startsWith('or') ? 'O' : 'X';
    return (
      <div
        className="relative w-full h-full flex items-center justify-center select-none"
        style={{
          backgroundColor: fillCol,
          border: `${lw}px solid ${borderCol}`,
        }}
      >
        <div
          className="absolute top-0 bottom-0 left-[7px] w-[1.5px]"
          style={{ backgroundColor: borderCol }}
        />
        {isSync && (
          <div
            className="absolute top-0 bottom-0 left-[11px] w-[1.5px]"
            style={{ backgroundColor: borderCol }}
          />
        )}
        <span className="pl-2 font-bold text-base bpwin-mono">{glyph}</span>
        <FourSideHandles />
      </div>
    );
  }

  if (data.entityKind === 'process') {
    const isYourdon = data.dfdStyle === 'yourdon';
    return (
      <div
        className="relative w-full h-full flex flex-col overflow-hidden select-none"
        style={{
          backgroundColor: fillCol,
          border: `${lw}px solid ${borderCol}`,
          borderRadius: isYourdon ? '9999px' : '14px',
        }}
      >
        <NodeResizer isVisible={selected} minWidth={100} minHeight={64} />
        {!isYourdon && (
          <div
            className="px-2 py-0.5 text-[10px] bpwin-mono border-b flex items-center justify-between"
            style={{ borderColor: borderCol, backgroundColor: '#F8FAFC' }}
          >
            <span>{data.code}</span>
            {data.decomposed && <span title="Decomposed">▼</span>}
          </div>
        )}
        <div className="flex-1 flex items-center justify-center text-center px-2 leading-snug" style={textStyle}>
          {renderLabelOrEditor()}
        </div>
        {data.abcCostLabel && (
          <span className="absolute bottom-0.5 left-1.5 text-[9px] bpwin-mono bg-emerald-50 text-emerald-900 px-1 rounded border border-emerald-300">
            {data.abcCostLabel}
          </span>
        )}
        <FourSideHandles />
      </div>
    );
  }

  if (data.entityKind === 'external') {
    return (
      <div className="relative w-full h-full select-none">
        <NodeResizer isVisible={selected} minWidth={100} minHeight={56} />
        <div
          className="absolute inset-0 translate-x-[5px] translate-y-[5px]"
          style={{ backgroundColor: '#CBD5E1', border: `1px solid ${borderCol}` }}
        />
        <div
          className="relative w-full h-full flex items-center justify-center text-center px-2 leading-snug"
          style={{ backgroundColor: fillCol, border: `${lw}px solid ${borderCol}`, ...textStyle }}
        >
          {data.duplicate && (
            <svg className="absolute top-0 left-0 w-4 h-4 pointer-events-none" viewBox="0 0 16 16">
              <line x1="0" y1="14" x2="14" y2="0" stroke={borderCol} strokeWidth="1.4" />
            </svg>
          )}
          <span>{data.label}</span>
          <span className="absolute bottom-0.5 right-1 text-[9px] bpwin-mono text-slate-500">{data.code}</span>
        </div>
        <FourSideHandles />
      </div>
    );
  }

  if (data.entityKind === 'store') {
    const isYourdon = data.dfdStyle === 'yourdon';
    if (isYourdon) {
      return (
        <div
          className="relative w-full h-full flex items-center justify-center text-center px-2 select-none"
          style={{
            backgroundColor: fillCol,
            borderTop: `${lw}px solid ${borderCol}`,
            borderBottom: `${lw}px solid ${borderCol}`,
            ...textStyle,
          }}
        >
          <NodeResizer isVisible={selected} minWidth={120} minHeight={48} />
          <span>{data.label}</span>
          <FourSideHandles />
        </div>
      );
    }
    return (
      <div
        className="relative w-full h-full flex select-none"
        style={{
          backgroundColor: fillCol,
          borderTop: `${lw}px solid ${borderCol}`,
          borderBottom: `${lw}px solid ${borderCol}`,
          borderLeft: `${lw}px solid ${borderCol}`,
          borderRight: 'none',
        }}
      >
        <NodeResizer isVisible={selected} minWidth={120} minHeight={48} />
        <div
          className="w-9 flex items-center justify-center text-[11px] bpwin-mono shrink-0"
          style={{ borderRight: `${lw}px solid ${borderCol}` }}
        >
          {data.code}
        </div>
        <div className="relative flex-1 flex items-center justify-center text-center px-2 leading-snug" style={textStyle}>
          {data.duplicate && (
            <svg className="absolute top-0 left-0 w-4 h-4 pointer-events-none" viewBox="0 0 16 16">
              <line x1="0" y1="12" x2="12" y2="0" stroke={borderCol} strokeWidth="1.3" />
            </svg>
          )}
          {data.label}
        </div>
        <FourSideHandles />
      </div>
    );
  }

  if (data.entityKind === 'uow') {
    return (
      <div
        className="relative w-full h-full flex flex-col overflow-hidden select-none rounded-[5px]"
        style={{ backgroundColor: fillCol, border: `${lw}px solid ${borderCol}` }}
      >
        <NodeResizer isVisible={selected} minWidth={120} minHeight={64} />
        <div className="flex-1 flex items-center justify-center text-center px-2 leading-snug" style={textStyle}>
          {renderLabelOrEditor()}
        </div>
        <div
          className="h-[22px] flex text-[10px] items-center"
          style={{ borderTop: `1px solid ${borderCol}` }}
        >
          <span
            className="w-11 h-full flex items-center justify-center bpwin-mono"
            style={{ borderRight: `1px solid ${borderCol}` }}
          >
            {data.code}
          </span>
          <span className="flex-1 px-1.5 truncate text-slate-600">{data.subLabel || ''}</span>
        </div>
        <FourSideHandles />
      </div>
    );
  }

  if (data.entityKind === 'referent') {
    const typeTag = (data.referentType ?? 'uow').toUpperCase();
    return (
      <div
        className="relative w-full h-full flex select-none"
        style={{
          backgroundColor: data.unresolved ? '#FEF2F2' : fillCol,
          border: `${lw}px solid ${borderCol}`,
        }}
      >
        <NodeResizer isVisible={selected} minWidth={110} minHeight={52} />
        <div className="w-2 h-full shrink-0" style={{ borderRight: `1.5px solid ${borderCol}` }} />
        <div className="flex-1 flex flex-col items-center justify-center text-center px-2 leading-snug" style={textStyle}>
          <span className="text-[9px] bpwin-mono text-slate-500 uppercase">{typeTag}</span>
          {renderLabelOrEditor()}
        </div>
        <FourSideHandles />
      </div>
    );
  }

  if (data.entityKind === 'objectState') {
    return (
      <div
        className="relative w-full h-full flex items-center justify-center text-center px-3 leading-snug select-none"
        style={{
          backgroundColor: fillCol,
          border: `${lw}px solid ${borderCol}`,
          borderRadius: 9999,
          ...textStyle,
        }}
      >
        <NodeResizer isVisible={selected} minWidth={120} minHeight={54} />
        {data.isInlineEditing && data.diagramId && data.nodeId ? (
          renderLabelOrEditor()
        ) : (
          <span>
            {data.code ? <strong className="bpwin-mono mr-1">{data.code}:</strong> : null}
            {data.label}
          </span>
        )}
        <FourSideHandles />
      </div>
    );
  }

  if (data.entityKind === 'orgUnit') {
    return (
      <div
        className="relative w-full h-full select-none"
      >
        <div
          className="absolute inset-0 translate-x-[4px] translate-y-[4px]"
          style={{ backgroundColor: '#CBD5E1' }}
        />
        <div
          className="relative w-full h-full flex flex-col items-center justify-center text-center px-2 leading-snug"
          style={{
            backgroundColor: fillCol,
            border: `${lw}px solid ${borderCol}`,
            ...textStyle,
          }}
        >
          <NodeResizer isVisible={selected} minWidth={110} minHeight={50} />
          <span className="font-semibold">{renderLabelOrEditor()}</span>
          {data.roleLabel && (
            <span className="text-[9px] text-blue-900 bg-blue-50 px-1 rounded border border-blue-200 mt-0.5 truncate max-w-full">
              {data.roleLabel}
            </span>
          )}
          {data.code && (
            <span className="absolute top-0.5 left-1 text-[9px] bpwin-mono text-slate-500">
              {data.code}
            </span>
          )}
          <FourSideHandles />
        </div>
      </div>
    );
  }

  if (data.entityKind === 'note') {
    return (
      <div
        className="relative w-full h-full flex items-center justify-center text-center px-2 leading-snug select-none"
        style={{
          backgroundColor: data.fill ?? '#FEFCE8',
          border: `1px dashed ${selected ? '#0A246A' : '#94A3B8'}`,
          fontSize: `${data.textSize ?? 11}px`,
        }}
      >
        <NodeResizer isVisible={selected} minWidth={100} minHeight={40} />
        {renderLabelOrEditor()}
      </div>
    );
  }

  // Default: IDEF0 Activity or Node Tree item
  const isTree = data.entityKind === 'nodeTreeItem';
  return (
    <div
      className="relative w-full h-full flex items-center justify-center text-center px-2 leading-snug select-none"
      style={{
        backgroundColor: fillCol,
        border: `${lw}px solid ${borderCol}`,
        ...textStyle,
      }}
    >
      {!isTree && <NodeResizer isVisible={selected} minWidth={110} minHeight={60} />}
      {data.decomposed && (
        <svg className="absolute top-0 right-0 w-4 h-4 pointer-events-none" viewBox="0 0 16 16">
          <line x1="2" y1="0" x2="16" y2="14" stroke={borderCol} strokeWidth="1.3" />
        </svg>
      )}
      {renderLabelOrEditor()}
      {data.abcCostLabel && (
        <span className="absolute bottom-0.5 left-1 text-[9px] bpwin-mono bg-emerald-50 text-emerald-900 px-1 rounded border border-emerald-300">
          {data.abcCostLabel}
        </span>
      )}
      {data.roleLabel && (
        <span className="absolute top-0.5 left-1 text-[9px] bg-blue-50 text-blue-900 px-1 rounded border border-blue-200 max-w-[90px] truncate">
          {data.roleLabel}
        </span>
      )}
      {data.code && (
        <span className="absolute bottom-0.5 right-1.5 text-[10px] bpwin-mono text-slate-700">
          {data.code}
        </span>
      )}
      <FourSideHandles disabled={isTree} />
    </div>
  );
});
