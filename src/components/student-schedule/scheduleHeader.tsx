/**
 * File overview: Top of the Student Schedule screen. Students see the term, their
 * name and ID; staff also see the schedule status and a small link to the student's
 * details page (students find their schedule summary on their profile).
 */
import Link from "next/link";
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
  backHref?: string;
}

export default function ScheduleHeader({ schedule, title, action, backHref }: ScheduleHeaderProps) {
  return (
    <div className="mb-6 space-y-6">
      <PageHeader
        back={backHref ? { href: backHref } : undefined}
        kicker={schedule.isStaffView
          ? `${schedule.student.fullName} · ${schedule.student.studentId}`
          : `${formatSeason(schedule.term.season)} · ${schedule.term.academicYear}`}
        title={title ?? (schedule.isStaffView ? "Student schedule" : "Weekly schedule")}
        description={schedule.isStaffView
          ? `${formatSeason(schedule.term.season)} ${schedule.term.academicYear}`
          : `${schedule.student.fullName} · ${schedule.student.studentId}`}
        actions={schedule.isStaffView ? (
          <>
            <StatusBadge
              tone={schedule.status === "processed" ? "success" : schedule.status === "readyForStudentReview" ? "info" : "neutral"}
              size="md"
              dot
            >
              {statusLabels[schedule.status]}
            </StatusBadge>
            {backHref ? (
              <Link
                href={backHref}
                className="inline-flex min-h-9 items-center gap-1 rounded-full px-3 text-sm font-medium text-muted transition-colors duration-[var(--motion-fast)] hover:bg-surface-hover hover:text-ink focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus-ring"
              >
                Student details
                <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l6 6-6 6" /></svg>
              </Link>
            ) : null}
            {action}
          </>
        ) : schedule.status === "processed" ? (
          <>
          {action}
          <ScheduleDownloadAction
            studentId={schedule.student.studentId}
            academicYear={schedule.term.academicYear}
            season={schedule.term.season}
            termId={schedule.term.id}
          />
          </>
        ) : action}
      />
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
