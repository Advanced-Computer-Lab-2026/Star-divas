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

export default function StudentScheduleScreen({ children, ...query }: ScheduleQuery & { children?: ReactNode }) {
  const { isLoading, data, error, refresh } = useStudentSchedule(query);
  return (
    <PageShell className="space-y-6">
      <div className="flex justify-end">
        <SecondaryButton size="sm" onClick={refresh} disabled={isLoading}>
          {isLoading ? "Refreshing…" : "Refresh schedule"}
        </SecondaryButton>
      </div>
        {isLoading ? (
          <div className="space-y-4">
            <PageHeader title="Weekly schedule" description="View the latest timetable for the selected academic term." />
            <Alert>Loading the latest schedule…</Alert>
          </div>
        ) : error ? (
          <div className="space-y-4">
            <PageHeader title={error.status === 401 ? "Sign in to view your schedule" : error.status === 403 ? "Schedule access restricted" : error.status === 404 ? "Schedule not available yet" : error.status === 409 ? "Schedule data needs attention" : "Unable to load schedule"} />
            <Alert tone={error.status === 0 || error.status >= 500 ? "error" : "neutral"}>
              <p>{error.message}</p>
              {error.status === 404 ? <p className="mt-2">Your schedule will appear here when it is available for you to view.</p> : null}
              {error.status === 0 || error.status >= 500 ? (
                <div className="mt-4"><SecondaryButton size="sm" onClick={refresh}>Try again</SecondaryButton></div>
              ) : null}
            </Alert>
          </div>
        ) : data ? (
          <>
            <StudentScheduleView schedule={data} />
            {children}
          </>
        ) : null}
    </PageShell>
  );
}
