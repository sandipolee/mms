'use client';

import { useState, useEffect, useRef } from 'react';
import { SlidersHorizontal, RotateCcw, Eye } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from './button';

export interface ColumnDef {
  key: string;
  label: string;
  defaultVisible: boolean;
}

export function useTableCustomization(storageKey: string, columns: ColumnDef[]) {
  const [visibleKeys, setVisibleKeys] = useState<string[]>(() =>
    columns.filter((c) => c.defaultVisible).map((c) => c.key)
  );
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(`mms_table_v1_${storageKey}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed.visibleKeys)) setVisibleKeys(parsed.visibleKeys);
        if (typeof parsed.compact === 'boolean') setCompact(parsed.compact);
      }
    } catch {
      // ignore storage errors
    }
  }, [storageKey]);

  function saveState(nextKeys: string[], nextCompact: boolean) {
    try {
      localStorage.setItem(
        `mms_table_v1_${storageKey}`,
        JSON.stringify({ visibleKeys: nextKeys, compact: nextCompact })
      );
    } catch {
      // ignore
    }
  }

  function toggleColumn(key: string) {
    setVisibleKeys((prev) => {
      const next = prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key];
      saveState(next, compact);
      return next;
    });
  }

  function toggleCompact() {
    setCompact((prev) => {
      const next = !prev;
      saveState(visibleKeys, next);
      return next;
    });
  }

  function reset() {
    const defKeys = columns.filter((c) => c.defaultVisible).map((c) => c.key);
    setVisibleKeys(defKeys);
    setCompact(false);
    saveState(defKeys, false);
  }

  function isVisible(key: string) {
    return visibleKeys.includes(key);
  }

  const cellPadClass = compact ? 'px-3 py-2 text-xs' : 'px-4 py-3';
  const visibleCount = visibleKeys.length;

  return {
    columns,
    visibleKeys,
    visibleCount,
    cellPadClass,
    isVisible,
    toggleColumn,
    onToggle: toggleColumn,
    compact,
    toggleCompact,
    onToggleCompact: toggleCompact,
    reset,
    onReset: reset,
  };
}

export function TableColumnToggle({
  columns,
  visibleKeys,
  onToggle,
  toggleColumn,
  compact,
  onToggleCompact,
  toggleCompact,
  onReset,
  reset,
  className,
}: {
  columns: ColumnDef[];
  visibleKeys: string[];
  onToggle?: (key: string) => void;
  toggleColumn?: (key: string) => void;
  compact: boolean;
  onToggleCompact?: () => void;
  toggleCompact?: () => void;
  onReset?: () => void;
  reset?: () => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const handleToggle = onToggle ?? toggleColumn ?? (() => {});
  const handleToggleCompact = onToggleCompact ?? toggleCompact ?? (() => {});
  const handleReset = onReset ?? reset ?? (() => {});

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    if (open) document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  return (
    <div className={cn('relative', className)} ref={ref}>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setOpen(!open)}
        className="gap-1.5"
        title="Customize table columns and row density"
      >
        <SlidersHorizontal className="h-3.5 w-3.5 text-[#b84a32]" />
        Columns ({visibleKeys.length}/{columns.length})
      </Button>

      {open && (
        <div className="absolute right-0 z-40 mt-1.5 w-64 rounded-xl border border-[#c5b9a2] bg-[#fffdf8] p-3 shadow-lg dark:border-[#2a3a59] dark:bg-[#152036]">
          <div className="mb-2 flex items-center justify-between border-b border-[#ddd4c2] pb-2 dark:border-[#2a3a59]">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-[#18294a] dark:text-[#f4efe4]">
              <Eye className="h-3.5 w-3.5 text-[#b84a32]" />
              Visible Columns
            </span>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#b84a32] hover:underline"
            >
              <RotateCcw className="h-3 w-3" /> Reset
            </button>
          </div>
          <div className="max-h-60 space-y-1 overflow-y-auto pr-1">
            {columns.map((col) => {
              const checked = visibleKeys.includes(col.key);
              return (
                <label
                  key={col.key}
                  className="flex cursor-pointer items-center justify-between rounded-md px-2 py-1.5 text-xs hover:bg-[#efe9db] dark:hover:bg-[#1c2a45]"
                >
                  <span className="font-medium text-[#1f2a3e] dark:text-[#e6dfd1]">{col.label}</span>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => handleToggle(col.key)}
                    className="h-3.5 w-3.5 rounded border-[#c5b9a2] accent-[#b84a32]"
                  />
                </label>
              );
            })}
          </div>
          <div className="mt-2.5 border-t border-[#ddd4c2] pt-2.5 dark:border-[#2a3a59]">
            <label className="flex cursor-pointer items-center justify-between rounded-md px-2 py-1 text-xs hover:bg-[#efe9db] dark:hover:bg-[#1c2a45]">
              <span className="font-semibold text-[#18294a] dark:text-[#f4efe4]">Compact row density</span>
              <input
                type="checkbox"
                checked={compact}
                onChange={handleToggleCompact}
                className="h-3.5 w-3.5 rounded border-[#c5b9a2] accent-[#18294a]"
              />
            </label>
          </div>
        </div>
      )}
    </div>
  );
}
