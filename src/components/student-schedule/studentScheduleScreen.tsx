"use client";

/**
 * File overview: Controls the Student Schedule page states, including fetching,
 * loading, failures, refresh, and navigation back to the dashboard.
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
  const termChoices = error?.terms ?? [];
  const activeSelectedTerm = termChoices.some((term) => term.id === selectedTerm)
    ? selectedTerm
    : termChoices[0]?.id ?? "";
  const isStaffView = Boolean(query.studentId);
  const title = isStaffView ? "Student schedule" : "Weekly schedule";
  const errorMessage = error?.status === 400 ? "This schedule link is not valid." : error?.message;
  const isBusy = isLoading || isRefreshing;
  const refreshAction = (
    <>
    <SecondaryButton size="sm" onClick={refresh} disabled={isBusy}>
      {isBusy ? "Refreshing…" : "Refresh schedule"}
    </SecondaryButton>
    {backHref && <Link href={backHref} className={secondaryButtonClasses({ size: "sm" })}>Back to student</Link>}
    </>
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
              actions={refreshAction}
            />
            <Alert>Loading the latest schedule…</Alert>
          </>
        ) : error ? (
          <>
            <PageHeader title={title} actions={refreshAction} />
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
          <StudentScheduleView schedule={data} title={title} headerAction={refreshAction} />
        ) : null}
        {isLoading ? null : children}
      </div>
    </PageShell>
  );
}
