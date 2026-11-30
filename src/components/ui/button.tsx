import * as React from 'react';
import { cn } from '@/lib/utils';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'soft' | 'outline' | 'ghost' | 'danger' | 'indigo';
  size?: 'sm' | 'md' | 'lg' | 'icon';
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', ...props }, ref) => {
    const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
      primary:
        'bg-[#2459C5] text-white hover:bg-[#1E4CAD] border border-[#2459C5] shadow-[var(--shadow-xs)] dark:bg-[#4F8CFF] dark:border-[#4F8CFF] dark:hover:bg-[#6BA0FF]',
      indigo:
        'bg-[#123778] text-white hover:bg-[#0E2C61] border border-[#123778] shadow-[var(--shadow-xs)] dark:bg-[#303030] dark:border-[#555555] dark:hover:bg-[#353535]',
      secondary:
        'bg-white text-[#2459C5] hover:bg-[#F5F7FA] border border-[#D1D5DB] shadow-[var(--shadow-xs)] dark:bg-[#2A2A2A] dark:text-[#60A5FA] dark:border-[#555555] dark:hover:bg-[#353535]',
      soft:
        'bg-[#F1F3F6] text-[#0F172A] hover:bg-[#E5E7EB] border border-[#E5E7EB] dark:bg-[#262626] dark:text-[#F5F5F5] dark:border-[#414141] dark:hover:bg-[#353535]',
      outline:
        'bg-[var(--surface)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)] border border-[var(--border-strong)] shadow-[var(--shadow-xs)]',
      ghost:
        'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]',
      danger:
        'bg-[#EF4444] text-white hover:bg-[#DC2626] border border-[#EF4444] shadow-[var(--shadow-xs)] dark:bg-[#F87171] dark:text-[#171717] dark:border-[#F87171]',
    };

    const sizes: Record<NonNullable<ButtonProps['size']>, string> = {
      sm: 'h-9 px-3 text-xs rounded-[8px]',
      md: 'h-10 px-4 text-sm rounded-[8px]',
      lg: 'h-11 px-5 text-sm rounded-[8px]',
      icon: 'h-9 w-9 rounded-[8px]',
    };

    return (
      <button
        ref={ref}
        className={cn(
          'inline-flex items-center justify-center gap-2 font-semibold transition-colors disabled:pointer-events-none disabled:opacity-50 cursor-pointer whitespace-nowrap',
          variants[variant],
          sizes[size],
          className
        )}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';
