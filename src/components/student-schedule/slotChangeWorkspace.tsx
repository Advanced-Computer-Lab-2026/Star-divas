"use client";
import { useState } from "react";
import SearchField from "@/components/ui/searchField";
import SlotChangeFilters from "./slotChangeFilters";
import Link from "next/link";
import { SLOT_CHANGE_REQUEST_STATUSES } from "@/constants";
import type { RequestPage, SlotChangeSummary } from "@/types/scheduleRequest.types";
import { scheduleRequestJson, useScheduleRequests } from "@/hooks/useScheduleRequests";
import { formatCairoDateTime, humanizeLabel } from "@/utils/format.utils";
import PageShell from "@/components/shared/pageShell";
import PageHeader from "@/components/shared/pageHeader";
import Alert from "@/components/ui/alert";
import EmptyState from "@/components/ui/emptyState";
import DropDown from "@/components/ui/dropDown";
import { TextField } from "@/components/ui/textField";
import SecondaryButton, { secondaryButtonClasses } from "@/components/ui/secondaryButton";
import StatusBadge from "@/components/ui/statusBadge";
import FilterChip, { ChipGroup } from "@/components/ui/filterChip";
import SectionHeading from "@/components/shared/sectionHeading";
import SlotChangeRequestDetails from "./slotChangeRequestDetails";

function AdvisorFilter({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { data, error, refresh, loading } = useScheduleRequests<{ advisors: Array<{ _id: string; fullName: string; email: string }> }>("/api/advisors");
  return <div className="min-w-0 space-y-2"><DropDown label="Advisor" searchable value={value} onChange={event => onChange(event.target.value)}
    options={[{ value: "", label: "All advisors" }, ...(data?.advisors ?? []).map(advisor => ({ value: advisor._id, label: `${advisor.fullName} (${advisor.email})` }))]} />
    {error && <Alert tone="error">Unable to load Advisor options. <SecondaryButton type="button" disabled={loading} onClick={refresh}>Retry Advisor options</SecondaryButton></Alert>}</div>;
}

export default function SlotChangeWorkspace({ staff = false, initialTerm = "" }: { staff?: boolean; initialTerm?: string }) {
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({ search: "", status: "", advisorId: "", courseCode: "", startDate: "", endDate: "" });
  const [applied, setApplied] = useState(filters);
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const [actionSuccess, setActionSuccess] = useState("");
  const params = new URLSearchParams({ page: String(page) });
  if (initialTerm) params.set("term", initialTerm);
  Object.entries(applied).forEach(([key, value]) => { if (value) params.set(key, value); });
  const { data, loading, error, refresh } = useScheduleRequests<RequestPage<SlotChangeSummary>>(`/api/slot-change-requests?${params}`);
  async function withdraw(id: string) {
    setBusy(true); setActionError(""); setActionSuccess("");
    try {
      await scheduleRequestJson(`/api/slot-change-requests/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "withdraw" }) });
      setActionSuccess("Your pending slot-change request was withdrawn.");
      refresh(); window.dispatchEvent(new Event("schedule-updated"));
    } catch (error) { setActionError(error instanceof Error ? error.message : "Unable to withdraw the request."); }
    finally { setBusy(false); }
  }
  function applyStudentStatus(status: string) {
    const next = { search: "", status, advisorId: "", courseCode: "", startDate: "", endDate: "" };
    setFilters(next); setApplied(next); setPage(1); setSelected(null);
  }
  return <PageShell><div className="space-y-section">
    <PageHeader title={staff ? "Slot-change requests" : "My slot-change requests"}
      description={staff ? "Review the request queue, compare safe alternatives, and record a decision." : "Follow each request from submission to the final staff response."}
      actions={<div className="flex flex-wrap gap-2">
        {(!staff || !selected) ? <SecondaryButton disabled={loading || busy} onClick={refresh}>{loading ? "Refreshing…" : "Refresh requests"}</SecondaryButton> : null}
        <Link className={secondaryButtonClasses()} href={staff ? "/" : `/student/schedule${initialTerm ? `?term=${encodeURIComponent(initialTerm)}` : ""}`}>{staff ? "Back to students" : "Back to schedule"}</Link>
      </div>} />
    {staff && !selected ? <section aria-labelledby="review-queue-title" className="space-y-4">
      <SectionHeading
        id="review-queue-title"
        title="Review queue"
        description="Search by student or course. Use Filters for status, Advisor, course, and submission dates."
      />
      <form onSubmit={event => { event.preventDefault(); setApplied(filters); setPage(1); setSelected(null); }}>
      <fieldset disabled={busy} className="min-w-0 space-y-4">
      {(() => {
        const filterControls = <SlotChangeFilters
          submitOnDone
          columns={staff ? 2 : 1}
          activeCount={[filters.status, filters.advisorId, filters.courseCode, filters.startDate, filters.endDate].filter(Boolean).length}
          onClear={() => setFilters({ ...filters, status: "", advisorId: "", courseCode: "", startDate: "", endDate: "" })}
        >
          <DropDown label="Request status" value={filters.status} onChange={event => setFilters({ ...filters, status: event.target.value })}
            options={[{ value: "", label: "All statuses" }, ...SLOT_CHANGE_REQUEST_STATUSES.map(value => ({ value, label: humanizeLabel(value) }))]} />
          {staff && <>
            <AdvisorFilter value={filters.advisorId} onChange={advisorId => setFilters({ ...filters, advisorId })} />
            <TextField label="Course code" value={filters.courseCode} maxLength={30} onChange={event => setFilters({ ...filters, courseCode: event.target.value })} />
            <TextField label="Submitted from (Cairo)" type="date" value={filters.startDate} onChange={event => setFilters({ ...filters, startDate: event.target.value })} />
            <TextField label="Submitted through (Cairo)" type="date" value={filters.endDate} onChange={event => setFilters({ ...filters, endDate: event.target.value })} />
          </>}
        </SlotChangeFilters>;
        return <SearchField
          label="Search requests"
          placeholder="Student ID, student name, or course code"
          helperText="Press Enter or choose Search to apply the text and selected filters."
          value={filters.search}
          maxLength={100}
          onChange={event => setFilters({ ...filters, search: event.target.value })}
          action={<><SecondaryButton type="submit">Search</SecondaryButton>{filterControls}</>}
        />;
      })()}
      </fieldset>
      </form>
    </section> : !staff ? (
      <section aria-labelledby="request-history-title" className="space-y-4">
        <SectionHeading
          id="request-history-title"
          title="Request history"
          description="Filter by status. Open a request to see the meeting, your note, and the staff decision."
        />
        <ChipGroup role="tablist" aria-label="Request status" className="w-full sm:w-auto">
          <FilterChip role="tab" selected={!applied.status} aria-selected={!applied.status} disabled={busy || loading} onClick={() => applyStudentStatus("")}>All</FilterChip>
          {SLOT_CHANGE_REQUEST_STATUSES.map(status => <FilterChip
            key={status}
            role="tab"
            selected={applied.status === status}
            aria-selected={applied.status === status}
            disabled={busy || loading}
            onClick={() => applyStudentStatus(status)}
          >{humanizeLabel(status)}</FilterChip>)}
        </ChipGroup>
      </section>
    ) : null}
    {actionError && <Alert tone="error">{actionError}</Alert>}
    {actionSuccess && <Alert tone="success">{actionSuccess}</Alert>}
    {error && <Alert tone="error">{error}</Alert>}
    {loading && <Alert tone="neutral">Loading slot-change requests…</Alert>}
    {selected && <SlotChangeRequestDetails key={selected} id={selected} staff={staff} onClose={() => {
      const returnTo = document.getElementById(`request-details-${selected}`);
      setSelected(null); returnTo?.focus();
    }} onBusyChange={setBusy} onSaved={() => { refresh(); window.dispatchEvent(new Event("schedule-updated")); }} />}
    {!selected && !loading && !error && !data?.items.length && <EmptyState
      title={staff ? "No matching requests" : applied.status ? `No ${humanizeLabel(applied.status).toLowerCase()} requests` : "No slot-change requests yet"}
      action={!staff ? <Link className={secondaryButtonClasses()} href={`/student/schedule${initialTerm ? `?term=${encodeURIComponent(initialTerm)}` : ""}`}>Return to my schedule</Link> : undefined}
    >{staff ? "Try clearing the filters. Requests appear here after a student submits one from a review-ready schedule." : applied.status ? "Choose another status to see the rest of your request history." : "When your schedule is ready for review, you can request a different assigned meeting from your schedule page."}</EmptyState>}
    {!selected && <div className="space-y-4" aria-label={staff ? "Slot-change request results" : "My request history"}>
      {data?.items.map(row => <article key={row.id} className="space-y-4 rounded-md border border-hairline bg-canvas p-4 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4"><div><h2 className="text-title-md font-normal text-ink">{staff ? `${row.studentName} · ${row.studentId}` : `${row.courseCode} · ${humanizeLabel(row.componentType)}`}</h2><p className="mt-1 text-sm text-muted">{staff ? `${row.courseCode} · ${humanizeLabel(row.componentType)} · ` : ""}{row.academicYear} · {humanizeLabel(row.season)}</p></div><StatusBadge tone={row.status === "approved" ? "success" : row.status === "rejected" ? "error" : row.status === "pending" ? "info" : "neutral"} dot>{humanizeLabel(row.status)}</StatusBadge></div>
        <p className="text-sm text-body">Advisor: {row.advisorName ?? "Unassigned"}</p>
        <dl className={`grid gap-4 border-y border-hairline py-4 ${staff ? "sm:grid-cols-2" : "rounded-md border border-hairline bg-surface-soft p-4 sm:grid-cols-2"}`}>
          <div><dt className="text-caption text-muted">Submitted</dt><dd className="mt-1 text-sm font-medium text-ink">{formatCairoDateTime(row.submittedAt)}</dd></div>
          <div><dt className="text-caption text-muted">Requested meeting</dt><dd className="mt-1 break-words text-sm font-medium text-ink">{row.currentSlotId}</dd></div>
        </dl>
        {row.preferenceNote && <div><p className="text-caption text-muted">{staff ? "Student preference" : "Your preference"}</p><p className="mt-1 break-words text-sm text-body">{row.preferenceNote}</p></div>}
        {row.responseNote && <div className={staff ? "" : "rounded-md border border-hairline bg-surface-soft p-4"}><p className="text-caption text-muted">Staff response</p><p className="mt-1 break-words text-sm text-body">{row.responseNote}</p></div>}
        {row.approvedSlotId && <p className="text-sm text-body">Approved replacement: <span className="font-medium text-ink">{row.approvedSlotId}</span></p>}
        <div className="flex flex-wrap gap-2">
          <SecondaryButton id={`request-details-${row.id}`} disabled={busy || loading} onClick={() => setSelected(row.id)}>View request details</SecondaryButton>
          {!staff && row.status === "pending" && <SecondaryButton tone="danger" disabled={busy || loading} onClick={() => void withdraw(row.id)}>Withdraw request</SecondaryButton>}
        </div>
      </article>)}
    </div>}
    {!selected && (page > 1 || data?.hasMore) ? <div className="flex flex-wrap items-center gap-2 border-t border-hairline pt-4">
      <SecondaryButton disabled={page === 1 || loading || busy} onClick={() => { setPage(value => value - 1); setSelected(null); }}>Previous</SecondaryButton>
      <span className="text-sm text-muted">Page {page}</span>
      <SecondaryButton disabled={!data?.hasMore || loading || busy} onClick={() => { setPage(value => value + 1); setSelected(null); }}>Next</SecondaryButton>
    </div> : null}
  </div></PageShell>;
}
