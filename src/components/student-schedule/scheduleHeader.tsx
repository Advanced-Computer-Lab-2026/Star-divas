/**
 * File overview: Top of the Student Schedule screen. Students see the term, their
 * name and ID; staff also see the schedule status and summary (students find the
 * summary on their profile).
 */
import type { ReactNode } from "react";
import type { ScheduleStatus } from "@/constants";
import { formatSeason } from "@/utils/format.utils";
import Alert from "@/components/ui/alert";
import StatusBadge from "@/components/ui/statusBadge";
import PageHeader from "@/components/shared/pageHeader";
import ScheduleDownloadAction from "./scheduleDownloadAction";
import type { WeeklySchedule } from "@/types/schedule.types";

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
        description={`${schedule.student.fullName} · ${schedule.student.studentId}`}
        actions={schedule.isStaffView ? (
          <>
            <StatusBadge
              tone={schedule.status === "processed" ? "success" : schedule.status === "readyForStudentReview" ? "info" : "neutral"}
              size="md"
              dot
            >
              {statusLabels[schedule.status]}
            </StatusBadge>
            {action}
          </>
        ) : schedule.status === "processed" ? (
          <ScheduleDownloadAction
            studentId={schedule.student.studentId}
            academicYear={schedule.term.academicYear}
            season={schedule.term.season}
            termId={schedule.term.id}
          />
        ) : action}
      />
      {schedule.isStaffView ? <dl className="grid overflow-hidden rounded-md border border-hairline bg-canvas sm:grid-cols-2 lg:grid-cols-3">
        <div className="border-b border-hairline p-4 sm:border-r lg:border-b-0">
          <dt className="text-caption text-muted">Study group</dt>
          <dd className="mt-1 text-base font-medium text-ink tabular-nums">
            {schedule.studyGroup ?? "Not assigned"}
          </dd>
        </div>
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
      </dl> : null}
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
