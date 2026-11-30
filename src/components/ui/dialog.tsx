'use client';

import * as React from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface DialogProps {
  open: boolean;
  onClose?: () => void;
  onOpenChange?: (open: boolean) => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  maxWidth?: string;
  maxWidthClass?: string;
}

export function Dialog({
  open,
  onClose,
  onOpenChange,
  title,
  description,
  children,
  maxWidth,
  maxWidthClass,
}: DialogProps) {
  const handleClose = React.useCallback(() => {
    onClose?.();
    onOpenChange?.(false);
  }, [onClose, onOpenChange]);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, handleClose]);

  if (!open) return null;

  return (
    <div
      className="print-reset fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={cn(
          'print-reset max-h-[92vh] w-full overflow-y-auto rounded-[16px] border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text-primary)] shadow-[var(--shadow-dialog)]',
          maxWidthClass || maxWidth || 'max-w-lg'
        )}
      >
        <div className="no-print sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-[var(--border)] bg-[var(--surface-raised)] px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">{title}</h2>
            {description && <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{description}</p>}
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close dialog"
            className="rounded-lg border border-transparent p-1.5 text-[var(--text-secondary)] transition-colors hover:border-[var(--border)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="print-reset p-6">{children}</div>
      </div>
    </div>
  );
}
