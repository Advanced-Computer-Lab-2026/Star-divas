"use client";

/**
 * File overview: Controls the Student Schedule page states, including fetching,
 * loading, failures, refresh, and navigation back to the dashboard.
 */
import Link from "next/link";
import { SPACING } from "@/constants";
import { useStudentSchedule } from "@/hooks/useStudentSchedule";
import type { ScheduleQuery } from "@/types/schedule.types";
import CreateSomethingButton from "@/components/ui/createSomethingButton";
import StudentScheduleView from "./studentScheduleView";

export default function StudentScheduleScreen(query: ScheduleQuery) {
  const { isLoading, data, error, refresh } = useStudentSchedule(query);
  return (
    <main className="min-h-screen w-full min-w-0 bg-canvas px-md py-lg font-sans text-body md:px-lg">
      <div className="mx-auto w-full min-w-0 space-y-lg" style={{ maxWidth: `calc(${SPACING.xl} * 40)` }}>
        <nav aria-label="Schedule navigation" className="flex items-center justify-between gap-md">
          <Link href="/" className="text-sm text-link underline underline-offset-4">Back to home</Link>
          <CreateSomethingButton label="Refresh schedule" showIcon={false} onClick={refresh} isLoading={isLoading} size="sm" />
        </nav>
        {isLoading ? (
          <section role="status" aria-live="polite" className="rounded-lg border border-hairline bg-surface-soft p-lg">
            <h1 className="text-2xl font-normal text-ink">Weekly schedule</h1>
            <p className="mt-xs text-sm text-muted">Loading the latest schedule…</p>
          </section>
        ) : error ? (
          <section role="status" className="rounded-lg border border-hairline bg-surface-soft p-lg">
            <h1 className="text-2xl font-normal text-ink">{error.status === 401 ? "Sign in to view your schedule" : error.status === 403 ? "Schedule access restricted" : error.status === 404 ? "Schedule not available yet" : error.status === 409 ? "Schedule data needs attention" : "Unable to load schedule"}</h1>
            <p className="mt-xs text-sm text-muted">{error.message}</p>
            {error.status === 404 ? <p className="mt-xs text-sm text-muted">Your schedule will appear here when it is available for you to view.</p> : null}
            {error.status === 0 || error.status >= 500 ? <div className="mt-md"><CreateSomethingButton label="Try again" showIcon={false} onClick={refresh} size="sm" /></div> : null}
          </section>
        ) : data ? <StudentScheduleView schedule={data} /> : null}
      </div>
    </main>
  );
}
