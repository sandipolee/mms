'use client';

import dynamic from 'next/dynamic';

export const FeeCollectionChartLazy = dynamic(
  () => import('./fee-collection-chart').then((m) => m.FeeCollectionChart),
  {
    ssr: false,
    loading: () => <div className="h-72 w-full animate-pulse rounded-lg bg-[var(--surface-muted)]" />,
  }
);
