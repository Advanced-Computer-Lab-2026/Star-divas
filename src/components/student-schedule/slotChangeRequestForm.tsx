"use client";
import { useState } from "react";
import Link from "next/link";
import type { WeeklySchedule } from "@/types/schedule.types";
import { scheduleRequestJson } from "@/hooks/useScheduleRequests";
import SectionHeading from "@/components/shared/sectionHeading";
import DropDown from "@/components/ui/dropDown";
import { TextField } from "@/components/ui/textField";
import SecondaryButton, { secondaryButtonClasses } from "@/components/ui/secondaryButton";
import Alert from "@/components/ui/alert";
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
    <SectionHeading title="Slot-change requests" description="Ask your Advisor or Coordinator to review one assigned meeting. Requests are available through the advising deadline while your schedule is ready for review." />
    {schedule.status === "readyForStudentReview" && <div className="space-y-4 rounded-md border border-hairline p-6">
      <Alert tone={canSubmit ? "info" : "neutral"}>{schedule.requestWindow?.deadline
        ? `Advising deadline: ${formatCairoDate(schedule.requestWindow.deadline)} (Cairo). ${canSubmit ? "Slot-change requests are open through this date." : "New requests are closed; your history remains available."}`
        : "The advising deadline is not available. Contact the scheduling team before submitting a request."}</Alert>
      <DropDown label="Assigned meeting" value={selected} onChange={event => setSelected(event.target.value)} disabled={busy || !canSubmit}
        options={schedule.slots.map(item => ({ value: `${item.courseCode}:${item.slotId}`, label: `${item.courseCode} · ${item.type} · ${item.day} ${item.startTime}–${item.endTime} · ${item.room}` }))} />
      <TextField label="Preference note (optional)" value={note} maxLength={1000} disabled={busy || !canSubmit} onChange={event => setNote(event.target.value)} helperText="You may suggest a preferred group or day." />
      <SecondaryButton disabled={!slot || busy || !canSubmit} onClick={() => void submit()}>Submit slot-change request</SecondaryButton>
    </div>}
    {schedule.status === "processed" && <Alert tone="info">Your schedule is processed. New pre-processing slot-change requests are closed.</Alert>}
    {error && <Alert tone="error">{error}</Alert>}
    {success && <Alert tone="success">{success}</Alert>}
    <Link className={secondaryButtonClasses()} href={`/student/slot-changes?term=${schedule.term.id}`}>View my requests and responses</Link>
  </section>;
}
