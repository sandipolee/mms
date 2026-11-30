import * as React from 'react';
import { cn } from '@/lib/utils';

interface SchoolCrestProps {
  size?: 'sm' | 'md' | 'lg';
  logoUrl?: string | null;
  className?: string;
}

const SIZE_MAP = {
  sm: 'h-10 w-10',
  md: 'h-14 w-14',
  lg: 'h-20 w-20',
};

export function SchoolCrest({ size = 'md', logoUrl, className }: SchoolCrestProps) {
  if (logoUrl) {
    return (
      <div
        className={cn(
          'flex shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[#c99a3b] bg-[#fffdf8] p-1 shadow-sm',
          SIZE_MAP[size],
          className
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logoUrl} alt="Bal Batika Montessori School Crest" className="h-full w-full rounded-full object-contain" />
      </div>
    );
  }

  return (
    <div
      className={cn(
        'flex shrink-0 items-center justify-center rounded-full border-2 border-[#c99a3b] bg-[#fffdf8] p-1 shadow-sm',
        SIZE_MAP[size],
        className
      )}
    >
      <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden="true">
        <circle cx="50" cy="50" r="47" fill="#18294a" />
        <circle cx="50" cy="50" r="42.5" fill="none" stroke="#c99a3b" strokeWidth="1.5" strokeDasharray="3 2" />
        <circle cx="50" cy="50" r="34" fill="#f6f2e9" stroke="#ddd4c2" strokeWidth="1.5" />
        <path
          d="M50 24 L50 19 M38 27 L35 23 M62 27 L65 23 M31 35 L27 32 M69 35 L73 32"
          stroke="#b84a32"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path d="M36 44 A14 14 0 0 1 64 44 Z" fill="#c99a3b" />
        <path
          d="M28 46 Q39 43 50 48 Q61 43 72 46 L72 64 Q61 61 50 66 Q39 61 28 64 Z"
          fill="#18294a"
          stroke="#101d36"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <line x1="50" y1="48" x2="50" y2="66" stroke="#f6f2e9" strokeWidth="1.8" />
        <path d="M33 52 Q41 50 47 53 M53 53 Q59 50 67 52" stroke="#ddd4c2" strokeWidth="1.4" fill="none" />
        <path d="M33 57 Q41 55 47 58 M53 58 Q59 55 67 57" stroke="#ddd4c2" strokeWidth="1.4" fill="none" />
        <circle cx="50" cy="75" r="2.2" fill="#b84a32" />
        <circle cx="42" cy="73.5" r="1.7" fill="#18294a" />
        <circle cx="58" cy="73.5" r="1.7" fill="#18294a" />
        <circle cx="50" cy="10.5" r="1.8" fill="#c99a3b" />
        <circle cx="24" cy="24" r="1.5" fill="#ddd4c2" />
        <circle cx="76" cy="24" r="1.5" fill="#ddd4c2" />
      </svg>
    </div>
  );
}
