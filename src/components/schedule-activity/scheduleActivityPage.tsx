import PageHeader from "@/components/shared/pageHeader";
import PageShell from "@/components/shared/pageShell";
import ScheduleActivityHistory from "./scheduleActivityHistory";

/** Requirement 123 global history page, shared by Coordinators and Administrators. */
export default function ScheduleActivityPage() {
  return <PageShell>
    <div className="space-y-section">
      <PageHeader
        title="Schedule activity history"
        description="Every processing and reopening action on advising students' schedules, recorded automatically. Filter, search and export the list."
      />
      <ScheduleActivityHistory />
    </div>
  </PageShell>;
}
