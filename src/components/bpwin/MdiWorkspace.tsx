'use client';

import { useMemo, useRef } from 'react';
import { Copy, Minus, Square, X } from 'lucide-react';
import { deriveDisplayCodes } from '../../core/schema/process/display-codes';
import type { DiagramId } from '../../core/schema/common/ids';
import { BpwinDiagramCanvas } from '../canvas/BpwinDiagramCanvas';
import { useWorkbenchRuntime, useWorkbenchSelector } from './WorkbenchContext';

export function DiagramWindowButtons({ diagramId, maximized }: { diagramId: DiagramId; maximized: boolean }) {
  const { store } = useWorkbenchRuntime();
  const ru = useWorkbenchSelector(s => s.locale === 'ru');
  const canClose = useWorkbenchSelector(s => s.openWindows.length > 1);
  const controls = [
    {
      key: 'minimize', icon: Minus, label: ru ? 'Свернуть окно диаграммы' : 'Minimize diagram window',
      run: () => {
        const state = store.getState();
        const next = state.openWindows.filter(w => !w.minimized && w.diagramId !== diagramId)
          .sort((a, b) => b.zIndex - a.zIndex)[0];
        state.minimizeWindow(diagramId);
        if (next) state.focusWindow(next.diagramId);
      },
    },
    {
      key: maximized ? 'restore' : 'maximize', icon: maximized ? Copy : Square,
      label: maximized
        ? (ru ? 'Восстановить окно диаграммы' : 'Restore diagram window')
        : (ru ? 'Развернуть окно диаграммы' : 'Maximize diagram window'),
      run: () => maximized ? store.getState().restoreWindow(diagramId) : store.getState().maximizeWindow(diagramId),
    },
    {
      key: 'close', icon: X, label: ru ? 'Закрыть окно диаграммы' : 'Close diagram window',
      run: () => store.getState().closeWindow(diagramId),
    },
  ];
  return (
    <div className="flex shrink-0 items-center gap-px px-[2px]"
      onPointerDown={event => event.stopPropagation()}
      onDoubleClick={event => event.stopPropagation()}>
      {controls.map(({ key, icon: Icon, label, run }) => (
        <button key={key} type="button" aria-label={label} title={label} data-testid={`mdi-${key}-${diagramId}`}
          disabled={key === 'close' && !canClose} onClick={run}
          className="bpwin-btn flex items-center justify-center disabled:opacity-50"
          style={{ width: 17, height: 15, padding: 0, color: 'black' }}>
          <Icon aria-hidden="true" size={11} strokeWidth={3} />
        </button>
      ))}
    </div>
  );
}

export function MdiWorkspace() {
  const { store } = useWorkbenchRuntime();
  const doc = useWorkbenchSelector((s) => s.doc);
  const openWindows = useWorkbenchSelector((s) => s.openWindows);
  const activeWindowId = useWorkbenchSelector((s) => s.activeWindowId);

  const dragRef = useRef<{
    diagramId: DiagramId;
    mode: 'move' | 'resize-r' | 'resize-b' | 'resize-br';
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
  } | null>(null);

  const model = doc.models[0];
  const codes = useMemo(() => deriveDisplayCodes(model), [model]);
  const diagMap = useMemo(
    () => new Map(model.diagrams.map((d) => [d.id, d])),
    [model.diagrams],
  );

  const activeWin = openWindows.find((w) => w.diagramId === activeWindowId);
  const isMaximizedView = Boolean(activeWin && activeWin.maximized && !activeWin.minimized);

  return (
    <div
      data-testid="mdi-workspace"
      className="flex-1 flex flex-col min-w-0 min-h-0 bg-[var(--bpwin-mdi-bg)] relative overflow-hidden"
    >
      {/* MDI Desktop Area */}
      <div className="flex-1 relative overflow-hidden">
        {openWindows.map((win) => {
          const diag = diagMap.get(win.diagramId);
          if (!diag || win.minimized) return null;

          const isActive = win.diagramId === activeWindowId;
          const code = codes.diagramCodes[win.diagramId] ?? '';
          const title = `[${code}] ${diag.title} (${diag.notation === 'IDEF3_OSTN' ? 'OSTN' : diag.notation})`;

          if (isMaximizedView) {
            if (!isActive) return null;
            return (
              <div
                key={win.diagramId}
                data-testid={`mdi-window-${win.diagramId}`}
                className="absolute inset-0 flex flex-col bg-white"
              >
                <BpwinDiagramCanvas diagramId={win.diagramId} />
              </div>
            );
          }

          return (
            <div
              key={win.diagramId}
              data-testid={`mdi-window-${win.diagramId}`}
              onMouseDown={() => store.getState().focusWindow(win.diagramId)}
              style={{
                left: win.x,
                top: win.y,
                width: win.width,
                height: win.height,
                zIndex: win.zIndex,
              }}
              className="absolute bpwin-raised flex flex-col shadow-lg"
            >
              <div
                onDoubleClick={() => store.getState().maximizeWindow(win.diagramId)}
                onPointerDown={(ev) => {
                  ev.stopPropagation();
                  store.getState().focusWindow(win.diagramId);
                  (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId);
                  dragRef.current = {
                    diagramId: win.diagramId,
                    mode: 'move',
                    startX: ev.clientX,
                    startY: ev.clientY,
                    origX: win.x,
                    origY: win.y,
                    origW: win.width,
                    origH: win.height,
                  };
                }}
                onPointerMove={(ev) => {
                  const d = dragRef.current;
                  if (!d || d.diagramId !== win.diagramId) return;
                  if (d.mode === 'move') {
                    store.getState().moveResizeWindow(win.diagramId, {
                      x: Math.max(0, d.origX + (ev.clientX - d.startX)),
                      y: Math.max(0, d.origY + (ev.clientY - d.startY)),
                    });
                  }
                }}
                onPointerUp={() => {
                  dragRef.current = null;
                }}
                className={`px-2 py-0.5 text-xs font-semibold flex items-center justify-between cursor-move select-none ${
                  isActive ? 'bpwin-titlebar-active' : 'bpwin-titlebar-inactive'
                }`}
              >
                <span className="truncate">{title}</span>
                <DiagramWindowButtons diagramId={win.diagramId} maximized={false} />
              </div>
              <div className="flex-1 bpwin-sunken m-0.5 overflow-hidden bg-white">
                <BpwinDiagramCanvas diagramId={win.diagramId} />
              </div>

              {/* Right, Bottom, and Corner Resize Handles */}
              <div
                onPointerDown={(ev) => {
                  ev.stopPropagation();
                  (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId);
                  dragRef.current = {
                    diagramId: win.diagramId,
                    mode: 'resize-r',
                    startX: ev.clientX,
                    startY: ev.clientY,
                    origX: win.x,
                    origY: win.y,
                    origW: win.width,
                    origH: win.height,
                  };
                }}
                onPointerMove={(ev) => {
                  const d = dragRef.current;
                  if (!d || d.diagramId !== win.diagramId || d.mode !== 'resize-r') return;
                  store.getState().moveResizeWindow(win.diagramId, {
                    width: Math.max(280, d.origW + (ev.clientX - d.startX)),
                  });
                }}
                onPointerUp={() => {
                  dragRef.current = null;
                }}
                className="absolute top-6 right-0 bottom-2 w-1.5 cursor-ew-resize"
              />
              <div
                onPointerDown={(ev) => {
                  ev.stopPropagation();
                  (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId);
                  dragRef.current = {
                    diagramId: win.diagramId,
                    mode: 'resize-b',
                    startX: ev.clientX,
                    startY: ev.clientY,
                    origX: win.x,
                    origY: win.y,
                    origW: win.width,
                    origH: win.height,
                  };
                }}
                onPointerMove={(ev) => {
                  const d = dragRef.current;
                  if (!d || d.diagramId !== win.diagramId || d.mode !== 'resize-b') return;
                  store.getState().moveResizeWindow(win.diagramId, {
                    height: Math.max(200, d.origH + (ev.clientY - d.startY)),
                  });
                }}
                onPointerUp={() => {
                  dragRef.current = null;
                }}
                className="absolute left-2 right-2 bottom-0 h-1.5 cursor-ns-resize"
              />
              <div
                data-testid={`mdi-resize-br-${win.diagramId}`}
                onPointerDown={(ev) => {
                  ev.stopPropagation();
                  (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId);
                  dragRef.current = {
                    diagramId: win.diagramId,
                    mode: 'resize-br',
                    startX: ev.clientX,
                    startY: ev.clientY,
                    origX: win.x,
                    origY: win.y,
                    origW: win.width,
                    origH: win.height,
                  };
                }}
                onPointerMove={(ev) => {
                  const d = dragRef.current;
                  if (!d || d.diagramId !== win.diagramId || d.mode !== 'resize-br') return;
                  store.getState().moveResizeWindow(win.diagramId, {
                    width: Math.max(280, d.origW + (ev.clientX - d.startX)),
                    height: Math.max(200, d.origH + (ev.clientY - d.startY)),
                  });
                }}
                onPointerUp={() => {
                  dragRef.current = null;
                }}
                className="absolute right-0 bottom-0 w-3 h-3 cursor-nwse-resize"
              />
            </div>
          );
        })}
      </div>

      {openWindows.some(win => win.minimized) && !isMaximizedView && (
        <div className="flex gap-1 overflow-x-auto p-1">
          {openWindows.filter(win => win.minimized).map(win => (
            <button key={win.diagramId} type="button" className="bpwin-btn max-w-[180px] truncate px-2 py-1"
              onClick={() => store.getState().restoreWindow(win.diagramId)}>
              {codes.diagramCodes[win.diagramId]} {diagMap.get(win.diagramId)?.title}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
