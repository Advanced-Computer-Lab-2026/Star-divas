"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import PageShell from "@/components/shared/pageShell";
import PageHeader from "@/components/shared/pageHeader";
import SectionHeading from "@/components/shared/sectionHeading";
import Alert from "@/components/ui/alert";
import EmptyState from "@/components/ui/emptyState";
import DropDown from "@/components/ui/dropDown";
import StatusBadge from "@/components/ui/statusBadge";
import SecondaryButton, { secondaryButtonClasses } from "@/components/ui/secondaryButton";
import FilterChip, { ChipGroup } from "@/components/ui/filterChip";
import { scheduleRequestJson, useScheduleRequests } from "@/hooks/useScheduleRequests";
import { useStudentSchedule } from "@/hooks/useStudentSchedule";
import type { MultiWayProposalView } from "@/types/multiWaySwap.types";
import type { RequestPage } from "@/types/scheduleRequest.types";
import type { TermSeason } from "@/constants";
import { formatCairoDate, formatCairoDateTime, humanizeLabel } from "@/utils/format.utils";
import ScheduleSwapsPanel from "./scheduleSwapsPanel";
import EligibleSwapGroupsCard from "./eligibleSwapGroupsCard";

interface SwapTerm { id: string; academicYear: string; season: TermSeason; swapDeadline: string; isOpen: boolean }

function SwapRequests({ term }: { term: string }) {
  const { data, error, isLoading, isRefreshing, refresh } = useStudentSchedule({ term });
  return <>
    {isLoading && <Alert tone="neutral">Loading your schedule and eligible groups…</Alert>}
    {error && <Alert tone="error">{error.message} <SecondaryButton onClick={refresh} disabled={isLoading || isRefreshing}>Retry schedule</SecondaryButton></Alert>}
    {data && <section aria-labelledby="schedule-changes-title" className="space-y-8 rounded-md border border-hairline bg-surface-soft p-4 md:p-6">
      <SectionHeading id="schedule-changes-title" title="Change your schedule"
        description="Compare compatible groups first, then request or complete a whole-schedule swap." />
      <EligibleSwapGroupsCard key={`groups-${data.term.id}`} groups={data.eligibleSwapGroups ?? []} />
      <ScheduleSwapsPanel key={data.term.id} schedule={data} />
    </section>}
  </>;
}

function SwapMatches({ term, onCreateRequest, onBusyChange }: {
  term: SwapTerm; onCreateRequest: () => void; onBusyChange: (busy: boolean) => void;
}) {
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ error?: string; success?: string }>({});
  const { data, error, loading, refresh } = useScheduleRequests<RequestPage<MultiWayProposalView>>(
    `/api/student/swaps/multi-way?term=${term.id}&page=${page}`);
  const initialLoading = loading && !data;
  useEffect(() => {
    if (busy || loading) return;
    const interval = window.setInterval(refresh, 10000);
    return () => window.clearInterval(interval);
  }, [busy, loading, refresh]);

  async function respond(proposal: MultiWayProposalView, action: "confirm" | "decline") {
    setBusy(proposal.id); onBusyChange(true); setMessage({});
    try {
      const result = await scheduleRequestJson<MultiWayProposalView>(`/api/student/swaps/multi-way/${proposal.id}/respond`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }),
      });
      setMessage(result.status === "completed"
        ? { success: "All three students confirmed. Your group and complete timetable have been updated." }
        : result.status === "expired" ? { error: "This match is no longer eligible. Your schedule has not changed through this match." }
          : result.status === "declined" ? { success: "This match was declined. Your schedule has not changed." }
            : { success: "Your confirmation is saved. Your schedule will change when all three students confirm." });
      refresh(); window.dispatchEvent(new Event("schedule-updated"));
    } catch (error) { setMessage({ error: error instanceof Error ? error.message : "Unable to respond. Please try again." }); }
    finally { setBusy(null); onBusyChange(false); }
  }

  return <section className="space-y-4" aria-labelledby="swap-matches-title" aria-busy={Boolean(busy)}>
    <SectionHeading id="swap-matches-title" title="Your matches" description="Everyone stays anonymous. Your timetable changes only after all three students confirm." />
    <div aria-live="polite" className="space-y-4">
      {message.error && <Alert tone="error">{message.error}</Alert>}
      {message.success && <Alert tone="success">{message.success}</Alert>}
      {error && <Alert tone="error">{error} <SecondaryButton onClick={refresh} disabled={loading || Boolean(busy)}>Retry matches</SecondaryButton></Alert>}
      {loading && !data && <Alert tone="neutral">Loading your three-way matches…</Alert>}
      {data?.items.length === 0 && <EmptyState title="No three-way matches yet">
        Submit a swap request with your preferred groups. When three compatible requests form a loop, your match will appear here.
        <div className="mt-4"><SecondaryButton onClick={onCreateRequest}>View swap requests</SecondaryButton></div>
      </EmptyState>}
      {data?.items.map(proposal => <article key={proposal.id} id={`swap-proposal-${proposal.id}`} aria-labelledby={`swap-proposal-title-${proposal.id}`} className="space-y-4 rounded-xl border border-hairline bg-canvas p-4 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h3 id={`swap-proposal-title-${proposal.id}`} className="text-title-md font-medium text-ink">Group {proposal.fromGroup} to Group {proposal.toGroup}</h3>
            <p className="mt-2 text-sm text-muted">Matched {formatCairoDateTime(proposal.createdAt)}</p>
          </div>
          <StatusBadge tone={proposal.status === "completed" ? "success" : proposal.status === "pending" ? "info" : "neutral"} dot>{humanizeLabel(proposal.status)}</StatusBadge>
        </div>
        <ol className="grid gap-3 sm:grid-cols-3" aria-label="Three-way group rotation">
          {proposal.groups.map(group => <li key={group.fromGroup} className={`rounded-md border p-4 text-sm ${group.fromGroup === proposal.fromGroup
            ? "border-info-pill-border bg-primary-container text-on-primary-container" : "border-hairline bg-surface-soft text-body"}`}>
            <span className="block font-medium tabular-nums">Group {group.fromGroup} to Group {group.toGroup}</span>
            <span className="mt-1 block">{group.fromGroup === proposal.fromGroup ? "Your move" : "Another student's move"}</span>
          </li>)}
        </ol>
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-body">
          <p className="tabular-nums">{proposal.confirmationCount} of 3 students confirmed</p>
          {proposal.status === "pending" && <p>Confirm by {formatCairoDate(proposal.deadline)} (Cairo)</p>}
        </div>
        {proposal.status === "pending" ? <>
          {proposal.confirmed && <Alert tone="info">You confirmed this match. Waiting for the other students. You can still decline before the swap completes.</Alert>}
          {!proposal.confirmed && <p className="text-sm text-body">Confirming agrees to move your complete timetable to Group {proposal.toGroup} once everyone accepts.</p>}
          <div className="flex flex-wrap gap-2">
            {!proposal.confirmed && <SecondaryButton disabled={Boolean(busy) || initialLoading || !term.isOpen} onClick={() => void respond(proposal, "confirm")}>
              {busy === proposal.id ? "Saving response…" : `Confirm move to Group ${proposal.toGroup}`}
            </SecondaryButton>}
            <SecondaryButton tone="danger" disabled={Boolean(busy) || initialLoading || !term.isOpen} onClick={() => void respond(proposal, "decline")}>Decline match</SecondaryButton>
          </div>
        </> : proposal.status === "completed" ? <>
          <p className="text-sm text-body">Completed {proposal.completedAt ? formatCairoDateTime(proposal.completedAt) : "successfully"}. Your complete timetable moved to Group {proposal.toGroup}.</p>
          <Link className={secondaryButtonClasses()} href={`/student/schedule?term=${term.id}`}>View updated schedule</Link>
        </> : <p className="text-sm text-muted">{proposal.status === "declined" ? "A student declined this match. No swap was applied." : "This match expired or its requests are no longer eligible. No swap was applied through this match."}</p>}
      </article>)}
    </div>
    {(page > 1 || data?.hasMore) && <div className="flex flex-wrap items-center gap-2">
      <SecondaryButton disabled={page === 1 || initialLoading || Boolean(busy)} onClick={() => setPage(value => value - 1)}>Previous</SecondaryButton>
      <span className="text-sm text-muted tabular-nums">Page {page}</span>
      <SecondaryButton disabled={!data?.hasMore || initialLoading || Boolean(busy)} onClick={() => setPage(value => value + 1)}>Next</SecondaryButton>
    </div>}
  </section>;
}

export default function MultiWaySwapWorkspace({ initialTerm }: { initialTerm?: string }) {
  const router = useRouter();
  const [view, setView] = useState<"matches" | "requests">("requests");
  const [busy, setBusy] = useState(false);
  const { data: terms, error, loading, refresh } = useScheduleRequests<SwapTerm[]>("/api/student/swaps/multi-way/terms");
  const selected = terms?.find(term => term.id === initialTerm)
    ?? [...(terms ?? [])].reverse().find(term => term.isOpen) ?? terms?.[0];
  return <PageShell><div className="space-y-section">
    <PageHeader title="Switch groups" description="Keep your subjects and move to another student's complete timetable when all three students confirm."
      actions={selected ? <div className="w-full md:w-72"><DropDown label="Academic term" value={selected.id} disabled={busy}
        onChange={event => { router.replace(`/student/swaps?term=${encodeURIComponent(event.target.value)}`); }}
        options={terms?.map(term => ({ value: term.id, label: `${term.season} ${term.academicYear}` }))} /></div> : undefined} />
    {error && <Alert tone="error">{error} <SecondaryButton onClick={refresh} disabled={loading}>Retry terms</SecondaryButton></Alert>}
    {loading && !terms && <Alert tone="neutral">Loading your academic terms…</Alert>}
    {terms?.length === 0 && <EmptyState title="No processed schedules yet">Three-way swaps become available when your standard group schedule has been processed.</EmptyState>}
    {selected && <>
      <Alert tone={selected.isOpen ? "info" : "neutral"} title={selected.isOpen ? "Swap requests open" : "Swap requests closed"}>
        Swap deadline: {formatCairoDate(selected.swapDeadline)} (Cairo). {selected.isOpen
          ? "Choose your destination groups in Swap requests. Compatible three-way matches appear automatically for you to confirm."
          : "You can review your history. New swaps and confirmations are unavailable after the deadline."}
      </Alert>
      <ChipGroup role="tablist" aria-label="Swap workspace">
        <FilterChip id="swap-requests-tab" role="tab" selected={view === "requests"} aria-selected={view === "requests"} aria-controls="swap-workspace-panel" disabled={busy} onClick={() => setView("requests")}>Swap requests</FilterChip>
        <FilterChip id="swap-matches-tab" role="tab" selected={view === "matches"} aria-selected={view === "matches"} aria-controls="swap-workspace-panel" disabled={busy} onClick={() => setView("matches")}>Three-way matches</FilterChip>
      </ChipGroup>
      <div id="swap-workspace-panel" role="tabpanel" aria-labelledby={view === "matches" ? "swap-matches-tab" : "swap-requests-tab"}>
        {view === "matches" ? <SwapMatches key={selected.id} term={selected} onCreateRequest={() => setView("requests")} onBusyChange={setBusy} />
          : <SwapRequests key={selected.id} term={selected.id} />}
      </div>
    </>}
  </div></PageShell>;
}
