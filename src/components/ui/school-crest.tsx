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
          'flex shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-blue-200 bg-white p-1 shadow-sm',
          SIZE_MAP[size],
          className
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logoUrl} alt="School Crest" className="h-full w-full rounded-full object-contain" />
      </div>
    );
  }

  return (
    <div
      className={cn(
        'flex shrink-0 items-center justify-center rounded-full bg-white p-1 shadow-md ring-2 ring-blue-200/70',
        SIZE_MAP[size],
        className
      )}
    >
      <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden="true">
        {/* Outer Navy Ring */}
        <circle cx="50" cy="50" r="47" fill="#0f2d63" />
        <circle cx="50" cy="50" r="43" fill="none" stroke="#dbeafe" strokeWidth="1.6" strokeDasharray="3 2" />
        {/* Inner Sky Circle */}
        <circle cx="50" cy="50" r="34" fill="#eff6ff" stroke="#93c5fd" strokeWidth="1.5" />
        {/* Rising Sun & Rays */}
        <path
          d="M50 24 L50 19 M38 27 L35 23 M62 27 L65 23 M31 35 L27 32 M69 35 L73 32"
          stroke="#f59e0b"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path d="M36 44 A14 14 0 0 1 64 44 Z" fill="#fbbf24" />
        {/* Open Montessori Book */}
        <path
          d="M28 46 Q39 43 50 48 Q61 43 72 46 L72 64 Q61 61 50 66 Q39 61 28 64 Z"
          fill="#1d4ed8"
          stroke="#0f2d63"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <line x1="50" y1="48" x2="50" y2="66" stroke="#eff6ff" strokeWidth="1.8" />
        <path d="M33 52 Q41 50 47 53 M53 53 Q59 50 67 52" stroke="#bfdbfe" strokeWidth="1.4" fill="none" />
        <path d="M33 57 Q41 55 47 58 M53 58 Q59 55 67 57" stroke="#bfdbfe" strokeWidth="1.4" fill="none" />
        {/* Three Stars */}
        <circle cx="50" cy="75" r="2.2" fill="#f59e0b" />
        <circle cx="42" cy="73.5" r="1.7" fill="#1d4ed8" />
        <circle cx="58" cy="73.5" r="1.7" fill="#1d4ed8" />
        {/* Top Banner Dots */}
        <circle cx="50" cy="10.5" r="1.8" fill="#fbbf24" />
        <circle cx="24" cy="24" r="1.5" fill="#93c5fd" />
        <circle cx="76" cy="24" r="1.5" fill="#93c5fd" />
      </svg>
    </div>
  );
}
