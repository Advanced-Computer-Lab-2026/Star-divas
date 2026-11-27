import PageHeader from "@/components/shared/pageHeader";
import PageShell from "@/components/shared/pageShell";
import StudentScheduleSkeleton from "@/components/student-schedule/studentScheduleSkeleton";

export default function AdvisingScheduleLoading() {
  return (
    <PageShell>
      <div className="space-y-section">
        <PageHeader
          title="Student schedule"
          description="View the latest timetable for the selected academic term."
          actions={(
            <div aria-hidden="true" className="flex items-center gap-2">
              <span className="skeleton-shimmer inline-block h-7 w-28 rounded-full" />
              <span className="skeleton-shimmer inline-block h-9 w-32 rounded-full" />
            </div>
          )}
        />
        <StudentScheduleSkeleton isStaffView />
      </div>
    </PageShell>
  );
}
