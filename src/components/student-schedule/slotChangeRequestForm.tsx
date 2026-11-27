"use client";
import { useState } from "react";
import Link from "next/link";
import type { WeeklySchedule } from "@/types/schedule.types";
import { scheduleRequestJson } from "@/hooks/useScheduleRequests";
import SectionHeading from "@/components/shared/sectionHeading";
import DropDown from "@/components/ui/dropDown";
import { TextField } from "@/components/ui/textField";
import { secondaryButtonClasses } from "@/components/ui/secondaryButton";
import CreateSomethingButton from "@/components/ui/createSomethingButton";
import Alert from "@/components/ui/alert";
import StatusBadge from "@/components/ui/statusBadge";
import { formatCairoDate } from "@/utils/format.utils";

export default function SlotChangeRequestForm({ schedule }: { schedule: WeeklySchedule }) {
  const [selected, setSelected] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const slot = schedule.slots.find(item => `${item.courseCode}:${item.slotId}` === selected);
  const canSubmit = schedule.requestWindow?.isOpen === true;
  async function submit() {
    if (!slot || !canSubmit) return;
    setBusy(true); setError(""); setSuccess("");
    try {
      await scheduleRequestJson("/api/slot-change-requests", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ term: schedule.term.id, courseCode: slot.courseCode, currentSlotId: slot.slotId, preferenceNote: note }) });
      setNote(""); setSelected(""); setSuccess("Request submitted. Your timetable stays unchanged until staff approval.");
      window.dispatchEvent(new Event("schedule-updated"));
    } catch (error) { setError(error instanceof Error ? error.message : "Unable to submit the request."); }
    finally { setBusy(false); }
  }
  return <section className="space-y-4" aria-label="Request a slot change">
    <SectionHeading
      title="Request a different meeting"
      description="Choose one assigned lecture, tutorial, or lab. Staff will review alternatives; your timetable does not change until approval."
      level="h3"
    />
    {schedule.status === "readyForStudentReview" && <div className="space-y-4 rounded-md border border-hairline bg-canvas p-4 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h4 className="text-base font-medium text-ink">New slot-change request</h4>
          <p className="mt-1 text-sm text-body">Only the selected meeting is reviewed; you cannot change it directly.</p>
        </div>
        <StatusBadge tone={canSubmit ? "info" : "neutral"} dot>{canSubmit ? "Requests open" : "Requests closed"}</StatusBadge>
      </div>
      <Alert tone={canSubmit ? "info" : "neutral"}>{schedule.requestWindow?.deadline
        ? `Advising deadline: ${formatCairoDate(schedule.requestWindow.deadline)} (Cairo). ${canSubmit ? "You can submit through this date." : "The deadline has passed, but your request history remains available."}`
        : "The advising deadline is unavailable. Contact the scheduling team before submitting a request."}</Alert>
      <DropDown label="Meeting to change" value={selected} onChange={event => setSelected(event.target.value)} disabled={busy || !canSubmit}
        options={schedule.slots.map(item => ({ value: `${item.courseCode}:${item.slotId}`, label: `${item.courseCode} · ${item.type} · ${item.day} ${item.startTime}–${item.endTime} · ${item.room}` }))} />
      <TextField label="Preference note (optional)" value={note} maxLength={1000} disabled={busy || !canSubmit} onChange={event => setNote(event.target.value)} helperText="For example, suggest a preferred group or day. Approval is not guaranteed." />
      <div className="space-y-2">
        <CreateSomethingButton showIcon={false} disabled={!slot || busy || !canSubmit} onClick={() => void submit()}>Submit slot-change request</CreateSomethingButton>
        <p className="text-sm text-muted">
          {!canSubmit ? "Submission is unavailable because the advising window is closed." : slot ? "The selected meeting will stay unchanged while staff review your request." : "Choose a meeting to continue."}
        </p>
      </div>
    </div>}
    {schedule.status === "processed" && <Alert tone="info">This schedule is final. New pre-processing slot-change requests are closed, but you can still review earlier responses.</Alert>}
    {error && <Alert tone="error">{error}</Alert>}
    {success && <Alert tone="success">{success}</Alert>}
    <Link className={secondaryButtonClasses()} href={`/student/slot-changes?term=${schedule.term.id}`}>View my requests and responses</Link>
  </section>;
}
