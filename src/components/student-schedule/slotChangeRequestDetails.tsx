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
  return <section className="space-y-4 rounded-md border border-border-strong bg-surface-soft p-6" aria-label="Selected slot-change request">
    <div className="flex flex-wrap items-center justify-between gap-4"><h2 ref={heading} tabIndex={-1} className="text-title-lg font-normal text-ink">Request details</h2><SecondaryButton disabled={busy} onClick={onClose}>Back to results</SecondaryButton></div>
    {error && <Alert tone="error">{error} <SecondaryButton disabled={loading || busy} onClick={refresh}>Retry request details</SecondaryButton></Alert>}
    {loading && <Alert tone="neutral">Loading request details…</Alert>}
    {message && <Alert tone="error">{message}</Alert>}
    {success && <Alert tone="success">{success}</Alert>}
    {data && <>
      <div className="flex flex-wrap items-center justify-between gap-4"><p className="text-sm text-muted">{data.request.academicYear} · {data.request.season}</p><SecondaryButton disabled={loading || busy} onClick={refresh}>Refresh comparison</SecondaryButton></div>
      <p className="text-sm text-body">{data.request.studentName} ({data.request.studentId}) · {data.request.courseCode} · {humanizeLabel(data.request.componentType)} · {humanizeLabel(data.request.status)}</p>
      <p className="text-sm text-muted">Submitted {formatCairoDateTime(data.request.submittedAt)}. {data.request.resolvedAt ? `Resolved ${formatCairoDateTime(data.request.resolvedAt)}.` : "Awaiting a response."}</p>
      {data.request.preferenceNote && <p className="break-words text-sm text-body">Preference: {data.request.preferenceNote}</p>}
      {data.request.responseNote && <p className="break-words text-sm text-body">Staff response: {data.request.responseNote}</p>}
      {data.request.approvedSlotId && <p className="text-sm text-body">Approved replacement: {data.request.approvedSlotId}</p>}
      {data.approvedMeeting && <p className="text-sm text-body">Replacement meeting: Group {data.approvedMeeting.groupNumber} · {data.approvedMeeting.day} {data.approvedMeeting.startTime}–{data.approvedMeeting.endTime} · Room {data.approvedMeeting.room}</p>}
      {data.resolvedByName && <p className="text-sm text-muted">Response by {data.resolvedByName}</p>}
      {staff && <p className="text-sm text-muted">Advisor: {data.request.advisorName ?? "Unassigned"}</p>}
      <p className="text-sm text-body">Requested meeting: {data.requestedMeeting ? `Group ${data.requestedMeeting.groupNumber} · ${data.requestedMeeting.day} ${data.requestedMeeting.startTime}–${data.requestedMeeting.endTime} · Room ${data.requestedMeeting.room}` : data.request.currentSlotId}</p>
      {staff && data.currentSlot?.remainingCapacity !== undefined && <p className="text-sm text-body">Current group {data.currentSlot.groupNumber} · Remaining seats: {data.currentSlot.remainingCapacity} / {data.currentSlot.maxCapacity}</p>}
      {staff && data.request.status === "pending" && <>
        {data.alternatives.length > 0 && <p className="text-sm text-muted md:hidden">Scroll across to compare all meeting details, remaining seats and clashes.</p>}
        {!data.alternatives.length ? <EmptyState title="No available alternatives">There are no other published meetings for this component.</EmptyState> : <div role="region" aria-label="Alternative meeting comparison, scroll horizontally" tabIndex={0} className="overflow-x-auto rounded-md border border-hairline bg-canvas">
          <table className="w-full text-left text-sm"><caption className="p-4 text-left text-body">Compare replacement meetings. Times are local to Cairo.</caption>
            <thead className="bg-surface-soft text-muted"><tr>{["Slot / group", "Day and time", "Room", "Remaining seats", "Clashes"].map(label => <th className="px-4 py-3 font-medium" key={label}>{label}</th>)}</tr></thead>
            <tbody className="divide-y divide-hairline">{data.alternatives.map(slot => <tr key={slot.slotId}>
              <td className="px-4 py-3 font-medium text-ink">{slot.slotId} / {slot.groupNumber}</td><td className="px-4 py-3 text-body">{slot.day} {slot.startTime}–{slot.endTime}</td><td className="px-4 py-3 text-body">{slot.room}</td><td className="px-4 py-3 text-body">{slot.remainingCapacity} / {slot.maxCapacity}</td><td className="px-4 py-3 text-body">{slot.clashes.length ? slot.clashes.map(other => `${other.courseCode} ${other.type} (${other.startTime}–${other.endTime})`).join(", ") : "None"}</td>
            </tr>)}</tbody>
          </table>
        </div>}
        <DropDown label="Exact replacement meeting" value={replacement} disabled={busy || !data.canResolve} onChange={event => setReplacement(event.target.value)}
          options={data.alternatives.map(slot => ({ value: slot.slotId, label: `${slot.slotId} · Group ${slot.groupNumber} · ${slot.day} ${slot.startTime}–${slot.endTime}`, disabled: slot.remainingCapacity <= 0 || slot.clashes.length > 0 }))} />
        <TextField label="Response note (optional)" maxLength={1000} value={note} onChange={event => setNote(event.target.value)} disabled={busy} />
        {!data.canResolve && <Alert tone="info">Approval requires a review-ready schedule, its original meeting and an open advising deadline. You can still reject this pending request.</Alert>}
        <div className="flex flex-wrap gap-2">
          <SecondaryButton disabled={busy || loading || !data.canResolve || !chosen || chosen.remainingCapacity <= 0 || chosen.clashes.length > 0} onClick={() => void decide("approve")}>Approve replacement</SecondaryButton>
          <SecondaryButton tone="danger" disabled={busy || loading} onClick={() => void decide("reject")}>Reject request</SecondaryButton>
        </div>
      </>}
    </>}
  </section>;
}
