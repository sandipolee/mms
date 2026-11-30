import * as React from 'react';
import { cn } from '@/lib/utils';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: 'default' | 'secondary' | 'success' | 'warning' | 'danger' | 'destructive' | 'info' | 'teal';
}

export function Badge({ className, variant = 'default', ...props }: BadgeProps) {
  const styles: Record<NonNullable<BadgeProps['variant']>, string> = {
    default:
      'bg-[#efe9db] text-[#18294a] border-[#d6ccb8] dark:bg-[#1c2a45] dark:text-[#e6dfd1] dark:border-[#2a3a59]',
    secondary:
      'bg-[#efe9db] text-[#18294a] border-[#d6ccb8] dark:bg-[#1c2a45] dark:text-[#e6dfd1] dark:border-[#2a3a59]',
    success:
      'bg-[#e4f3ec] text-[#185c45] border-[#b7dfc9] dark:bg-[#133528] dark:text-[#6ee7b7] dark:border-[#1f5c44]',
    warning:
      'bg-[#f9efd8] text-[#8a4f06] border-[#e6cb8e] dark:bg-[#3a280a] dark:text-[#fcd34d] dark:border-[#6e4b10]',
    danger:
      'bg-[#fae6e1] text-[#942e1b] border-[#e8beb5] dark:bg-[#3b1812] dark:text-[#fca5a5] dark:border-[#6e291d]',
    destructive:
      'bg-[#fae6e1] text-[#942e1b] border-[#e8beb5] dark:bg-[#3b1812] dark:text-[#fca5a5] dark:border-[#6e291d]',
    info:
      'bg-[#e8edf6] text-[#18294a] border-[#c4cfe3] dark:bg-[#1b2c4d] dark:text-[#93c5fd] dark:border-[#2f4978]',
    teal:
      'bg-[#e1f3f1] text-[#0d5d56] border-[#b2deda] dark:bg-[#103835] dark:text-[#5eead4] dark:border-[#1c5e58]',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold tracking-tight',
        styles[variant],
        className
      )}
      {...props}
    />
  );
}
