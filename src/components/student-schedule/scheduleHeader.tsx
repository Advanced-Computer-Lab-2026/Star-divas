/**
 * File overview: Presents the student, term, schedule status, and other summary
 * information at the top of the Student Schedule screen.
 */
import type { ScheduleStatus } from "@/constants";
import type { WeeklySchedule } from "@/types/schedule.types";

const statusLabels: Record<ScheduleStatus, string> = {
  draft: "Draft", readyForStudentReview: "Ready for student review", processed: "Processed", reopened: "Reopened",
};

export default function ScheduleHeader({ schedule }: { schedule: WeeklySchedule }) {
  return (
    <header className="space-y-md border-b border-hairline pb-lg">
      <div className="flex flex-wrap items-start justify-between gap-md">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted">{schedule.term.season} · {schedule.term.academicYear}</p>
          <h1 className="mt-xs text-3xl font-normal tracking-tight text-ink">{schedule.isStaffView ? "Student schedule" : "My weekly schedule"}</h1>
          <p className="mt-xs text-sm text-body">{schedule.student.fullName} <span className="text-muted">· {schedule.student.studentId}</span></p>
        </div>
        <span className={`rounded-sm border px-sm py-xs text-xs font-medium ${schedule.status === "processed"
          ? "border-success-border/40 bg-success/10 text-success" : "border-info-border/40 bg-info/10 text-info"}`}>
          {statusLabels[schedule.status]}
        </span>
      </div>
      <div className="flex flex-wrap gap-x-lg gap-y-xs text-sm text-muted">
        {schedule.studyGroup !== null ? <p>Study group <span className="font-medium text-ink">{schedule.studyGroup}</span></p> : null}
        <p>Schedule version <span className="font-medium text-ink">{schedule.version}</span></p>
        <p>Days off <span className="font-medium text-ink">{schedule.daysOff.length ? schedule.daysOff.join(", ") : "None"}</span></p>
      </div>
      {schedule.status === "readyForStudentReview" ? (
        <p className="rounded-md border border-info-border/40 bg-info/5 p-md text-sm text-info">
          This completed schedule is ready for review. It is not final until it is processed.
        </p>
      ) : schedule.status === "draft" || schedule.status === "reopened" ? (
        <p className="rounded-md bg-signature-cream p-md text-sm text-body">
          Staff view only. This schedule is still being prepared and is hidden from the student.
        </p>
      ) : null}
    </header>
  );
}
