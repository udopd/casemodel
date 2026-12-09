'use client';

import { useLayoutEffect, useRef } from 'react';
import type { Point } from '../../core/schema/common/primitives';
import styles from './canvas.module.css';

export interface CanvasMenuCommand {
  id: string;
  label: string;
  run: () => void;
  checked?: boolean;
}

interface CanvasContextMenuProps {
  point: Point;
  invoker: HTMLElement | SVGElement | null;
  label: string;
  commands: (CanvasMenuCommand | 'separator')[];
  onClose: () => void;
}

const menuButtons = (element: HTMLDivElement) =>
  Array.from(element.querySelectorAll<HTMLButtonElement>('button'));

export function CanvasContextMenu({ point, invoker, label, commands, onClose }: CanvasContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!menu) return;
    menu.showPopover?.();
    const place = () => {
      const { width, height } = menu.getBoundingClientRect();
      menu.style.left = `${Math.max(0, Math.min(point.x, window.innerWidth - width))}px`;
      menu.style.top = `${Math.max(0, Math.min(point.y, window.innerHeight - height))}px`;
    };
    place();
    menuButtons(menu).at(0)?.focus({ preventScroll: true });

    const dismissOutside = (event: Event) => {
      if (event.target instanceof Node && !menu.contains(event.target)) onClose();
    };
    document.addEventListener('pointerdown', dismissOutside, true);
    document.addEventListener('focusin', dismissOutside, true);
    window.addEventListener('resize', place);
    return () => {
      document.removeEventListener('pointerdown', dismissOutside, true);
      document.removeEventListener('focusin', dismissOutside, true);
      window.removeEventListener('resize', place);
      menu.hidePopover?.();
    };
  }, [onClose, point.x, point.y]);

  const restoreFocus = () => {
    invoker?.focus({ preventScroll: true });
    onClose();
  };

  return (
    <div
      ref={menuRef}
      role="menu"
      popover="manual"
      data-testid="diagram-context-menu"
      aria-label={label}
      className={styles.contextMenu}
      onContextMenu={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
      onKeyDown={(event) => {
        const { key } = event;
        if (key === 'Escape' || key === 'Tab') {
          event.stopPropagation();
          if (key === 'Escape') event.preventDefault();
          restoreFocus();
          return;
        }
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(key)) return;
        event.preventDefault();
        event.stopPropagation();
        const items = menuButtons(event.currentTarget);
        const current = items.findIndex((item) => item === document.activeElement);
        const index =
          key === 'Home' ? 0
          : key === 'End' ? items.length - 1
          : (current + (key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
        items[index]?.focus();
      }}
    >
      {commands.map((command, index) => command === 'separator'
        ? <hr role="separator" key={`separator-${index}`} />
        : (
          <button
            type="button"
            key={command.id}
            role={command.checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
            aria-checked={command.checked}
            tabIndex={-1}
            onPointerMove={(event) => event.currentTarget.focus({ preventScroll: true })}
            onClick={() => {
              restoreFocus();
              command.run();
            }}
          >
            <span aria-hidden="true">{command.checked ? '✓' : ''}</span>
            <span>{command.label}</span>
          </button>
        ))}
    </div>
  );
}
