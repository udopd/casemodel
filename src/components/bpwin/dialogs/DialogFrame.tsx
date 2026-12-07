'use client';

import { X } from 'lucide-react';

interface DialogFrameProps {
  title: string;
  onClose: () => void;
  widthClass?: string;
  testId?: string;
  children: React.ReactNode;
}

export function DialogFrame({
  title,
  onClose,
  widthClass = 'w-[500px]',
  testId,
  children,
}: DialogFrameProps) {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/30 flex items-center justify-center p-4"
      onMouseDown={(ev) => {
        if (ev.target === ev.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        data-testid={testId}
        className={`bpwin-raised ${widthClass} max-w-full max-h-[90vh] flex flex-col shadow-xl text-xs`}
      >
        <div className="bpwin-titlebar-active px-2 py-1 flex items-center justify-between font-semibold select-none">
          <span className="truncate">{title}</span>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="bpwin-btn w-4 h-4 flex items-center justify-center text-slate-900"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
        <div className="p-3 overflow-y-auto flex-1 space-y-3">{children}</div>
      </div>
    </div>
  );
}
