'use client';

import { useMemo, useRef } from 'react';
import { Maximize2, Minimize2, Square, X } from 'lucide-react';
import { deriveDisplayCodes } from '../../core/schema/process/display-codes';
import type { DiagramId } from '../../core/schema/common/ids';
import { BpwinDiagramCanvas } from '../canvas/BpwinDiagramCanvas';
import { useWorkbenchRuntime, useWorkbenchSelector } from './WorkbenchContext';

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
      className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#808080] relative overflow-hidden"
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
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    aria-label="Minimize"
                    onClick={(ev) => {
                      ev.stopPropagation();
                      store.getState().minimizeWindow(win.diagramId);
                    }}
                    className="bpwin-btn w-4 h-4 flex items-center justify-center text-slate-900"
                  >
                    <Minimize2 className="w-2.5 h-2.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Maximize"
                    onClick={(ev) => {
                      ev.stopPropagation();
                      store.getState().maximizeWindow(win.diagramId);
                    }}
                    className="bpwin-btn w-4 h-4 flex items-center justify-center text-slate-900"
                  >
                    <Maximize2 className="w-2.5 h-2.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Close"
                    disabled={openWindows.length <= 1}
                    onClick={(ev) => {
                      ev.stopPropagation();
                      store.getState().closeWindow(win.diagramId);
                    }}
                    className="bpwin-btn w-4 h-4 flex items-center justify-center text-slate-900"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </div>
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

      {/* Bottom MDI Window Tab Strip */}
      <div className="bg-[#D4D0C8] border-t border-white px-1 py-0.5 flex items-center gap-1 overflow-x-auto select-none">
        {openWindows.map((win) => {
          const diag = diagMap.get(win.diagramId);
          if (!diag) return null;
          const isActive = win.diagramId === activeWindowId;
          const code = codes.diagramCodes[win.diagramId] ?? '';
          return (
            <div
              key={win.diagramId}
              className={`flex items-center gap-1 px-2 py-0.5 text-[11px] border cursor-pointer ${
                isActive ? 'bpwin-btn font-semibold bg-white' : 'bpwin-btn text-slate-700'
              }`}
              data-active={isActive}
              onClick={() => store.getState().focusWindow(win.diagramId)}
            >
              <span className="bpwin-mono text-[10px]">{code}</span>
              <span className="max-w-[140px] truncate">{diag.title}</span>
              {win.minimized && <span className="text-[9px] text-amber-800">[_]</span>}
              {openWindows.length > 1 && (
                <button
                  type="button"
                  onClick={(ev) => {
                    ev.stopPropagation();
                    store.getState().closeWindow(win.diagramId);
                  }}
                  className="ml-1 hover:text-red-700"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          );
        })}

        {isMaximizedView && activeWin && (
          <div className="ml-auto flex items-center gap-1">
            <button
              type="button"
              title="Restore Windowed MDI"
              onClick={() => store.getState().restoreWindow(activeWin.diagramId)}
              className="bpwin-btn px-1.5 py-0.5 text-[10px] flex items-center gap-1"
            >
              <Square className="w-2.5 h-2.5" />
              <span>MDI</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
