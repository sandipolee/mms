'use client';

import { useEffect, useRef, useState } from 'react';
import { SlidersHorizontal, RotateCcw, Eye } from 'lucide-react';
import { Button } from './button';

export interface ColumnDef {
  key: string;
  label: string;
  defaultVisible?: boolean;
}

export type TableDensity = 'normal' | 'compact';

export function useTableCustomization(storageKey: string, columns: ColumnDef[]) {
  const defaultMap = () => {
    const map: Record<string, boolean> = {};
    for (const col of columns) {
      map[col.key] = col.defaultVisible ?? true;
    }
    return map;
  };

  const [visibleCols, setVisibleCols] = useState<Record<string, boolean>>(defaultMap);
  const [density, setDensity] = useState<TableDensity>('normal');
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved) as {
          visibleCols?: Record<string, boolean>;
          density?: TableDensity;
        };
        if (parsed.visibleCols) {
          setVisibleCols((prev) => ({ ...prev, ...parsed.visibleCols }));
        }
        if (parsed.density === 'compact' || parsed.density === 'normal') {
          setDensity(parsed.density);
        }
      }
    } catch {
      // Ignore invalid localStorage payloads
    } finally {
      setHydrated(true);
    }
  }, [storageKey]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify({ visibleCols, density }));
    } catch {
      // Ignore storage quota errors
    }
  }, [storageKey, visibleCols, density, hydrated]);

  function isVisible(key: string) {
    return visibleCols[key] ?? true;
  }

  function toggleCol(key: string) {
    setVisibleCols((prev) => ({ ...prev, [key]: !(prev[key] ?? true) }));
  }

  function showAll() {
    const next: Record<string, boolean> = {};
    for (const col of columns) next[col.key] = true;
    setVisibleCols(next);
  }

  function resetDefaults() {
    setVisibleCols(defaultMap());
    setDensity('normal');
  }

  const cellPadClass = density === 'compact' ? 'px-3 py-2' : 'px-4 py-3';
  const visibleCount = columns.filter((c) => isVisible(c.key)).length;

  return {
    columns,
    visibleCols,
    isVisible,
    toggleCol,
    showAll,
    resetDefaults,
    density,
    setDensity,
    cellPadClass,
    visibleCount,
  };
}

export function TableColumnToggle({
  columns,
  isVisible,
  toggleCol,
  showAll,
  resetDefaults,
  density,
  setDensity,
  visibleCount,
  className = '',
}: {
  columns: ColumnDef[];
  isVisible: (key: string) => boolean;
  toggleCol: (key: string) => void;
  showAll: () => void;
  resetDefaults: () => void;
  density: TableDensity;
  setDensity: (d: TableDensity) => void;
  visibleCount: number;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    function handleOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  return (
    <div ref={containerRef} className={`relative inline-block text-left ${className}`}>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setOpen((o) => !o)}
        className="gap-1.5"
      >
        <SlidersHorizontal className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
        <span>Columns</span>
        <span className="rounded bg-slate-100 px-1.5 py-0.2 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          {visibleCount}/{columns.length}
        </span>
      </Button>

      {open && (
        <div className="absolute right-0 z-40 mt-2 w-64 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-700 dark:bg-slate-900">
          <div className="mb-2.5 flex items-center justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
              Customize Table
            </span>
            <div className="inline-flex rounded-lg border border-slate-200 p-0.5 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setDensity('normal')}
                className={`rounded-md px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
                  density === 'normal'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                }`}
              >
                Normal
              </button>
              <button
                type="button"
                onClick={() => setDensity('compact')}
                className={`rounded-md px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
                  density === 'compact'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                }`}
              >
                Compact
              </button>
            </div>
          </div>

          <div className="max-h-60 space-y-1 overflow-y-auto py-1">
            {columns.map((col) => (
              <label
                key={col.key}
                className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={isVisible(col.key)}
                  onChange={() => toggleCol(col.key)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
                />
                <span className="truncate">{col.label}</span>
              </label>
            ))}
          </div>

          <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2 dark:border-slate-800">
            <button
              type="button"
              onClick={showAll}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:underline dark:text-indigo-400 cursor-pointer"
            >
              <Eye className="h-3 w-3" /> Show All
            </button>
            <button
              type="button"
              onClick={resetDefaults}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" /> Reset
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
