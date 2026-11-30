import * as React from 'react';
import { cn } from '@/lib/utils';

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        'flex h-9 w-full rounded-lg border border-[#c5b9a2] bg-[#fffdf8] px-3 py-1.5 text-sm text-[#18294a] shadow-2xs transition-colors placeholder:text-[#68738a] focus:border-[#b84a32] focus:outline-none focus:ring-2 focus:ring-[#b84a32]/20 disabled:cursor-not-allowed disabled:bg-[#efe9db] disabled:opacity-60 dark:border-[#3a4e73] dark:bg-[#101a2e] dark:text-[#f4efe4] dark:placeholder:text-[#8694ae] dark:focus:border-[#c8563d]',
        className
      )}
      {...props}
    />
  )
);
Input.displayName = 'Input';

export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, children, ...props }, ref) => (
    <select
      ref={ref}
      className={cn(
        'flex h-9 w-full rounded-lg border border-[#c5b9a2] bg-[#fffdf8] px-3 py-1.5 text-sm text-[#18294a] shadow-2xs transition-colors focus:border-[#b84a32] focus:outline-none focus:ring-2 focus:ring-[#b84a32]/20 disabled:cursor-not-allowed disabled:bg-[#efe9db] disabled:opacity-60 dark:border-[#3a4e73] dark:bg-[#101a2e] dark:text-[#f4efe4] dark:focus:border-[#c8563d]',
        className
      )}
      {...props}
    >
      {children}
    </select>
  )
);
Select.displayName = 'Select';
