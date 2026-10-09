"use client";

/**
 * File overview: Controls the Student Schedule page states, including fetching,
 * loading, failures, refresh, and navigation back to the dashboard.
 */
import type { ReactNode } from "react";
import { useStudentSchedule } from "@/hooks/useStudentSchedule";
import type { ScheduleQuery } from "@/types/schedule.types";
import Alert from "@/components/ui/alert";
import SecondaryButton from "@/components/ui/secondaryButton";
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

export default function StudentScheduleScreen({ children, ...query }: ScheduleQuery & { children?: ReactNode }) {
  const { isLoading, data, error, refresh } = useStudentSchedule(query);
  const title = query.studentId ? "Student schedule" : "Weekly schedule";
  const refreshAction = (
    <SecondaryButton size="sm" onClick={refresh} disabled={isLoading}>
      {isLoading ? "Refreshing…" : "Refresh schedule"}
    </SecondaryButton>
  );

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
              tone={error.status === 0 || error.status >= 500 ? "error" : "neutral"}
              title={errorTitle(error.status)}
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p>{error.message}</p>
                  {error.status === 404 ? (
                    <p className="mt-2">Your schedule will appear here when it is available for you to view.</p>
                  ) : null}
                </div>
                {error.status === 0 || error.status >= 500 ? (
                  <SecondaryButton size="sm" onClick={refresh}>Retry</SecondaryButton>
                ) : null}
              </div>
            </Alert>
          </>
        ) : data ? (
          <>
            <StudentScheduleView schedule={data} title={title} headerAction={refreshAction} />
            {children}
          </>
        ) : null}
      </div>
    </PageShell>
  );
}
