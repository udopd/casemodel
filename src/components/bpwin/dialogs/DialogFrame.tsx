'use client';

import { X } from 'lucide-react';
import { useId, useLayoutEffect, useRef } from 'react';
import { useWorkbenchSelector } from '../WorkbenchContext';
import styles from './DialogFrame.module.css';

interface DialogFrameProps {
  title: string;
  onClose: () => void;
  widthClass?: string;
  testId?: string;
  children: React.ReactNode;
}

function place(dialog: HTMLDialogElement, x: number, y: number) {
  const { width, height } = dialog.getBoundingClientRect();
  dialog.style.margin = '0';
  dialog.style.left = Math.max(0, Math.min(x, window.innerWidth - width)) + 'px';
  dialog.style.top = Math.max(0, Math.min(y, window.innerHeight - height)) + 'px';
}

export function DialogFrame(props: DialogFrameProps) {
  const locale = useWorkbenchSelector((s) => s.locale);
  return <DesktopDialog {...props} locale={locale} />;
}

export function DesktopDialog({
  locale,
  title,
  onClose,
  widthClass = 'w-[500px]',
  testId,
  children,
}: DialogFrameProps & { locale: 'ru' | 'en' }) {
  const titleId = useId();
  const dismiss = locale === 'ru' ? 'Закрыть (Esc)' : 'Close (Esc)';
  const frame = useRef<HTMLDialogElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);

  useLayoutEffect(() => {
    const dialog = frame.current;
    if (!dialog) return;
    const opener = document.activeElement;
    dialog.showModal();
    const field = dialog.querySelector<HTMLElement>('[data-initial-focus]:enabled') ?? dialog.querySelector<HTMLElement>(
      'input:enabled:not([type=hidden]), textarea:enabled, select:enabled, [data-default]:enabled',
    );
    field?.focus();
    if (field instanceof HTMLInputElement && field.type === 'text') field.select();

    const constrain = () => {
      if (!dialog.style.left) return;
      const rect = dialog.getBoundingClientRect();
      place(dialog, rect.left, rect.top);
    };
    const observer = new ResizeObserver(constrain);
    observer.observe(dialog);
    window.addEventListener('resize', constrain);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', constrain);
      dialog.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);

  return (
    <dialog
      ref={frame}
      aria-labelledby={titleId}
      data-testid={testId}
      className={`bpwin-raised ${widthClass} ${styles.frame}`}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={(event) => {
        // Workbench shortcuts must never modify the diagram behind a modal.
        event.stopPropagation();
        if (
          event.key !== 'Enter' || event.nativeEvent.isComposing || event.defaultPrevented ||
          !(event.target instanceof HTMLInputElement) ||
          !['text', 'number', 'search'].includes(event.target.type)
        ) return;
        const action = event.currentTarget.querySelector<HTMLButtonElement>('button[data-default]:enabled');
        if (action) {
          event.preventDefault();
          action.click();
        }
      }}
    >
      <div
        className={`bpwin-titlebar-active ${styles.caption}`}
        onPointerDown={(event) => {
          const dialog = frame.current;
          if (!dialog || !event.isPrimary || event.button !== 0 ||
              (event.target instanceof Element && event.target.closest('button'))) return;
          const rect = dialog.getBoundingClientRect();
          drag.current = { x: event.clientX - rect.left, y: event.clientY - rect.top };
          event.currentTarget.setPointerCapture(event.pointerId);
          event.preventDefault();
        }}
        onPointerMove={(event) => {
          if (!frame.current || !drag.current || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
          place(frame.current, event.clientX - drag.current.x, event.clientY - drag.current.y);
        }}
        onLostPointerCapture={() => { drag.current = null; }}
      >
        <h1 id={titleId} className="truncate">{title}</h1>
        <button type="button" title={dismiss} onClick={onClose} className="bpwin-btn">
          <X size={12} strokeWidth={3} aria-hidden="true" />
        </button>
      </div>
      <div className={`${styles.body} space-y-3`}>{children}</div>
    </dialog>
  );
}
