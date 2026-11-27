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
  const registeredCourseCount = schedule.registeredCourses?.length;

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
        actions={(
          <>
            <StatusBadge
              tone={schedule.status === "processed" ? "success" : schedule.status === "readyForStudentReview" ? "info" : "neutral"}
              size="md"
              dot
            >
              {statusLabels[schedule.status]}
            </StatusBadge>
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
      <dl className={`grid overflow-hidden rounded-md border border-hairline bg-canvas sm:grid-cols-2 ${schedule.isStaffView ? "lg:grid-cols-3" : "lg:grid-cols-4"}`}>
        <div className="border-b border-hairline p-4 sm:border-r lg:border-b-0">
          <dt className="text-caption text-muted">Study group</dt>
          <dd className="mt-1 text-base font-medium text-ink tabular-nums">
            {schedule.studyGroup ?? "Not assigned"}
          </dd>
        </div>
        {!schedule.isStaffView ? <div className="border-b border-hairline p-4 lg:border-b-0 lg:border-r">
          <dt className="text-caption text-muted">Registered load</dt>
          <dd className="mt-1 text-base font-medium text-ink">
            {registeredCourseCount !== undefined && schedule.totalRegisteredCreditHours !== undefined
              ? `${registeredCourseCount} ${registeredCourseCount === 1 ? "course" : "courses"} · ${schedule.totalRegisteredCreditHours} hours`
              : "Not available"}
          </dd>
        </div> : null}
        <div className="border-b border-hairline p-4 sm:border-b-0 sm:border-r">
          <dt className="text-caption text-muted">Days off</dt>
          <dd className="mt-1 text-base font-medium text-ink">
            {schedule.daysOff.length ? schedule.daysOff.join(", ") : "None"}
          </dd>
        </div>
        <div className="p-4">
          <dt className="text-caption text-muted">Schedule version</dt>
          <dd className="mt-1 text-base font-medium text-ink tabular-nums">{schedule.version}</dd>
        </div>
      </dl>
      {schedule.status === "readyForStudentReview" ? (
        <Alert tone="info">
          Review this schedule now. It is complete, but it will not become final until staff process it. The PDF download becomes available after processing.
        </Alert>
      ) : schedule.status === "draft" || schedule.status === "reopened" ? (
        <Alert>
          Staff view only. This schedule is still being prepared and is hidden from the student.
        </Alert>
      ) : null}
    </div>
  );
}
