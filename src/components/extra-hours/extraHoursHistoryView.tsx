"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import PageShell from "@/components/shared/pageShell";
import PageHeader from "@/components/shared/pageHeader";
import SectionHeading from "@/components/shared/sectionHeading";
import Alert from "@/components/ui/alert";
import EmptyState from "@/components/ui/emptyState";
import SecondaryButton, { secondaryButtonClasses } from "@/components/ui/secondaryButton";
import { TextField } from "@/components/ui/textField";
import { DropDown } from "@/components/ui/dropDown";
import FilterMenu from "@/components/ui/filterMenu";
import { EXTRA_HOURS_DECISIONS, EXTRA_HOURS_DECISION_LABELS, EXTRA_HOURS_SETTLEMENT_LABELS } from "@/constants/extraHoursHistory";
import type { HistoryDetail, HistoryPage, HistoryRequest } from "@/types/extraHoursHistory.types";
import { formatCairoDateTime, humanizeLabel } from "@/utils/format.utils";
import { formatWalletAmount } from "@/utils/wallet.utils";

function RecordHistory({ id }: { id: string }) {
  const [timelinePage, setTimelinePage] = useState(1);
  const [cursors, setCursors] = useState<(string | null)[]>([null]), [revision, setRevision] = useState(0);
  const [state, setState] = useState<{ key: string; data?: HistoryDetail; error?: string } | null>(null);
  const cursor = cursors.at(-1), query = new URLSearchParams({ limit: "10", timelinePage: String(timelinePage), ...(cursor ? { cursor } : {}) }).toString();
  const key = id + query + revision, current = state?.key === key ? state : null;
  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch(`/api/extra-hours/${id}/history?${query}`, { cache: "no-store", signal: controller.signal });
        const result = await response.json();
        if (!controller.signal.aborted) setState(response.ok && result.data ? { key, data: result.data } : { key, error: result.error ?? "Unable to load settlement history." });
      } catch { if (!controller.signal.aborted) setState({ key, error: "Unable to load settlement history. Check your connection and retry." }); }
    })();
    return () => controller.abort();
  }, [id, query, key]);
  return <section aria-label="Recorded settlement history" aria-busy={!current} className="space-y-4 border-t border-hairline pt-4">
    <p className="text-sm text-muted">Recorded financial outcomes, newest first. Earlier failed attempts remain visible after a successful payment. Missing dates are never inferred.</p>
    {!current && <Alert>Loading settlement history…</Alert>}
    {current?.error && <><Alert tone="error">{current.error}</Alert><SecondaryButton size="sm" onClick={() => setRevision(value => value + 1)}>Retry history</SecondaryButton></>}
    {current?.data && <>
      <h4 className="font-medium text-ink">Request timeline</h4>
      <p className="text-sm text-muted">Oldest first. Only recorded events are shown; older choice changes or missing dates may be unavailable. New events can change page boundaries; refresh to review the latest history.</p>
      <ol className="space-y-4 border-l border-hairline pl-4">{current.data.timeline.map(event => <li key={event.key} className="space-y-1 text-sm"><p className="font-medium text-ink">{event.title}</p><time dateTime={event.at} className="text-muted">{formatCairoDateTime(event.at)}</time>{event.detail && <p className="whitespace-pre-wrap break-words text-body">{event.detail}</p>}</li>)}</ol>
      {(timelinePage > 1 || current.data.timelineHasMore) && <nav aria-label="Request timeline pages" className="flex flex-wrap gap-4"><SecondaryButton size="sm" disabled={timelinePage === 1} onClick={() => setTimelinePage(value => value - 1)}>Earlier events</SecondaryButton><span className="text-sm text-muted">Timeline page {timelinePage}</span><SecondaryButton size="sm" disabled={!current.data.timelineHasMore} onClick={() => setTimelinePage(value => value + 1)}>Later events</SecondaryButton></nav>}
      {current.data.records.length ? <ol className="divide-y divide-hairline">
        {current.data.records.map(record => <li key={record.id} className="space-y-2 py-4 text-sm text-body">
          <p className="font-medium text-ink">{humanizeLabel(record.recordType)} · {humanizeLabel(record.status)}</p>
          <p>{formatWalletAmount(record.amount)} · {humanizeLabel(record.method)}</p>
          <p>Recorded: {formatCairoDateTime(record.createdAt)}</p>
          <p className="break-all">Reference: {record.reference}</p>
          {record.installment && <p className="break-words">Related installment: {record.installment}</p>}
          {record.confirmedAt && <p>Confirmed: {formatCairoDateTime(record.confirmedAt)}</p>}
          {record.recordType === "deferredCharge" && <p>This is a deferred charge, not a paid receipt.</p>}
          {record.reversedAt && <p>Reversed: {formatCairoDateTime(record.reversedAt)}</p>}
          {record.reversalReason && <p className="whitespace-pre-wrap break-words">Reversal reason: {record.reversalReason}</p>}
        </li>)}
      </ol> : <EmptyState title="No financial outcomes recorded">The Coordinator decision and current settlement status appear above. No recorded payment or deferred charge exists for this request.</EmptyState>}
      {(cursors.length > 1 || current.data.nextCursor) && <nav aria-label="Settlement history pages" className="flex flex-wrap items-center gap-4">
        <SecondaryButton size="sm" disabled={cursors.length === 1} onClick={() => setCursors(value => value.slice(0, -1))}>Previous outcomes</SecondaryButton>
        <span className="text-sm text-muted">Page {cursors.length}</span>
        <SecondaryButton size="sm" disabled={!current.data.nextCursor} onClick={() => setCursors(value => [...value, current.data!.nextCursor])}>Next outcomes</SecondaryButton>
      </nav>}
    </>}
  </section>;
}
function HistoryCard({ request }: { request: HistoryRequest }) {
  const [expanded, setExpanded] = useState(false);
  return <article className="min-w-0 space-y-4 rounded-md border border-hairline bg-canvas p-6">
    <SectionHeading level="h3" title={`${request.season ?? "Academic term"} ${request.academicYear} · ${request.studentId}`} />
    <p className="break-all text-sm text-muted">Request reference: {request.id}</p>
    {request.paymentReconciliationRequired && <Alert tone="error">A gateway confirmation requires university review. Do not make another payment.</Alert>}
    <dl className="grid gap-4 text-sm text-body sm:grid-cols-2">
      <div><dt className="text-muted">Coordinator decision</dt><dd>{EXTRA_HOURS_DECISION_LABELS[request.coordinatorDecision]}</dd></div>
      <div><dt className="text-muted">Current settlement status</dt><dd>{request.settlementStatus ? EXTRA_HOURS_SETTLEMENT_LABELS[request.settlementStatus] : request.coordinatorDecision === "approved" ? "Not recorded" : "Not applicable until approval"}</dd></div>
      <div><dt className="text-muted">Submitted</dt><dd>{formatCairoDateTime(request.submittedAt)}</dd></div>
      <div><dt className="text-muted">Decision date</dt><dd>{request.resolvedAt ? formatCairoDateTime(request.resolvedAt) : "Not recorded"}</dd></div>
      <div><dt className="text-muted">Requested extra hours</dt><dd>{request.requestedHours}</dd></div>
      <div><dt className="text-muted">Settlement method</dt><dd>{request.settlementOption ? humanizeLabel(request.settlementOption) : "Not recorded"}</dd></div>
    </dl>
    <ul aria-label="Requested courses" className="space-y-2 text-sm text-body">{request.courses.map(course => <li key={course.code}>{course.code} · {course.creditHours} credit hours</li>)}</ul>
    <p className="whitespace-pre-wrap break-words text-sm text-body">Coordinator note: {request.coordinatorNote || "No note recorded"}</p>
    {request.reversedAt && <p className="text-sm text-body">Reversed: {formatCairoDateTime(request.reversedAt)}</p>}
    {request.reversalReason && <p className="whitespace-pre-wrap break-words text-sm text-body">Reversal reason: {request.reversalReason}</p>}
    <SecondaryButton size="sm" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>{expanded ? "Hide settlement history" : "View settlement history"}</SecondaryButton>
    {expanded && <RecordHistory id={request.id} />}
  </article>;
}
export default function ExtraHoursHistoryView({ staff = false }: { staff?: boolean }) {
  const [studentInput, setStudentInput] = useState(""), [studentId, setStudentId] = useState("");
  const [decision, setDecision] = useState(""), [cursors, setCursors] = useState<(string | null)[]>([null]), [revision, setRevision] = useState(0);
  const [state, setState] = useState<{ key: string; data?: HistoryPage; error?: string; status?: number } | null>(null);
  const ready = !staff || studentId.length > 0, cursor = cursors.at(-1);
  const query = new URLSearchParams({ limit: "10", ...(staff ? { studentId } : {}), ...(decision ? { decision } : {}), ...(cursor ? { cursor } : {}) }).toString();
  const key = query + revision, current = state?.key === key ? state : null;
  function refresh() { setCursors([null]); setRevision(value => value + 1); }
  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch(`/api/extra-hours/history?${query}`, { cache: "no-store", signal: controller.signal });
        const result = await response.json();
        if (!controller.signal.aborted) setState(response.ok && result.data ? { key, data: result.data } : { key, error: result.error ?? "Unable to load request history.", status: response.status });
      } catch { if (!controller.signal.aborted) setState({ key, error: "Unable to load request history. Check your connection and retry." }); }
    })();
    return () => controller.abort();
  }, [ready, query, key]);
  return <PageShell>
    <PageHeader kicker={staff ? "Advising" : "My account"} title="Extra-hours decision history" description="Coordinator decisions, recorded notes and current settlement outcomes."
      actions={<SecondaryButton size="sm" onClick={refresh} disabled={!ready || !current}>Refresh</SecondaryButton>} />
    <section aria-label="History filters" className="space-y-4 py-section">
      {!staff && <Link href="/student/extra-hours" className={secondaryButtonClasses({ size: "sm" })}>Approved extra hours and payments</Link>}
      {staff && <form className="flex flex-wrap items-end gap-4" onSubmit={event => { event.preventDefault(); setStudentId(studentInput.trim()); refresh(); }}>
        <TextField label="Student ID" placeholder="64-10001" value={studentInput} onChange={event => setStudentInput(event.target.value)} required />
        <SecondaryButton type="submit" size="sm">Find request history</SecondaryButton>
      </form>}
      <div className="flex justify-end"><FilterMenu columns={1} activeCount={Number(Boolean(decision))} onClear={() => { setDecision(""); setCursors([null]); }}>
      <DropDown label="Coordinator decision" value={decision} options={[{ label: "All decisions", value: "" }, ...EXTRA_HOURS_DECISIONS.map(value => ({ value, label: EXTRA_HOURS_DECISION_LABELS[value] }))]}
        onChange={event => { setDecision(event.target.value); setCursors([null]); }} />
      </FilterMenu></div>
    </section>
    <section aria-label="Extra-hours decision history" aria-busy={ready && !current} className="space-y-4 pb-section">
      {!ready && <EmptyState title="Find an advising student">Enter the student&apos;s university ID to view their request history.</EmptyState>}
      {ready && !current && <Alert>Loading request history…</Alert>}
      {ready && current?.error && <><Alert tone="error">{current.error}</Alert>
        {current.status === 401 ? <Link href="/login" className={secondaryButtonClasses({ size: "sm" })}>Sign in</Link> : current.status === 403 ?
          <Link href="/" className={secondaryButtonClasses({ size: "sm" })}>Back to workspace</Link> : <SecondaryButton size="sm" onClick={refresh}>Retry</SecondaryButton>}</>}
      {ready && current?.data && <>
        {current.data.items.length ? current.data.items.map(request => <HistoryCard key={`${request.id}:${revision}`} request={request} />) : <EmptyState title="No matching extra-hours requests">No requests match this student and decision selection.</EmptyState>}
        {(cursors.length > 1 || current.data.nextCursor) && <nav aria-label="Decision history pages" className="flex flex-wrap items-center gap-4">
          <SecondaryButton size="sm" disabled={cursors.length === 1} onClick={() => setCursors(value => value.slice(0, -1))}>Previous</SecondaryButton>
          <span className="text-sm text-muted">Page {cursors.length}</span>
          <SecondaryButton size="sm" disabled={!current.data.nextCursor} onClick={() => setCursors(value => [...value, current.data!.nextCursor])}>Next</SecondaryButton>
        </nav>}
      </>}
    </section>
  </PageShell>;
}
