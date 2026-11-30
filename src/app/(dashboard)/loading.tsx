export default function DashboardLoading() {
  return (
    <div className="space-y-5 animate-pulse" aria-busy="true" aria-label="Loading page content">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-4">
        <div className="h-7 w-44 rounded-lg bg-[var(--surface-muted)]" />
        <div className="flex gap-2">
          <div className="h-9 w-28 rounded-lg bg-[var(--surface-muted)]" />
          <div className="h-9 w-36 rounded-lg bg-[var(--surface-muted)]" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-24 rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-4"
          >
            <div className="h-3.5 w-24 rounded bg-[var(--surface-muted)]" />
            <div className="mt-3 h-6 w-28 rounded bg-[var(--surface-muted)]" />
          </div>
        ))}
      </div>

      <div className="rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-4">
        <div className="mb-4 flex gap-3">
          <div className="h-9 w-64 rounded-lg bg-[var(--surface-muted)]" />
          <div className="h-9 w-32 rounded-lg bg-[var(--surface-muted)]" />
        </div>
        <div className="space-y-3">
          {[0, 1, 2, 3, 4, 5].map((r) => (
            <div key={r} className="h-10 w-full rounded-md bg-[var(--surface-muted)]" />
          ))}
        </div>
      </div>
    </div>
  );
}
