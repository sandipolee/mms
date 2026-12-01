'use client';

import * as React from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { AlertTriangle, Bell, CalendarClock, ChevronRight } from 'lucide-react';
import { getBSMonthName } from '@/lib/nepali-date';
import { formatNPR } from '@/lib/utils';
import type { UserRole } from '@/types/database';

interface OverdueDueItem {
  id: string;
  student_id: string;
  student_name: string;
  student_code: string;
  class_name: string;
  invoice_title: string | null;
  billing_month_bs: number;
  billing_year_bs: number;
  due_date: string;
  balance_amount: number;
  days_overdue: number;
}

interface UpcomingDueItem {
  id: string;
  student_id: string;
  student_name: string;
  student_code: string;
  class_name: string;
  invoice_title: string | null;
  billing_month_bs: number;
  billing_year_bs: number;
  due_date: string;
  balance_amount: number;
  days_until_due: number;
}

const BILLING_ROLES = new Set<UserRole>([
  'Administrator',
  'Principal',
  'Accountant',
  'Receptionist',
]);

export function NotificationBell({
  userRole,
  currency = 'Rs.',
}: {
  userRole: UserRole;
  currency?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [overdue, setOverdue] = React.useState<OverdueDueItem[]>([]);
  const [upcoming, setUpcoming] = React.useState<UpcomingDueItem[]>([]);
  const containerRef = React.useRef<HTMLDivElement>(null);

  const canViewBilling = BILLING_ROLES.has(userRole);

  const loadNotifications = React.useCallback(async () => {
    if (!canViewBilling) return;
    setLoading(true);
    try {
      const res = await fetch('/api/notifications/due-invoices', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      setOverdue(data.overdue || []);
      setUpcoming(data.upcoming || []);
    } catch {
      // Ignore transient network errors
    } finally {
      setLoading(false);
    }
  }, [canViewBilling]);

  React.useEffect(() => {
    loadNotifications();
  }, [loadNotifications, pathname]);

  React.useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (!canViewBilling) return null;

  const totalCount = overdue.length + upcoming.length;

  function handleSelectItem(studentId: string) {
    setOpen(false);
    router.push(`/fees?tab=ledger&studentId=${studentId}`);
  }

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) loadNotifications();
        }}
        aria-label="Fee due notifications"
        aria-expanded={open}
        title="Overdue & upcoming fee notifications"
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)] cursor-pointer"
      >
        <Bell className="h-4 w-4 text-[var(--text-secondary)]" />
        {totalCount > 0 && (
          <span
            className={`absolute -top-1.5 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold text-white ${
              overdue.length > 0 ? 'bg-red-600' : 'bg-[#2459C5] dark:bg-[#4F8CFF] dark:text-[#0F172A]'
            }`}
          >
            {totalCount > 99 ? '99+' : totalCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Due fee alerts"
          className="absolute right-0 z-50 mt-2 w-[340px] max-w-[92vw] overflow-hidden rounded-[12px] border border-[var(--border)] bg-[var(--surface-raised)] shadow-[var(--shadow-lg)]"
        >
          <div className="flex items-center justify-between border-b border-[var(--border)] px-3.5 py-2.5">
            <div>
              <p className="text-xs font-bold text-[var(--text-primary)]">Fee Alerts</p>
              <p className="text-[11px] text-[var(--text-secondary)]">
                {overdue.length} overdue • {upcoming.length} due within 7 days
              </p>
            </div>
            {loading && (
              <span className="text-[10px] text-[var(--text-muted)]">Updating...</span>
            )}
          </div>

          <div className="max-h-[380px] overflow-y-auto divide-y divide-[var(--border)]">
            {totalCount === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-[var(--text-secondary)]">
                All issued bills are settled or outside the 7-day due window.
              </div>
            ) : (
              <>
                {overdue.length > 0 && (
                  <div className="p-2">
                    <p className="mb-1.5 flex items-center gap-1.5 px-1.5 text-[10px] font-bold uppercase tracking-wide text-red-600 dark:text-[#F87171]">
                      <AlertTriangle className="h-3 w-3" />
                      Overdue Invoices ({overdue.length})
                    </p>
                    <div className="space-y-1">
                      {overdue.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelectItem(item.student_id)}
                          className="flex w-full items-center justify-between gap-2 rounded-[8px] px-2 py-2 text-left transition hover:bg-red-50/70 dark:hover:bg-red-950/30 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                              {item.student_name}
                            </p>
                            <p className="truncate text-[11px] text-[var(--text-secondary)]">
                              {item.class_name} •{' '}
                              {item.invoice_title ||
                                `${getBSMonthName(item.billing_month_bs)} ${item.billing_year_bs} BS`}
                            </p>
                            <p className="text-[10px] font-semibold text-red-600 dark:text-[#F87171]">
                              {item.days_overdue} {item.days_overdue === 1 ? 'day' : 'days'} overdue
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-1 text-right">
                            <span className="text-xs font-bold tabular-nums text-red-600 dark:text-[#F87171]">
                              {formatNPR(item.balance_amount, currency)}
                            </span>
                            <ChevronRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {upcoming.length > 0 && (
                  <div className="p-2">
                    <p className="mb-1.5 flex items-center gap-1.5 px-1.5 text-[10px] font-bold uppercase tracking-wide text-amber-700 dark:text-[#FBBF24]">
                      <CalendarClock className="h-3 w-3" />
                      Upcoming Due Dates ({upcoming.length})
                    </p>
                    <div className="space-y-1">
                      {upcoming.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelectItem(item.student_id)}
                          className="flex w-full items-center justify-between gap-2 rounded-[8px] px-2 py-2 text-left transition hover:bg-[var(--surface-hover)] cursor-pointer"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                              {item.student_name}
                            </p>
                            <p className="truncate text-[11px] text-[var(--text-secondary)]">
                              {item.class_name} •{' '}
                              {item.invoice_title ||
                                `${getBSMonthName(item.billing_month_bs)} ${item.billing_year_bs} BS`}
                            </p>
                            <p className="text-[10px] font-medium text-amber-700 dark:text-[#FBBF24]">
                              {item.days_until_due === 0
                                ? 'Due today'
                                : `Due in ${item.days_until_due} ${
                                    item.days_until_due === 1 ? 'day' : 'days'
                                  }`}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-1 text-right">
                            <span className="text-xs font-bold tabular-nums text-[var(--text-primary)]">
                              {formatNPR(item.balance_amount, currency)}
                            </span>
                            <ChevronRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
