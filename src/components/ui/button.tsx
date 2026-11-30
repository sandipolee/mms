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
        'bg-[#b84a32] text-[#fffdf8] hover:bg-[#9d3b26] border border-[#9d3b26] shadow-xs dark:bg-[#c8563d] dark:hover:bg-[#b84a32]',
      indigo:
        'bg-[#18294a] text-[#fffdf8] hover:bg-[#101d36] border border-[#101d36] shadow-xs dark:bg-[#233963] dark:hover:bg-[#18294a]',
      secondary:
        'bg-[#efe9db] text-[#18294a] hover:bg-[#e5dcc9] border border-[#d6ccb8] dark:bg-[#1c2a45] dark:text-[#f4efe4] dark:border-[#2a3a59] dark:hover:bg-[#253657]',
      soft:
        'bg-[#efe9db] text-[#18294a] hover:bg-[#e5dcc9] border border-[#d6ccb8] dark:bg-[#1c2a45] dark:text-[#f4efe4] dark:border-[#2a3a59] dark:hover:bg-[#253657]',
      outline:
        'border border-[#c5b9a2] bg-[#fffdf8] text-[#18294a] hover:bg-[#f6f2e9] dark:border-[#3a4e73] dark:bg-[#152036] dark:text-[#f4efe4] dark:hover:bg-[#1c2a45]',
      ghost:
        'text-[#1f2a3e] hover:bg-[#efe9db] dark:text-[#e6dfd1] dark:hover:bg-[#1c2a45]',
      danger:
        'bg-[#9f2f22] text-[#fffdf8] hover:bg-[#822419] border border-[#822419] shadow-xs',
    };

    const sizes: Record<NonNullable<ButtonProps['size']>, string> = {
      sm: 'h-8 px-3 text-xs rounded-md',
      md: 'h-9 px-4 text-sm rounded-lg',
      lg: 'h-10 px-5 text-sm rounded-lg',
      icon: 'h-9 w-9 rounded-lg',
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
