"use client";

/**
 * File overview: Controls the Student Schedule page states, including fetching,
 * loading, failures, refresh, and navigation back to the dashboard.
 * Includes staff actions to:
 * - Mark ready for review (Requirement 80)
 * - Process valid schedule (Requirement 81)
 * - Reopen processed schedule with reason (Requirement 82)
 */
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useStudentSchedule } from "@/hooks/useStudentSchedule";
import type { ScheduleQuery } from "@/types/schedule.types";
import Alert from "@/components/ui/alert";
import DropDown from "@/components/ui/dropDown";
import SecondaryButton, { secondaryButtonClasses } from "@/components/ui/secondaryButton";
import PageHeader from "@/components/shared/pageHeader";
import PageShell from "@/components/shared/pageShell";
import { TextField } from "@/components/ui/textField";
import StudentScheduleView from "./studentScheduleView";

function errorTitle(status: number): string {
  if (status === 401) return "Sign in to view your schedule";
  if (status === 403) return "Schedule access restricted";
  if (status === 404) return "Schedule not available yet";
  if (status === 409) return "Schedule data needs attention";
  return "Unable to load schedule";
}

export default function StudentScheduleScreen({
  children,
  termParam = "term",
  backHref,
  ...query
}: ScheduleQuery & { children?: ReactNode; termParam?: "term" | "termId"; backHref?: string }) {
  const router = useRouter();
  const { isLoading, isRefreshing, data, error, refresh } = useStudentSchedule(query);
  const [selectedTerm, setSelectedTerm] = useState("");

  // Requirement 80: Mark ready for review state
  const [isMarkingReady, setIsMarkingReady] = useState(false);
  const [markReadyError, setMarkReadyError] = useState<string | null>(null);
  const [markReadySuccess, setMarkReadySuccess] = useState<string | null>(null);

  // Requirement 81: Process schedule state
  const [isProcessing, setIsProcessing] = useState(false);
  const [processError, setProcessError] = useState<string | null>(null);
  const [processSuccess, setProcessSuccess] = useState<string | null>(null);

  // Requirement 82: Reopen schedule state
  const [isReopenPromptOpen, setIsReopenPromptOpen] = useState(false);
  const [reopenReason, setReopenReason] = useState("");
  const [isReopening, setIsReopening] = useState(false);
  const [reopenError, setReopenError] = useState<string | null>(null);
  const [reopenSuccess, setReopenSuccess] = useState<string | null>(null);

  const termChoices = error?.terms ?? [];
  const activeSelectedTerm = termChoices.some((term) => term.id === selectedTerm)
    ? selectedTerm
    : termChoices[0]?.id ?? "";
  const isStaffView = Boolean(query.studentId);
  const title = isStaffView ? "Student schedule" : "Weekly schedule";
  const errorMessage = error?.status === 400 ? "This schedule link is not valid." : error?.message;
  const isBusy = isLoading || isRefreshing;

  async function handleMarkReadyForReview() {
    if (!data) return;
    setIsMarkingReady(true);
    setMarkReadyError(null);
    setMarkReadySuccess(null);

    try {
      const res = await fetch("/api/schedules/advising/ready-for-review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          studentId: data.student.studentId,
          termId: data.term.id,
        }),
      });

      const json = await res.json().catch(() => null);

      if (!res.ok || !json?.success) {
        throw new Error(json?.error || "Failed to mark schedule as ready for student review.");
      }

      setMarkReadySuccess("Schedule successfully marked as Ready for Student Review.");
      refresh();
      window.dispatchEvent(new Event("schedule-updated"));
    } catch (err: unknown) {
      setMarkReadyError(
        err instanceof Error ? err.message : "Failed to mark schedule as ready for student review."
      );
    } finally {
      setIsMarkingReady(false);
    }
  }

  async function handleProcessSchedule() {
    if (!data) return;
    setIsProcessing(true);
    setProcessError(null);
    setProcessSuccess(null);

    try {
      const res = await fetch("/api/schedules/advising/process", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          studentId: data.student.studentId,
          termId: data.term.id,
        }),
      });

      const json = await res.json().catch(() => null);

      if (!res.ok || !json?.success) {
        throw new Error(json?.error || "Failed to process schedule.");
      }

      setProcessSuccess("Schedule successfully processed and finalized.");
      refresh();
      window.dispatchEvent(new Event("schedule-updated"));
    } catch (err: unknown) {
      setProcessError(
        err instanceof Error ? err.message : "Failed to process schedule."
      );
    } finally {
      setIsProcessing(false);
    }
  }

  async function handleReopenSchedule() {
    if (!data) return;
    if (!reopenReason.trim()) {
      setReopenError("A reason for reopening the schedule is required.");
      return;
    }

    setIsReopening(true);
    setReopenError(null);
    setReopenSuccess(null);

    try {
      const res = await fetch("/api/schedules/advising/reopen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          studentId: data.student.studentId,
          termId: data.term.id,
          reason: reopenReason.trim(),
        }),
      });

      const json = await res.json().catch(() => null);

      if (!res.ok || !json?.success) {
        throw new Error(json?.error || "Failed to reopen schedule.");
      }

      setReopenSuccess("Schedule successfully reopened and returned to draft status.");
      setIsReopenPromptOpen(false);
      setReopenReason("");
      refresh();
      window.dispatchEvent(new Event("schedule-updated"));
    } catch (err: unknown) {
      setReopenError(
        err instanceof Error ? err.message : "Failed to reopen schedule."
      );
    } finally {
      setIsReopening(false);
    }
  }

  const canMarkReady = Boolean(
    data?.canEditSchedule &&
    data.student.role === "advisingStudent" &&
    (data.status === "draft" || data.status === "reopened")
  );

  const canProcess = Boolean(
    data?.canEditSchedule &&
    data.student.role === "advisingStudent" &&
    data.status === "readyForStudentReview"
  );

  const canReopen = Boolean(
    data?.canEditSchedule &&
    data.student.role === "advisingStudent" &&
    data.status === "processed"
  );

  const headerAction = (
    <div className="flex flex-wrap items-center gap-2">
      {canMarkReady && (
        <SecondaryButton size="sm"
          disabled={isBusy || isMarkingReady || (data?.slots.length ?? 0) === 0}
          onClick={handleMarkReadyForReview}
        >
          {isMarkingReady ? "Marking ready…" : "Mark ready for student review"}
        </SecondaryButton>
      )}
      {canProcess && (
        <SecondaryButton size="sm"
          disabled={isBusy || isProcessing || (data?.slots.length ?? 0) === 0}
          onClick={handleProcessSchedule}
        >
          {isProcessing ? "Processing…" : "Process schedule"}
        </SecondaryButton>
      )}
      {canReopen && (
        <SecondaryButton
          size="sm"
          disabled={isBusy || isReopening}
          onClick={() => {
            setIsReopenPromptOpen(true);
            setReopenError(null);
          }}
        >
          Reopen schedule
        </SecondaryButton>
      )}
      <SecondaryButton size="sm" onClick={refresh} disabled={isBusy}>
        {isBusy ? "Refreshing…" : "Refresh schedule"}
      </SecondaryButton>
      {backHref && <Link href={backHref} className={secondaryButtonClasses({ size: "sm" })}>Back to student</Link>}
    </div>
  );

  const isExpectedEmpty = error?.status === 404;
  const needsTermChoice = error?.status === 409 && termChoices.length > 1;
  const canRetry = error !== undefined
    && !needsTermChoice
    && (error.status === 0 || error.status === 409 || error.status >= 500);

  function openSelectedTerm() {
    if (!activeSelectedTerm) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("term");
    url.searchParams.delete("termId");
    url.searchParams.set(termParam, activeSelectedTerm);
    router.push(`${url.pathname}?${url.searchParams.toString()}`);
  }

  return (
    <PageShell>
      <div className="space-y-section">
        {isLoading ? (
          <>
            <PageHeader
              title={title}
              description="View the latest timetable for the selected academic term."
              actions={headerAction}
            />
            <Alert>Loading the latest schedule…</Alert>
          </>
        ) : error ? (
          <>
            <PageHeader title={title} actions={headerAction} />
            <Alert
              tone={isExpectedEmpty ? "neutral" : needsTermChoice ? "info" : "error"}
              title={needsTermChoice ? "Choose an academic term" : errorTitle(error.status)}
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <p>{errorMessage}</p>
                  {isExpectedEmpty ? (
                    <p className="mt-2">
                      {isStaffView
                        ? "This student's schedule will appear here once it is created."
                        : "Your schedule will appear here when it is available for you to view."}
                    </p>
                  ) : null}
                  {needsTermChoice ? (
                    <div className="mt-4 grid items-end gap-4 md:grid-cols-[minmax(0,24rem)_auto]">
                      <DropDown
                        label="Academic term"
                        value={activeSelectedTerm}
                        onChange={(event) => setSelectedTerm(event.target.value)}
                      >
                        {termChoices.map((term) => (
                          <option key={term.id} value={term.id}>{`${term.season} ${term.academicYear}`}</option>
                        ))}
                      </DropDown>
                      <SecondaryButton size="sm" onClick={openSelectedTerm} disabled={!activeSelectedTerm}>
                        View selected term
                      </SecondaryButton>
                    </div>
                  ) : null}
                </div>
                {canRetry ? (
                  <SecondaryButton size="sm" onClick={refresh} disabled={isRefreshing}>
                    {isRefreshing ? "Retrying…" : "Retry"}
                  </SecondaryButton>
                ) : null}
              </div>
            </Alert>
          </>
        ) : data ? (
          <>
            {/* Reopen Prompt Card */}
            {isReopenPromptOpen && (
              <div className="rounded-md border border-hairline bg-canvas p-6 space-y-4">
                <div className="space-y-1">
                  <h2 className="text-title-md font-normal text-ink">Reopen schedule</h2>
                  <p className="text-sm text-body">
                    Reopening returns the schedule to draft status and hides it from the student until it is completed, validated, and marked ready for review again. A reason is required.
                  </p>
                </div>
                  <TextField
                    id="reopen-reason-input"
                    label="Reason for reopening"
                    autoFocus
                    required
                    disabled={isReopening}
                    type="text"
                    value={reopenReason}
                    onChange={(e) => setReopenReason(e.target.value)}
                    placeholder="e.g. Course swap approved; student submitted late prerequisite waiver"
                  />
                {reopenError && <Alert tone="error">{reopenError}</Alert>}
                <div className="flex items-center gap-2 justify-end">
                  <SecondaryButton
                    size="sm"
                    onClick={() => {
                      setIsReopenPromptOpen(false);
                      setReopenError(null);
                    }}
                    disabled={isReopening}
                  >
                    Cancel
                  </SecondaryButton>
                  <SecondaryButton size="sm" tone="danger"
                    disabled={!reopenReason.trim() || isReopening}
                    onClick={handleReopenSchedule}
                  >
                    {isReopening ? "Reopening…" : "Confirm reopen"}
                  </SecondaryButton>
                </div>
              </div>
            )}

            {markReadyError && (
              <Alert tone="error">
                {markReadyError}
              </Alert>
            )}
            {markReadySuccess && (
              <Alert tone="success">
                {markReadySuccess}
              </Alert>
            )}
            {processError && (
              <Alert tone="error">
                {processError}
              </Alert>
            )}
            {processSuccess && (
              <Alert tone="success">
                {processSuccess}
              </Alert>
            )}
            {reopenSuccess && (
              <Alert tone="success">
                {reopenSuccess}
              </Alert>
            )}
            <StudentScheduleView schedule={data} title={title} headerAction={headerAction} />
          </>
        ) : null}
        {isLoading ? null : children}
      </div>
    </PageShell>
  );
}
