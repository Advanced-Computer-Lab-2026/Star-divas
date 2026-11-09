import PageShell from "@/components/shared/pageShell";

/** Stable page-shaped fallback while a protected page resolves on the server. */
export default function Loading() {
  return <PageShell>
    <div role="status" aria-label="Loading page" className="space-y-section">
      <span className="sr-only">Loading page…</span>
      <div aria-hidden="true" className="motion-safe:animate-pulse space-y-4">
        <div className="h-8 w-1/2 rounded-sm bg-surface-strong" />
        <div className="h-4 w-3/4 rounded-sm bg-surface-soft" />
        <div className="h-48 rounded-md border border-hairline bg-surface-soft" />
      </div>
    </div>
  </PageShell>;
}
