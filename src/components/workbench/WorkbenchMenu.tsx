'use client';

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

export function WorkbenchMenu({ label, testId, children, emphasized = false }: {
  label: string;
  testId: string;
  children: ReactNode;
  emphasized?: boolean;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);

  function items() {
    return Array.from(menu.current?.querySelectorAll<HTMLButtonElement>('button[role="menuitem"]:enabled') ?? []);
  }

  function onMenuKeys(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Tab') {
      menu.current?.hidePopover();
      trigger.current?.focus();
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const buttons = items();
    const index = buttons.findIndex((button) => button === event.target);
    if (event.key === 'Home') buttons.at(0)?.focus();
    else if (event.key === 'End') buttons.at(-1)?.focus();
    else if (event.key === 'ArrowDown') buttons.at(index === buttons.length - 1 ? 0 : index + 1)?.focus();
    else buttons.at(index - 1)?.focus();
  }

  return (
    <>
      <button
        ref={trigger}
        type="button"
        data-testid={testId}
        className={emphasized ? 'workbench-button workbench-button-primary' : 'workbench-button'}
        aria-haspopup="menu"
        aria-expanded={expanded}
        aria-controls={id}
        popoverTarget={id}
        onKeyDown={(event) => {
          if (!['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(event.key)) return;
          event.preventDefault();
          if (!menu.current?.matches(':popover-open')) menu.current?.showPopover();
          items().at(event.key === 'ArrowUp' ? -1 : 0)?.focus();
        }}
      >
        {label}
        {emphasized && <ChevronDown size={14} aria-hidden="true" />}
      </button>
      <div
        ref={menu}
        id={id}
        popover="auto"
        role="menu"
        aria-label={label}
        className="workbench-command-menu"
        onBeforeToggle={(event) => {
          if (event.newState !== 'open' || !trigger.current) return;
          const anchor = trigger.current.getBoundingClientRect();
          event.currentTarget.style.left = `${Math.max(8, Math.min(anchor.left, window.innerWidth - 296))}px`;
          event.currentTarget.style.top = `${anchor.bottom + 5}px`;
        }}
        onToggle={(event) => setExpanded(event.newState === 'open')}
        onKeyDown={onMenuKeys}
        onClickCapture={(event) => {
          if (!(event.target instanceof Element) || !event.target.closest('button[role="menuitem"]:enabled')) return;
          menu.current?.hidePopover();
          trigger.current?.focus();
        }}
      >
        {children}
      </div>
    </>
  );
}

export function MenuCommand({ children, onClick, disabled, shortcut, testId }: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  shortcut?: string;
  testId?: string;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      data-testid={testId}
      className="workbench-file-action justify-between"
      disabled={disabled}
      onClick={onClick}
    >
      <span>{children}</span>
      {shortcut && <kbd className="shrink-0 font-mono text-[11px] text-slate-500">{shortcut}</kbd>}
    </button>
  );
}
