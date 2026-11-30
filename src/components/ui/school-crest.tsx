import * as React from 'react';
import { cn } from '@/lib/utils';

interface SchoolCrestProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  logoUrl?: string | null;
  className?: string;
}

const SIZE_MAP = {
  xs: 'h-9 w-9',
  sm: 'h-10 w-10',
  md: 'h-14 w-14',
  lg: 'h-16 w-16',
  xl: 'h-20 w-20',
};

export function SchoolCrest({ size = 'md', logoUrl, className }: SchoolCrestProps) {
  const src = logoUrl && logoUrl.trim().length > 0 ? logoUrl : '/school-logo.jpg';

  return (
    <div
      className={cn(
        'flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#E5E7EB] bg-white p-0.5 shadow-2xs',
        SIZE_MAP[size],
        className
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt="Bal Batika Montessori School Logo"
        className="h-full w-full rounded-full object-contain"
      />
    </div>
  );
}
