"use client";

/**
 * File overview: Requirement 116 on the student's own profile. Loads the
 * student's current schedule (term, status, version) and shows the Google
 * Calendar sync card; the OAuth callback returns here (`/profile`).
 */
import { Suspense } from "react";
import { useStudentSchedule } from "@/hooks/useStudentSchedule";
import Alert from "@/components/ui/alert";
import SectionHeading from "@/components/shared/sectionHeading";
import CalendarSyncCard from "@/components/student-schedule/calendarSyncCard";

function CalendarSyncForCurrentSchedule() {
  const { isLoading, data } = useStudentSchedule({});

  if (isLoading) return <Alert>Loading calendar sync…</Alert>;
  if (!data) {
    return (
      <section aria-labelledby="calendar-sync-title" className="space-y-4">
        <SectionHeading id="calendar-sync-title" title="Calendar sync" />
        <Alert>Calendar sync becomes available once your schedule is ready.</Alert>
      </section>
    );
  }
  return <CalendarSyncCard termId={data.term.id} scheduleStatus={data.status} scheduleVersion={data.version} />;
}

export default function ProfileCalendarSync() {
  return (
    <Suspense fallback={<Alert>Loading calendar sync…</Alert>}>
      <CalendarSyncForCurrentSchedule />
    </Suspense>
  );
}
