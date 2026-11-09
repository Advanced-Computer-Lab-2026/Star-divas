"use client";
import { useState } from "react";
import type { WeeklySchedule as ScheduleData } from "@/types/schedule.types";
import type { OpenSwap, RequestPage, SwapHistory } from "@/types/scheduleRequest.types";
import { scheduleRequestJson, useScheduleRequests } from "@/hooks/useScheduleRequests";
import { formatCairoDate, formatCairoDateTime, humanizeLabel } from "@/utils/format.utils";
import SectionHeading from "@/components/shared/sectionHeading";
import Alert from "@/components/ui/alert";
import EmptyState from "@/components/ui/emptyState";
import SecondaryButton from "@/components/ui/secondaryButton";
import CreateSomethingButton from "@/components/ui/createSomethingButton";
import SelectableTile from "@/components/ui/selectableTile";
import StatusBadge from "@/components/ui/statusBadge";
import WeeklySchedule from "./weeklySchedule";

export default function ScheduleSwapsPanel({ schedule }: { schedule: ScheduleData }) {
  const [view, setView] = useState<"own" | "open">("own");
  const [page, setPage] = useState(1);
  const [groups, setGroups] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ error?: string; success?: string }>({});
  const eligibleGroups = schedule.eligibleSwapGroups ?? [];
  const selectedGroups = groups.filter(value => eligibleGroups.some(group => group.studyGroup === value));
  const canSubmit = schedule.requestWindow?.isOpen === true;
  const { data, error, loading, refresh } = useScheduleRequests<RequestPage<SwapHistory | OpenSwap>>(
    `/api/schedule-swaps?term=${schedule.term.id}&view=${view}&page=${page}`);
  async function mutate(id?: string, action?: string) {
    setBusy(true); setMessage({});
    try {
      await scheduleRequestJson(id ? `/api/schedule-swaps/${id}` : "/api/schedule-swaps", {
        method: id ? "PATCH" : "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(id ? { action } : { term: schedule.term.id, desiredGroups: selectedGroups }),
      });
      setGroups([]); setMessage({ success: action === "complete" ? "Swap completed. Your schedule has been updated." : action === "withdraw" ? "Swap request withdrawn." : "Swap request submitted." });
      refresh(); window.dispatchEvent(new Event("schedule-updated"));
    } catch (error) { setMessage({ error: error instanceof Error ? error.message : "Unable to update the request." }); }
    finally { setBusy(false); }
  }
  return <section className="space-y-4" aria-label="Whole-schedule swaps">
    <SectionHeading title="Whole-schedule swaps" description="Choose destination groups, browse anonymous requests, or check your swap history." />
    <div className="space-y-4 rounded-md border border-hairline p-6">
      <p className="text-sm text-body">Current group: {schedule.studyGroup}. Your complete processed timetable is attached automatically.</p>
      <Alert tone={canSubmit ? "info" : "neutral"}>{schedule.requestWindow?.deadline
        ? `Swap deadline: ${formatCairoDate(schedule.requestWindow.deadline)} (Cairo). ${canSubmit ? "Requests are open through this date." : "New swaps are closed; your history remains available."}`
        : "The swap deadline is not available. Contact the scheduling team before submitting a request."}</Alert>
      <div className="grid gap-4 md:grid-cols-3" role="group" aria-label="Desired destination groups">
        {eligibleGroups.map(group => <SelectableTile key={group.studyGroup} selected={selectedGroups.includes(group.studyGroup)} disabled={busy || !canSubmit}
          onClick={() => setGroups(current => current.includes(group.studyGroup) ? current.filter(value => value !== group.studyGroup) : [...current, group.studyGroup])}>
          <span>Group {group.studyGroup}</span><span className="text-muted">{group.daysOff.join(", ")} off</span>
        </SelectableTile>)}
      </div>
      {!schedule.eligibleSwapGroups?.length && <EmptyState title="No eligible destination groups">No published group has exactly your registered subjects.</EmptyState>}
      <CreateSomethingButton showIcon={false} disabled={!selectedGroups.length || busy || !canSubmit} onClick={() => void mutate()}>Submit swap request</CreateSomethingButton>
    </div>
    <div className="flex flex-wrap gap-2">
      <SecondaryButton aria-pressed={view === "own"} onClick={() => { setView("own"); setPage(1); }}>My requests and completed swaps</SecondaryButton>
      <SecondaryButton aria-pressed={view === "open"} onClick={() => { setView("open"); setPage(1); }}>Eligible open swaps</SecondaryButton>
      <SecondaryButton onClick={refresh} disabled={loading}>Refresh requests</SecondaryButton>
    </div>
    {message.error && <Alert tone="error">{message.error}</Alert>}
    {message.success && <Alert tone="success">{message.success}</Alert>}
    {error && <Alert tone="error">{error}</Alert>}
    {loading && <Alert tone="neutral">Loading swap requests…</Alert>}
    {!loading && data?.items.length === 0 && <EmptyState title="No swap requests">{view === "open" ? "No open requests currently match your group and registered subjects." : "Your submitted and completed swaps will appear here."}</EmptyState>}
    {data?.items.map(item => <article key={item.id} className="space-y-4 rounded-md border border-hairline p-6">
      <h3 className="text-title-md font-normal text-ink">{"status" in item && item.status === "completed"
        ? `Group ${item.isRequester ? item.currentGroup : item.matchedGroup} → ${item.isRequester ? item.matchedGroup : item.currentGroup}`
        : `Group ${item.currentGroup} swap request`}</h3>
      <p className="text-sm text-body">Desired groups: {item.desiredGroups.join(", ")}</p>
      {"slots" in item ? <>
        <WeeklySchedule headingId={`swap-${item.id}`} level="h3" title={`Group ${item.currentGroup} complete schedule`}
          slots={item.slots.map(slot => ({ ...slot, courseName: schedule.registeredCourses?.find(course => course.courseCode === slot.courseCode)?.courseName ?? slot.courseCode }))} />
        <SecondaryButton disabled={busy || loading} onClick={() => void mutate(item.id, "complete")}>Complete swap into group {item.currentGroup}</SecondaryButton>
      </> : <>
        <StatusBadge tone={item.status === "completed" ? "success" : "neutral"}>{humanizeLabel(item.status)}</StatusBadge>
        <p className="text-sm text-muted">Submitted {formatCairoDateTime(item.submittedAt)}</p>
        {item.completedAt && <p className="text-sm text-body">Completed {formatCairoDateTime(item.completedAt)}. Your group changed from {item.isRequester ? item.currentGroup : item.matchedGroup} to {item.isRequester ? item.matchedGroup : item.currentGroup}.</p>}
        {item.status === "open" && item.isRequester && <SecondaryButton tone="danger" disabled={busy || loading} onClick={() => void mutate(item.id, "withdraw")}>Withdraw request</SecondaryButton>}
      </>}
    </article>)}
    <div className="flex flex-wrap items-center gap-2 border-t border-hairline pt-4">
      <SecondaryButton disabled={page === 1 || loading || busy} onClick={() => setPage(value => value - 1)}>Previous</SecondaryButton>
      <span className="text-sm text-muted">Page {page}</span>
      <SecondaryButton disabled={!data?.hasMore || loading || busy} onClick={() => setPage(value => value + 1)}>Next</SecondaryButton>
    </div>
  </section>;
}
