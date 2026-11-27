import PageHeader from "@/components/shared/pageHeader";
import PageShell from "@/components/shared/pageShell";
import ScheduleActivityHistory from "./scheduleActivityHistory";

/** Requirement 123 global history page, shared by Coordinators and Administrators. */
export default function ScheduleActivityPage() {
  return <PageShell>
    <div className="space-y-section">
      <PageHeader
        className="-mb-4"
        title="Schedule activity history"
      />
      <ScheduleActivityHistory />
    </div>
  </PageShell>;
}
