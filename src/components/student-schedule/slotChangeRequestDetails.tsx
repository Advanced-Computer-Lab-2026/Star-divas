"use client";
import { useEffect, useRef, useState } from "react";
import type { SlotChangeDetail } from "@/types/scheduleRequest.types";
import { scheduleRequestJson, useScheduleRequests } from "@/hooks/useScheduleRequests";
import { formatCairoDateTime, humanizeLabel } from "@/utils/format.utils";
import Alert from "@/components/ui/alert";
import DropDown from "@/components/ui/dropDown";
import { TextField } from "@/components/ui/textField";
import SecondaryButton from "@/components/ui/secondaryButton";
import EmptyState from "@/components/ui/emptyState";
import StatusBadge from "@/components/ui/statusBadge";
import CreateSomethingButton from "@/components/ui/createSomethingButton";
import SectionHeading from "@/components/shared/sectionHeading";

export default function SlotChangeRequestDetails({ id, staff, onClose, onSaved, onBusyChange }: { id: string; staff: boolean; onClose: () => void; onSaved: () => void; onBusyChange?: (busy: boolean) => void }) {
  const { data, error, loading, refresh } = useScheduleRequests<SlotChangeDetail>(`/api/slot-change-requests/${id}`);
  const [replacement, setReplacement] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);
  const chosen = data?.alternatives.find(slot => slot.slotId === replacement);
  async function decide(action: "approve" | "reject") {
    setBusy(true); onBusyChange?.(true); setMessage(""); setSuccess("");
    try {
      await scheduleRequestJson(`/api/slot-change-requests/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, responseNote: note, ...(action === "approve" ? { approvedSlotId: replacement } : {}) }) });
      setSuccess(action === "approve" ? "Slot-change request approved. The student's timetable has been updated." : "Slot-change request rejected. The student's timetable is unchanged.");
      refresh(); onSaved();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Unable to decide this request."); refresh(); }
    finally { setBusy(false); onBusyChange?.(false); }
  }
  return <section className="space-y-6 rounded-md border border-border-strong bg-canvas p-4 md:p-6" aria-label="Selected slot-change request">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h2 ref={heading} tabIndex={-1} className="text-title-lg font-semibold text-ink">Request details</h2>
        <p className="mt-1 text-sm text-body">Review the request context before recording a decision.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {staff && <SecondaryButton disabled={loading || busy} onClick={refresh}>Refresh comparison</SecondaryButton>}
        <SecondaryButton disabled={busy} onClick={onClose}>Back to results</SecondaryButton>
      </div>
    </div>
    {error && <Alert tone="error">{error} <SecondaryButton disabled={loading || busy} onClick={refresh}>Retry request details</SecondaryButton></Alert>}
    {loading && <Alert tone="neutral">Loading request details…</Alert>}
    {message && <Alert tone="error">{message}</Alert>}
    {success && <Alert tone="success">{success}</Alert>}
    {data && !staff && <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-muted">{data.request.academicYear} · {humanizeLabel(data.request.season)}</p>
        <StatusBadge
          tone={data.request.status === "approved" ? "success" : data.request.status === "rejected" ? "error" : data.request.status === "pending" ? "info" : "neutral"}
          dot
        >
          {humanizeLabel(data.request.status)}
        </StatusBadge>
      </div>
      <dl className="grid gap-4 rounded-md border border-hairline bg-canvas p-4 sm:grid-cols-2">
        <div>
          <dt className="text-caption text-muted">Course and meeting type</dt>
          <dd className="mt-1 text-sm font-medium text-ink">{data.request.courseCode} · {humanizeLabel(data.request.componentType)}</dd>
        </div>
        <div>
          <dt className="text-caption text-muted">Submitted</dt>
          <dd className="mt-1 text-sm font-medium text-ink">{formatCairoDateTime(data.request.submittedAt)}</dd>
        </div>
      </dl>
      <div className="rounded-md border border-hairline bg-canvas p-4">
        <p className="text-caption text-muted">Meeting you asked to change</p>
        <p className="mt-1 text-sm font-medium text-ink">
          {data.requestedMeeting
            ? `Group ${data.requestedMeeting.groupNumber ?? "—"} · ${data.requestedMeeting.day} ${data.requestedMeeting.startTime}–${data.requestedMeeting.endTime} · Room ${data.requestedMeeting.room}`
            : data.request.currentSlotId}
        </p>
      </div>
      {data.request.preferenceNote && <div>
        <p className="text-caption text-muted">Your preference</p>
        <p className="mt-1 break-words text-sm text-body">{data.request.preferenceNote}</p>
      </div>}
      {data.request.status === "pending" && <Alert tone="info">Staff have not responded yet. Your timetable remains unchanged while this request is reviewed.</Alert>}
      {data.request.status === "approved" && <Alert tone="success">
        {data.approvedMeeting
          ? `Approved replacement: Group ${data.approvedMeeting.groupNumber ?? "—"} · ${data.approvedMeeting.day} ${data.approvedMeeting.startTime}–${data.approvedMeeting.endTime} · Room ${data.approvedMeeting.room}.`
          : `Approved replacement: ${data.request.approvedSlotId ?? "Updated meeting"}.`}
      </Alert>}
      {data.request.status === "rejected" && <Alert tone="neutral">Staff kept your original meeting, so your timetable was not changed.</Alert>}
      {data.request.status === "withdrawn" && <Alert tone="neutral">You withdrew this request before a staff decision.</Alert>}
      {data.request.responseNote && <div className="rounded-md border border-hairline bg-canvas p-4">
        <p className="text-caption text-muted">Staff response</p>
        <p className="mt-1 break-words text-sm text-body">{data.request.responseNote}</p>
      </div>}
      {data.resolvedByName && <p className="text-sm text-muted">Response by {data.resolvedByName}{data.request.resolvedAt ? ` · ${formatCairoDateTime(data.request.resolvedAt)}` : ""}</p>}
    </>}
    {data && staff && <>
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-hairline pb-4">
        <p className="text-sm text-muted">{data.request.academicYear} · {humanizeLabel(data.request.season)}</p>
        <StatusBadge
          tone={data.request.status === "approved" ? "success" : data.request.status === "rejected" ? "error" : data.request.status === "pending" ? "info" : "neutral"}
          dot
        >{humanizeLabel(data.request.status)}</StatusBadge>
      </div>
      <dl className="grid gap-4 rounded-md border border-hairline bg-surface-soft p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div><dt className="text-caption text-muted">Student</dt><dd className="mt-1 text-sm font-medium text-ink">{data.request.studentName}<span className="block font-normal text-body">{data.request.studentId}</span></dd></div>
        <div><dt className="text-caption text-muted">Course and component</dt><dd className="mt-1 text-sm font-medium text-ink">{data.request.courseCode}<span className="block font-normal text-body">{humanizeLabel(data.request.componentType)}</span></dd></div>
        <div><dt className="text-caption text-muted">Advisor</dt><dd className="mt-1 text-sm font-medium text-ink">{data.request.advisorName ?? "Unassigned"}</dd></div>
        <div><dt className="text-caption text-muted">Submitted</dt><dd className="mt-1 text-sm font-medium text-ink">{formatCairoDateTime(data.request.submittedAt)}</dd></div>
      </dl>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-md border border-hairline p-4">
          <p className="text-caption text-muted">Meeting the student wants to change</p>
          <p className="mt-1 text-sm font-medium text-ink">{data.requestedMeeting ? `Group ${data.requestedMeeting.groupNumber ?? "—"} · ${data.requestedMeeting.day} ${data.requestedMeeting.startTime}–${data.requestedMeeting.endTime} · Room ${data.requestedMeeting.room}` : data.request.currentSlotId}</p>
        </div>
        <div className="rounded-md border border-hairline p-4">
          <p className="text-caption text-muted">Current capacity</p>
          <p className="mt-1 text-sm font-medium text-ink">{data.currentSlot?.remainingCapacity !== undefined ? `Group ${data.currentSlot.groupNumber ?? "—"} · ${data.currentSlot.remainingCapacity} of ${data.currentSlot.maxCapacity} seats remain` : "Capacity is unavailable"}</p>
        </div>
      </div>
      {data.request.preferenceNote && <div><p className="text-caption text-muted">Student preference</p><p className="mt-1 break-words text-sm text-body">{data.request.preferenceNote}</p></div>}
      {data.request.status === "pending" && <div className="space-y-4 border-t border-hairline pt-6">
        <SectionHeading level="h3" title="Compare replacement meetings" description="Check availability and timetable clashes before choosing the exact replacement." />
        {data.alternatives.length > 0 && <p className="text-sm text-muted md:hidden">Scroll across to compare all meeting details, remaining seats and clashes.</p>}
        {!data.alternatives.length ? <EmptyState title="No available alternatives">There are no other published meetings for this component.</EmptyState> : <div role="region" aria-label="Alternative meeting comparison, scroll horizontally" tabIndex={0} className="overflow-x-auto rounded-md border border-hairline bg-canvas">
          <table className="w-full text-left text-sm"><caption className="p-4 text-left text-body">Compare replacement meetings. Times are local to Cairo.</caption>
            <thead className="bg-surface-soft text-muted"><tr>{["Slot / group", "Day and time", "Room", "Remaining seats", "Clashes"].map(label => <th className="px-4 py-3 font-medium" key={label}>{label}</th>)}</tr></thead>
            <tbody className="divide-y divide-hairline">{data.alternatives.map(slot => <tr key={slot.slotId}>
              <td className="px-4 py-3 font-medium text-ink">{slot.slotId} / {slot.groupNumber}</td><td className="px-4 py-3 text-body">{slot.day} {slot.startTime}–{slot.endTime}</td><td className="px-4 py-3 text-body">{slot.room}</td><td className="px-4 py-3 text-body">{slot.remainingCapacity} / {slot.maxCapacity}</td><td className="px-4 py-3 text-body">{slot.clashes.length ? slot.clashes.map(other => `${other.courseCode} ${other.type} (${other.startTime}–${other.endTime})`).join(", ") : "None"}</td>
            </tr>)}</tbody>
          </table>
        </div>}
        <div className="space-y-4 rounded-md border border-hairline bg-surface-soft p-4 md:p-6">
          <SectionHeading level="h3" title="Record decision" description="Select the exact meeting to approve, or reject while keeping the student's timetable unchanged." />
          <DropDown label="Exact replacement meeting" value={replacement} disabled={busy || !data.canResolve} onChange={event => setReplacement(event.target.value)}
            options={data.alternatives.map(slot => ({ value: slot.slotId, label: `${slot.slotId} · Group ${slot.groupNumber} · ${slot.day} ${slot.startTime}–${slot.endTime}`, disabled: slot.remainingCapacity <= 0 || slot.clashes.length > 0 }))} />
          <TextField label="Response note (optional)" maxLength={1000} value={note} onChange={event => setNote(event.target.value)} disabled={busy} />
          {!data.canResolve && <Alert tone="info">Approval requires a review-ready schedule, its original meeting and an open advising deadline. You can still reject this pending request.</Alert>}
          <div className="flex flex-wrap gap-2">
            <CreateSomethingButton showIcon={false} isLoading={busy} disabled={loading || !data.canResolve || !chosen || chosen.remainingCapacity <= 0 || chosen.clashes.length > 0} onClick={() => void decide("approve")}>Approve replacement</CreateSomethingButton>
            <SecondaryButton tone="danger" disabled={busy || loading} onClick={() => void decide("reject")}>Reject request</SecondaryButton>
          </div>
        </div>
      </div>}
      {data.request.status !== "pending" && <div className="space-y-4 rounded-md border border-hairline bg-surface-soft p-4">
        <SectionHeading level="h3" title="Recorded decision" description={data.request.resolvedAt ? `Resolved ${formatCairoDateTime(data.request.resolvedAt)}.` : undefined} />
        {data.request.approvedSlotId && <p className="text-sm text-body">Approved replacement: <span className="font-medium text-ink">{data.request.approvedSlotId}</span></p>}
        {data.approvedMeeting && <p className="text-sm text-body">Replacement meeting: Group {data.approvedMeeting.groupNumber ?? "—"} · {data.approvedMeeting.day} {data.approvedMeeting.startTime}–{data.approvedMeeting.endTime} · Room {data.approvedMeeting.room}</p>}
        {data.request.responseNote && <div><p className="text-caption text-muted">Staff response</p><p className="mt-1 break-words text-sm text-body">{data.request.responseNote}</p></div>}
        {data.resolvedByName && <p className="text-sm text-muted">Response by {data.resolvedByName}</p>}
      </div>}
    </>}
  </section>;
}
