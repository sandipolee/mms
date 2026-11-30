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
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-[#101d36]/60 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={cn(
          'max-h-[90vh] w-full overflow-y-auto rounded-xl border border-[#c5b9a2] bg-[#fffdf8] shadow-xl dark:border-[#2a3a59] dark:bg-[#152036]',
          maxWidthClass || maxWidth || 'max-w-lg'
        )}
      >
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-[#ddd4c2] bg-[#fbf8f1] px-6 py-4 dark:border-[#2a3a59] dark:bg-[#1c2a45]">
          <div>
            <h2 className="font-display text-lg font-semibold tracking-tight text-[#18294a] dark:text-[#f4efe4]">
              {title}
            </h2>
            {description && (
              <p className="mt-0.5 text-xs text-[#4e5a70] dark:text-[#a8b3c7]">{description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close dialog"
            className="rounded-lg border border-transparent p-1.5 text-[#4e5a70] transition-colors hover:border-[#ddd4c2] hover:bg-[#efe9db] hover:text-[#18294a] dark:text-[#a8b3c7] dark:hover:border-[#3a4e73] dark:hover:bg-[#253657] dark:hover:text-[#f4efe4]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}
