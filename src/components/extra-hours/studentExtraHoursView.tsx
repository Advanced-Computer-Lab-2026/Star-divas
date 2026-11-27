"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import PageShell from "@/components/shared/pageShell";
import PageHeader from "@/components/shared/pageHeader";
import Alert from "@/components/ui/alert";
import EmptyState from "@/components/ui/emptyState";
import SecondaryButton, { secondaryButtonClasses } from "@/components/ui/secondaryButton";
import type { ApprovedExtraHoursPage } from "@/types/studentExtraHours.types";
import ApprovedExtraHoursCard from "./approvedExtraHoursCard";

type State = { key: string; data: ApprovedExtraHoursPage } | { key: string; error: string; status: number };
export default function StudentExtraHoursView() {
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<State | null>(null);
  const cursor = cursors.at(-1);
  const query = new URLSearchParams({ limit: "10", ...(cursor ? { cursor } : {}) }).toString();
  const key = query + ":" + revision;
  const current = state?.key === key ? state : null;
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/extra-hours/me?" + query, { credentials: "same-origin", cache: "no-store", signal: controller.signal });
        const result = await response.json() as { data?: ApprovedExtraHoursPage; error?: string };
        if (!controller.signal.aborted) setState(response.ok && result.data ? { key, data: result.data } :
          { key, error: result.error ?? "Unable to load your extra-hours requests.", status: response.status });
      } catch {
        if (!controller.signal.aborted) setState({ key, error: "Unable to load your extra-hours requests. Check your connection and retry.", status: 0 });
      }
    }
    void load();
    return () => controller.abort();
  }, [query, key]);
  function refresh() { setCursors([null]); setRevision(value => value + 1); }
  return <PageShell>
    <PageHeader kicker="My account" title="Approved extra hours" description="Your Coordinator-approved courses, credit hours and itemized costs."
      actions={<><Link href="/student/payments" className={secondaryButtonClasses({ size: "sm" })}>Payment history</Link><Link href="/student/extra-hours/history" className={secondaryButtonClasses({ size: "sm" })}>Decision history</Link><SecondaryButton size="sm" onClick={refresh} disabled={!current}>Refresh</SecondaryButton></>} />
    <section aria-label="Approved extra-hours requests" aria-busy={!current} className="space-y-4 py-section">
      {!current && <Alert>Loading approved extra-hours requests…</Alert>}
      {current && "error" in current && <>
        <Alert tone="error">{current.error}</Alert>
        {current.status === 401 ? <Link href="/login" className={secondaryButtonClasses({ size: "sm" })}>Sign in</Link> :
          current.status === 403 ? <Link href="/" className={secondaryButtonClasses({ size: "sm" })}>Back to workspace</Link> :
          <SecondaryButton size="sm" onClick={refresh}>Retry</SecondaryButton>}
      </>}
      {current && "data" in current && <>
        {current.data.items.length ? current.data.items.map(request => <ApprovedExtraHoursCard key={request.id} request={request} />) :
          <EmptyState title="No approved extra-hours requests">Approved requests will appear here after a Coordinator makes a decision.</EmptyState>}
        {(cursors.length > 1 || current.data.nextCursor) && <nav aria-label="Extra-hours request pages" className="flex flex-wrap items-center justify-between gap-4">
          <SecondaryButton size="sm" disabled={cursors.length === 1} onClick={() => setCursors(value => value.slice(0, -1))}>Previous</SecondaryButton>
          <span className="text-sm text-muted">Page {cursors.length}</span>
          <SecondaryButton size="sm" disabled={!current.data.nextCursor} onClick={() => setCursors(value => [...value, current.data.nextCursor])}>Next</SecondaryButton>
        </nav>}
      </>}
    </section>
  </PageShell>;
}
