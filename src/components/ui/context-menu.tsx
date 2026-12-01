'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/utils';

export interface ContextMenuItem {
  id: string;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  onSelect: () => void;
  disabled?: boolean;
  danger?: boolean;
  dividerBefore?: boolean;
}

export interface ContextMenuState<T = unknown> {
  x: number;
  y: number;
  data: T;
}

export function useContextMenu<T = unknown>() {
  const [menuState, setMenuState] = React.useState<ContextMenuState<T> | null>(null);

  const openMenu = React.useCallback((e: React.MouseEvent, data: T) => {
    e.preventDefault();
    e.stopPropagation();
    setMenuState({ x: e.clientX, y: e.clientY, data });
  }, []);

  const closeMenu = React.useCallback(() => {
    setMenuState(null);
  }, []);

  return { menuState, openMenu, closeMenu };
}

export function ContextMenu({
  open,
  x,
  y,
  onClose,
  items,
}: {
  open: boolean;
  x: number;
  y: number;
  onClose: () => void;
  items: ContextMenuItem[];
}) {
  const menuRef = React.useRef<HTMLDivElement>(null);
  const [coords, setCoords] = React.useState({ left: x, top: y });
  const [focusedIndex, setFocusedIndex] = React.useState(-1);

  React.useLayoutEffect(() => {
    if (!open) return;
    const pad = 8;
    const el = menuRef.current;
    const width = el ? el.offsetWidth : 210;
    const height = el ? el.offsetHeight : items.length * 36 + 16;
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;

    const clampedLeft = Math.max(pad, Math.min(x, vw - width - pad));
    const clampedTop = Math.max(pad, Math.min(y, vh - height - pad));
    setCoords({ left: clampedLeft, top: clampedTop });
    setFocusedIndex(-1);
  }, [open, x, y, items.length]);

  React.useEffect(() => {
    if (!open) return;

    const handleMouseDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleScroll = () => onClose();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      const enabledIndices = items
        .map((it, i) => (it.disabled ? -1 : i))
        .filter((i) => i >= 0);
      if (enabledIndices.length === 0) return;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        const curPos = enabledIndices.indexOf(focusedIndex);
        const nextIdx =
          curPos < 0 || curPos === enabledIndices.length - 1
            ? enabledIndices[0]
            : enabledIndices[curPos + 1];
        setFocusedIndex(nextIdx);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        const curPos = enabledIndices.indexOf(focusedIndex);
        const prevIdx =
          curPos <= 0
            ? enabledIndices[enabledIndices.length - 1]
            : enabledIndices[curPos - 1];
        setFocusedIndex(prevIdx);
      } else if (e.key === 'Enter' && focusedIndex >= 0) {
        e.preventDefault();
        const item = items[focusedIndex];
        if (item && !item.disabled) {
          onClose();
          item.onSelect();
        }
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, items, focusedIndex, onClose]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      style={{ left: coords.left, top: coords.top }}
      onContextMenu={(e) => e.preventDefault()}
      className="no-print fixed z-[90] min-w-[205px] rounded-[12px] border border-[var(--border)] bg-[var(--surface-raised)] p-1.5 shadow-[var(--shadow-lg)]"
    >
      {items.map((item, idx) => {
        const Icon = item.icon;
        const isFocused = idx === focusedIndex;
        return (
          <React.Fragment key={item.id}>
            {item.dividerBefore && (
              <div className="my-1 border-t border-[var(--border)]" />
            )}
            <button
              type="button"
              role="menuitem"
              disabled={item.disabled}
              onMouseEnter={() => !item.disabled && setFocusedIndex(idx)}
              onClick={() => {
                if (item.disabled) return;
                onClose();
                item.onSelect();
              }}
              className={cn(
                'flex w-full items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-left text-xs font-medium transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-45',
                item.danger
                  ? 'text-red-600 hover:bg-red-50 dark:text-[#F87171] dark:hover:bg-red-950/40'
                  : isFocused
                  ? 'bg-[var(--surface-hover)] text-[#2459C5] dark:text-[#4F8CFF]'
                  : 'text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
              )}
            >
              {Icon && (
                <Icon
                  className={cn(
                    'h-3.5 w-3.5 shrink-0',
                    item.danger ? 'text-red-600 dark:text-[#F87171]' : 'text-[var(--text-secondary)]'
                  )}
                />
              )}
              <span className="truncate">{item.label}</span>
            </button>
          </React.Fragment>
        );
      })}
    </div>,
    document.body
  );
}
