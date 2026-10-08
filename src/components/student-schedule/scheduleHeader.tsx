/**
 * File overview: Presents the student, term, schedule status, and other summary
 * information at the top of the Student Schedule screen.
 */
import type { ScheduleStatus } from "@/constants";
import Alert from "@/components/ui/alert";
import StatusBadge from "@/components/ui/statusBadge";
import PageHeader from "@/components/shared/pageHeader";
import type { WeeklySchedule } from "@/types/schedule.types";
import ScheduleDownloadAction from "./scheduleDownloadAction";

const statusLabels: Record<ScheduleStatus, string> = {
  draft: "Draft", readyForStudentReview: "Ready for student review", processed: "Processed", reopened: "Reopened",
};

export default function ScheduleHeader({ schedule }: { schedule: WeeklySchedule }) {
  return (
    <div className="space-y-4">
      <PageHeader
        kicker={`${schedule.term.season} · ${schedule.term.academicYear}`}
        title={schedule.isStaffView ? "Student schedule" : "My weekly schedule"}
        description={<>{schedule.student.fullName} <span className="text-muted">· {schedule.student.studentId}</span></>}
        meta={(
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            {schedule.studyGroup !== null ? <p>Study group <span className="font-medium text-ink">{schedule.studyGroup}</span></p> : null}
            <p>Schedule version <span className="font-medium text-ink">{schedule.version}</span></p>
            <p>Days off <span className="font-medium text-ink">{schedule.daysOff.length ? schedule.daysOff.join(", ") : "None"}</span></p>
          </div>
        )}
        actions={(
          <>
            <StatusBadge tone={schedule.status === "processed" ? "success" : "info"} dot>
              {statusLabels[schedule.status]}
            </StatusBadge>
            {!schedule.isStaffView && schedule.status === "processed" ? (
              <ScheduleDownloadAction
                studentId={schedule.student.studentId}
                academicYear={schedule.term.academicYear}
                season={schedule.term.season}
                termId={schedule.term.id}
              />
            ) : null}
          </>
        )}
      />
      {schedule.status === "readyForStudentReview" ? (
        <Alert tone="info">
          This completed schedule is ready for review. It is not final until it is processed.
        </Alert>
      ) : schedule.status === "draft" || schedule.status === "reopened" ? (
        <Alert>
          Staff view only. This schedule is still being prepared and is hidden from the student.
        </Alert>
      ) : null}
    </div>
  );
}
