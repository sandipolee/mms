import * as React from 'react';
import { cn } from '@/lib/utils';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: 'default' | 'secondary' | 'success' | 'warning' | 'danger' | 'destructive' | 'info' | 'teal';
}

export function Badge({ className, variant = 'default', ...props }: BadgeProps) {
  const styles: Record<NonNullable<BadgeProps['variant']>, string> = {
    default:
      'bg-[#F1F3F6] text-[#0F172A] border-[#E5E7EB] dark:bg-[#262626] dark:text-[#F5F5F5] dark:border-[#414141]',
    secondary:
      'bg-[#F1F3F6] text-[#64748B] border-[#E5E7EB] dark:bg-[#262626] dark:text-[#B4B4B4] dark:border-[#414141]',
    success:
      'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-[#4ADE80] dark:border-emerald-900/60',
    warning:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-[#FBBF24] dark:border-amber-900/60',
    danger:
      'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-[#F87171] dark:border-red-900/60',
    destructive:
      'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-[#F87171] dark:border-red-900/60',
    info:
      'bg-blue-50 text-[#2459C5] border-blue-200 dark:bg-blue-950/50 dark:text-[#60A5FA] dark:border-blue-900/60',
    teal:
      'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-900/60',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
        styles[variant],
        className
      )}
      {...props}
    />
  );
}
