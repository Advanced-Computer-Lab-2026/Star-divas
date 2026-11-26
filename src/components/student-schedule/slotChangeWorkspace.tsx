"use client";
import { useState } from "react";
import SearchField from "@/components/ui/searchField";
import FilterMenu from "@/components/ui/filterMenu";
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
  return <PageShell><div className="space-y-section">
    <PageHeader title={staff ? "Slot-change requests" : "My slot-change requests"}
      description={staff ? "Review requests, compare available meetings and respond to students." : "Track your requests and staff responses, or withdraw a pending request."}
      actions={<Link className={secondaryButtonClasses()} href={staff ? "/" : `/student/schedule${initialTerm ? `?term=${encodeURIComponent(initialTerm)}` : ""}`}>{staff ? "Back to students" : "Back to schedule"}</Link>} />
    <form className="space-y-4 rounded-md border border-hairline bg-surface-soft p-4" onSubmit={event => { event.preventDefault(); setApplied(filters); setPage(1); setSelected(null); }}>
      <fieldset disabled={busy} className="min-w-0 space-y-4">
      {(() => {
        const filterControls = <FilterMenu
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
        </FilterMenu>;
        return staff
          ? <SearchField label="Search by student ID, student name or course code" value={filters.search} maxLength={100} onChange={event => setFilters({ ...filters, search: event.target.value })} action={filterControls} />
          : <div className="flex justify-end">{filterControls}</div>;
      })()}
      <div className="flex flex-wrap gap-2">
        <SecondaryButton type="submit">Search</SecondaryButton>
        <SecondaryButton type="button" onClick={() => { const cleared = { search: "", status: "", advisorId: "", courseCode: "", startDate: "", endDate: "" }; setFilters(cleared); setApplied(cleared); setPage(1); setSelected(null); }}>Clear filters</SecondaryButton>
        <SecondaryButton type="button" disabled={loading} onClick={refresh}>Refresh requests</SecondaryButton>
      </div>
      </fieldset>
    </form>
    {actionError && <Alert tone="error">{actionError}</Alert>}
    {actionSuccess && <Alert tone="success">{actionSuccess}</Alert>}
    {error && <Alert tone="error">{error}</Alert>}
    {loading && <Alert tone="neutral">Loading slot-change requests…</Alert>}
    {selected && <SlotChangeRequestDetails key={selected} id={selected} staff={staff} onClose={() => {
      const returnTo = document.getElementById(`request-details-${selected}`);
      setSelected(null); returnTo?.focus();
    }} onBusyChange={setBusy} onSaved={() => { refresh(); window.dispatchEvent(new Event("schedule-updated")); }} />}
    {!loading && !error && !data?.items.length && <EmptyState title="No matching requests">Try clearing the filters. Requests appear here after a student submits one from a review-ready schedule.</EmptyState>}
    <div className="space-y-4">
      {data?.items.map(row => <article key={row.id} className="space-y-4 rounded-md border border-hairline p-4">
        <div className="flex flex-wrap items-center justify-between gap-4"><h2 className="text-title-md font-normal text-ink">{row.courseCode} · {humanizeLabel(row.componentType)}</h2><StatusBadge tone={row.status === "approved" ? "success" : row.status === "rejected" ? "error" : "neutral"}>{humanizeLabel(row.status)}</StatusBadge></div>
        <p className="text-sm text-body">{row.studentName} ({row.studentId}) · {row.academicYear} {row.season} · Advisor: {row.advisorName ?? "Unassigned"}</p>
        <p className="text-sm text-muted">Submitted {formatCairoDateTime(row.submittedAt)} · Requested meeting: {row.currentSlotId}</p>
        {row.preferenceNote && <p className="break-words text-sm text-body">Preference: {row.preferenceNote}</p>}
        {row.responseNote && <p className="break-words text-sm text-body">Response: {row.responseNote}</p>}
        {row.approvedSlotId && <p className="text-sm text-body">Approved replacement: {row.approvedSlotId}</p>}
        <div className="flex flex-wrap gap-2">
          <SecondaryButton id={`request-details-${row.id}`} disabled={busy || loading} onClick={() => setSelected(row.id)}>View request details</SecondaryButton>
          {!staff && row.status === "pending" && <SecondaryButton tone="danger" disabled={busy || loading} onClick={() => void withdraw(row.id)}>Withdraw request</SecondaryButton>}
        </div>
      </article>)}
    </div>
    <div className="flex flex-wrap items-center gap-2 border-t border-hairline pt-4">
      <SecondaryButton disabled={page === 1 || loading || busy} onClick={() => { setPage(value => value - 1); setSelected(null); }}>Previous</SecondaryButton>
      <span className="text-sm text-muted">Page {page}</span>
      <SecondaryButton disabled={!data?.hasMore || loading || busy} onClick={() => { setPage(value => value + 1); setSelected(null); }}>Next</SecondaryButton>
    </div>
  </div></PageShell>;
}
