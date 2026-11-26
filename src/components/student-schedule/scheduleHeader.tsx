/**
 * File overview: Presents the student, term, schedule status, and other summary
 * information at the top of the Student Schedule screen.
 */
import type { ReactNode } from "react";
import type { ScheduleStatus } from "@/constants";
import { formatSeason } from "@/utils/format.utils";
import Alert from "@/components/ui/alert";
import StatusBadge from "@/components/ui/statusBadge";
import PageHeader from "@/components/shared/pageHeader";
import type { WeeklySchedule } from "@/types/schedule.types";
import ScheduleDownloadAction from "./scheduleDownloadAction";

const statusLabels: Record<ScheduleStatus, string> = {
  draft: "Draft", readyForStudentReview: "Ready for student review", processed: "Processed", reopened: "Reopened",
};

interface ScheduleHeaderProps {
  schedule: WeeklySchedule;
  title?: string;
  action?: ReactNode;
}

export default function ScheduleHeader({ schedule, title, action }: ScheduleHeaderProps) {
  return (
    <div className="space-y-4">
      <PageHeader
        kicker={`${formatSeason(schedule.term.season)} · ${schedule.term.academicYear}`}
        title={title ?? (schedule.isStaffView ? "Student schedule" : "Weekly schedule")}
        description={
          <>
            {schedule.student.fullName}{" "}
            <span className="text-muted tabular-nums">· {schedule.student.studentId}</span>
          </>
        }
        meta={(
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
            {schedule.studyGroup !== null ? (
              <p>
                Study group{" "}
                <span className="font-semibold text-ink tabular-nums">{schedule.studyGroup}</span>
              </p>
            ) : null}
            <p>
              Schedule version{" "}
              <span className="font-semibold text-ink tabular-nums">{schedule.version}</span>
            </p>
            <p>
              Days off{" "}
              <span className="font-semibold text-ink">
                {schedule.daysOff.length ? schedule.daysOff.join(", ") : "None"}
              </span>
            </p>
          </div>
        )}
        actions={(
          <>
            {schedule.isStaffView || schedule.status === "processed" ? (
              <StatusBadge tone={schedule.status === "processed" ? "success" : "info"} size="md" dot>
                {statusLabels[schedule.status]}
              </StatusBadge>
            ) : null}
            {action}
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
