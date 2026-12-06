"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import StatusBadge from "@/components/ui/statusBadge";
import WorkflowStatusBadge from "@/components/shared/workflowStatusBadge";
import type { StudentType } from "@/components/students/studentTypeLabels";
import type { AccountStatus } from "@/constants";
import { formatCairoDateTime } from "@/utils/format.utils";
import { getAdvisingScheduleHref } from "@/utils/schedule.utils";

export type StudentDirectoryWorkflowStatus =
  | "scheduleAssigned"
  | "swapRequestOpen"
  | "swapCompleted"
  | "swapWithdrawn"
  | "swapExpired"
  | "notStarted"
  | "draft"
  | "readyForStudentReview"
  | "changeRequestPending"
  | "pendingApproval"
  | "awaitingPaymentChoice"
  | "deferredToNextInstallment"
  | "readyToProcess"
  | "processed"
  | "reopened";

export type StudentDirectoryRow = {
  studentId: string;
  fullName: string;
  email: string;
  studentType: StudentType;
  major: string | null;
  currentSemester: number | null;
  studyGroup?: number | null;
  assignedAdvisorId: string | null;
  assignedAdvisorName: string | null;
  assignedAdvisorEmail: string | null;
  assignedAdvisorRemoved: boolean;
  academicTerm: {
    id: string;
    season: string;
    academicYear: string;
  } | null;
  scheduleStatus: string | null;
  pendingRequestTypes?: string[];
  workflowStatus: StudentDirectoryWorkflowStatus;
  blockingStep: string | null;
  lastUpdatedAt: string | null;
  accountStatus: AccountStatus;
};

const SHORT_STUDENT_TYPE_LABELS: Record<StudentType, string> = {
  advisingStudent: "Advising",
  normalStudent: "Normal",
};

const CELL = "px-4 py-3";

const ROW_ACTION_BASE =
  "inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-sm px-3.5 py-2 text-sm font-medium cursor-pointer select-none transition-[transform,background-color,border-color,color] duration-[var(--motion-fast)] ease-out active:scale-[0.985] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus-ring";

function formatShortCairoDate(value: string): string {
  return new Date(value).toLocaleDateString("en-GB", {
    timeZone: "Africa/Cairo",
    day: "numeric",
    month: "short",
  });
}

function getStudentHref(directoryBasePath: string, student: StudentDirectoryRow) {
  return `${directoryBasePath}/${encodeURIComponent(student.studentId)}${
    student.academicTerm
      ? `?term=${encodeURIComponent(student.academicTerm.id)}`
      : ""
  }`;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy copy fallback.
    }
  }
  if (typeof document === "undefined") return false;
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  const ok = document.execCommand("copy");
  document.body.removeChild(textarea);
  return ok;
}

function CopyEmailButton({
  label,
  email,
  copied,
  flipAbove,
  className,
  onCopy,
}: {
  label: string;
  email: string;
  copied: boolean;
  flipAbove: boolean;
  className: string;
  onCopy: () => void;
}) {
  return (
    <span className="group/copy relative inline-flex max-w-full">
      <button
        type="button"
        onClick={onCopy}
        aria-label={`Copy email for ${label}: ${email}`}
        className={`cursor-pointer rounded-xs text-left underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus-ring ${className}`}
      >
        {label}
      </button>
      <span
        role={copied ? "status" : "tooltip"}
        aria-live={copied ? "polite" : undefined}
        className={`pointer-events-none absolute left-0 z-20 inline-flex items-center gap-1.5 whitespace-nowrap rounded-sm px-2.5 py-1 text-caption font-medium shadow-[var(--shadow-popover)] transition-all duration-[var(--motion-fast)] ${
          flipAbove ? "bottom-full mb-1.5" : "top-full mt-1.5"
        } ${
          copied
            ? "visible bg-success text-on-primary opacity-100"
            : "invisible bg-surface-dark text-on-dark opacity-0 group-hover/copy:visible group-hover/copy:opacity-100 group-focus-within/copy:visible group-focus-within/copy:opacity-100"
        }`}
      >
        {copied ? (
          <>
            <svg
              aria-hidden="true"
              viewBox="0 0 20 20"
              className="h-3.5 w-3.5 shrink-0"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M4.5 10.5 8 14l7.5-8" />
            </svg>
            Copied
          </>
        ) : (
          <>
            <svg
              aria-hidden="true"
              viewBox="0 0 20 20"
              className="h-3.5 w-3.5 shrink-0 opacity-80"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="7" y="7" width="9" height="9" rx="1.5" />
              <path d="M13 7V5.5A1.5 1.5 0 0 0 11.5 4h-6A1.5 1.5 0 0 0 4 5.5v6A1.5 1.5 0 0 0 5.5 13H7" />
            </svg>
            {email}
          </>
        )}
      </span>
    </span>
  );
}

export default function StudentDirectoryTable({
  students,
  directoryBasePath,
  workspace,
  studentTypeFilter = "",
  sharedTermLabel = null,
  canManageAccounts,
  onAssignGroup,
  onToggleAccountStatus,
}: {
  students: StudentDirectoryRow[];
  directoryBasePath: string;
  workspace: "coordinator" | "administrator" | "advisor";
  studentTypeFilter?: "" | StudentType;
  sharedTermLabel?: string | null;
  canManageAccounts: boolean;
  onAssignGroup: (student: StudentDirectoryRow) => void;
  onToggleAccountStatus: (student: StudentDirectoryRow) => void;
}) {
  const router = useRouter();
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  function handleCopyEmail(key: string, email: string) {
    void copyTextToClipboard(email).then((ok) => {
      if (!ok) return;
      setCopiedKey(key);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => {
        setCopiedKey((current) => (current === key ? null : current));
      }, 1800);
    });
  }
  const showTypeTag = studentTypeFilter === "";
  const columns = [
    "Student",
    "Schedule & workflow",
    "Actions",
  ];

  function handleRowClick(event: MouseEvent<HTMLTableRowElement>, href: string) {
    const target = event.target as HTMLElement | null;
    if (target?.closest("a, button, input, select, textarea")) return;
    if (window.getSelection()?.toString()) return;
    if (event.metaKey || event.ctrlKey) {
      window.open(href, "_blank", "noopener,noreferrer");
      return;
    }
    router.push(href);
  }

  return (
    <div
      role="region"
      aria-label="Student directory results"
      tabIndex={0}
      className="overflow-x-auto rounded-lg border border-hairline bg-canvas shadow-[var(--shadow-card)] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus-ring"
    >
      <table className="w-full table-auto border-collapse text-left text-sm">
        <caption className="sr-only">Student directory results</caption>
        <thead className="border-b border-hairline bg-surface-hover text-caption font-semibold text-muted">
          <tr>
            {columns.map((heading) => (
              <th
                key={heading}
                scope="col"
                className={`whitespace-nowrap ${CELL}`}
              >
                {heading}
              </th>
            ))}
          </tr>
        </thead>

        <tbody className="divide-y divide-hairline">
          {students.map((student, index) => {
            const studentHref = getStudentHref(directoryBasePath, student);
            const hasAssignGroup =
              workspace === "coordinator" && student.studentType === "normalStudent";
            const hasScheduleAction =
              (workspace === "coordinator" || workspace === "advisor") &&
              student.studentType === "advisingStudent" &&
              Boolean(student.academicTerm);
            const hasAnyAction = hasAssignGroup || canManageAccounts || hasScheduleAction;
            const isLastRow = index === students.length - 1 && students.length > 1;
            const rowTermLabel = student.academicTerm
              ? `${student.academicTerm.season} ${student.academicTerm.academicYear}`
              : null;
            const showRowTerm = !sharedTermLabel || (rowTermLabel !== null && rowTermLabel !== sharedTermLabel);

            return (
              <tr
                key={student.studentId}
                onClick={(event) => handleRowClick(event, studentHref)}
                className="group cursor-pointer align-top transition-colors duration-[var(--motion-fast)] hover:bg-surface-hover"
              >
                <td className={CELL}>
                  <div className="flex flex-wrap items-center gap-2">
                    {student.email ? (
                      <CopyEmailButton
                        label={student.fullName}
                        email={student.email}
                        copied={copiedKey === `student:${student.studentId}`}
                        flipAbove={isLastRow}
                        className="font-semibold text-ink transition-colors duration-[var(--motion-fast)] hover:text-link"
                        onCopy={() => handleCopyEmail(`student:${student.studentId}`, student.email)}
                      />
                    ) : (
                      <span className="font-semibold text-ink">{student.fullName}</span>
                    )}
                    {student.accountStatus !== "active" ? (
                      <StatusBadge tone="neutral" dot className="whitespace-nowrap">
                        Inactive
                      </StatusBadge>
                    ) : null}
                  </div>
                  <Link
                    href={studentHref}
                    className="mt-0.5 inline-block whitespace-nowrap rounded-xs text-caption font-medium text-muted tabular-nums hover:text-link hover:underline focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus-ring"
                  >
                    {student.studentId}
                  </Link>
                  {/* Requirement 6 fields (type, major, semester, advisor or group) live in this cell instead of separate columns. */}
                  <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-caption text-muted">
                    {showTypeTag ? (
                      <StatusBadge tone={student.studentType === "advisingStudent" ? "info" : "neutral"} className="whitespace-nowrap">
                        {SHORT_STUDENT_TYPE_LABELS[student.studentType]}
                      </StatusBadge>
                    ) : null}
                    <span className="whitespace-nowrap">
                      <span className="font-medium text-body">{student.major ?? "Undeclared"}</span>
                      {" · "}Semester {student.currentSemester ?? "—"}
                    </span>
                  </div>
                  <p className="mt-1 text-caption text-muted">
                    {student.studentType === "normalStudent" ? (
                      student.studyGroup ? <>Study group <span className="font-medium text-body tabular-nums">{student.studyGroup}</span></> : "No study group"
                    ) : student.assignedAdvisorName ? (
                      <>
                        Advisor{" "}
                        <span className={student.assignedAdvisorRemoved ? "font-medium text-error" : "font-medium text-body"}>
                          {student.assignedAdvisorName}
                        </span>
                        {student.assignedAdvisorEmail ? <span className="sr-only"> ({student.assignedAdvisorEmail})</span> : null}
                        {student.assignedAdvisorRemoved ? <span className="text-error"> · removed</span> : null}
                      </>
                    ) : "No advisor assigned"}
                  </p>
                </td>

                <td className={CELL}>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <WorkflowStatusBadge status={student.workflowStatus} />
                    {student.lastUpdatedAt ? (
                      <time
                        dateTime={student.lastUpdatedAt}
                        title={`Updated ${formatCairoDateTime(student.lastUpdatedAt)}`}
                        className="whitespace-nowrap text-caption text-muted tabular-nums underline decoration-dotted decoration-hairline underline-offset-2"
                      >
                        {formatShortCairoDate(student.lastUpdatedAt)}
                      </time>
                    ) : null}
                  </div>
                  {student.blockingStep ? (
                    <p className="mt-1 max-w-[18rem] text-caption text-body">
                      {student.blockingStep}
                    </p>
                  ) : null}
                  {showRowTerm && rowTermLabel ? (
                    <p className="mt-0.5 text-caption text-muted tabular-nums">
                      {rowTermLabel}
                    </p>
                  ) : null}
                </td>

              <td className={CELL}>
                {hasAnyAction ? (
                  <div className="flex flex-wrap items-center gap-2">
                    {hasAssignGroup ? (
                      <button
                        type="button"
                        onClick={() => onAssignGroup(student)}
                        className={`${ROW_ACTION_BASE} ${
                          student.studyGroup
                            ? "bg-secondary-container text-on-secondary-container hover:bg-surface-strong"
                            : "bg-primary text-on-primary hover:bg-primary-active"
                        }`}
                      >
                        {student.studyGroup ? (
                          <svg
                            aria-hidden="true"
                            viewBox="0 0 20 20"
                            className="h-4 w-4 shrink-0"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.9"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M4 7h11l-2.5-2.5M16 13H5l2.5 2.5" />
                          </svg>
                        ) : (
                          <svg
                            aria-hidden="true"
                            viewBox="0 0 20 20"
                            className="h-4 w-4 shrink-0"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M10 4.5v11M4.5 10h11" />
                          </svg>
                        )}
                        {student.studyGroup ? "Reassign group" : "Assign group"}
                      </button>
                    ) : null}

                    {canManageAccounts ? (
                      <button
                        type="button"
                        onClick={() => onToggleAccountStatus(student)}
                        className={`${ROW_ACTION_BASE} border ${
                          student.accountStatus === "active"
                            ? "border-error-pill-border bg-error-surface text-error hover:bg-error-pill-border/50"
                            : "border-success-pill-border bg-success-surface text-success hover:bg-success-pill-border/50"
                        }`}
                      >
                        {student.accountStatus === "active" ? (
                          <svg
                            aria-hidden="true"
                            viewBox="0 0 20 20"
                            className="h-4 w-4 shrink-0"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.9"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <circle cx="10" cy="10" r="7" />
                            <path d="m5.2 5.2 9.6 9.6" />
                          </svg>
                        ) : (
                          <svg
                            aria-hidden="true"
                            viewBox="0 0 20 20"
                            className="h-4 w-4 shrink-0"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <circle cx="10" cy="10" r="7" />
                            <path d="M7 10.3 9 12.3l4-4.5" />
                          </svg>
                        )}
                        {student.accountStatus === "active" ? "Deactivate" : "Activate"}
                        <span className="sr-only"> {student.fullName}</span>
                      </button>
                    ) : null}

                    {hasScheduleAction && student.academicTerm ? (
                      <Link
                        className={`${ROW_ACTION_BASE} ${
                          student.scheduleStatus
                            ? "text-primary hover:bg-primary-container/60 active:bg-primary-container"
                            : "bg-primary text-on-primary hover:bg-primary-active"
                        }`}
                        href={getAdvisingScheduleHref(student.studentId, student.academicTerm.id)}
                      >
                        {student.scheduleStatus ? (
                          <svg
                            aria-hidden="true"
                            viewBox="0 0 20 20"
                            className="h-4 w-4 shrink-0"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <rect x="3" y="4.5" width="14" height="12.5" rx="2" />
                            <path d="M6.5 2.75v3M13.5 2.75v3M3 8.5h14" />
                          </svg>
                        ) : (
                          <svg
                            aria-hidden="true"
                            viewBox="0 0 20 20"
                            className="h-4 w-4 shrink-0"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M10 4.5v11M4.5 10h11" />
                          </svg>
                        )}
                        {student.scheduleStatus ? "View schedule" : "Create schedule"}
                        <span className="sr-only"> for {student.fullName}</span>
                      </Link>
                    ) : null}
                  </div>
                ) : (
                  <span className="text-muted">—</span>
                )}
              </td>
            </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const SKELETON_ROWS = [
  { name: "w-40", meta: "w-36", sub: "w-44", badge: "w-32", step: "w-48", action: "w-32" },
  { name: "w-48", meta: "w-32", sub: "w-36", badge: "w-28", step: "w-40", action: "w-28" },
  { name: "w-36", meta: "w-40", sub: "w-40", badge: "w-36", step: "w-44", action: "w-32" },
  { name: "w-44", meta: "w-32", sub: "w-32", badge: "w-24", step: "w-36", action: "w-28" },
  { name: "w-40", meta: "w-36", sub: "w-44", badge: "w-32", step: "w-48", action: "w-32" },
  { name: "w-36", meta: "w-28", sub: "w-36", badge: "w-28", step: "w-40", action: "w-28" },
] as const;

export function StudentDirectoryTableSkeleton({
  studentTypeFilter = "",
  canManageAccounts = false,
  rows = SKELETON_ROWS.length,
}: {
  studentTypeFilter?: "" | StudentType;
  canManageAccounts?: boolean;
  rows?: number;
}) {
  const showTypeTag = studentTypeFilter === "";
  const count = Math.max(1, Math.min(rows, SKELETON_ROWS.length));

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label="Loading students"
      className="overflow-x-auto rounded-lg border border-hairline bg-canvas shadow-[var(--shadow-card)]"
    >
      <span className="sr-only">Loading students…</span>
      <table className="w-full table-auto border-collapse text-left text-sm" aria-hidden="true">
        <thead className="border-b border-hairline bg-surface-hover text-caption font-semibold text-muted">
          <tr>
            <th scope="col" className={`whitespace-nowrap ${CELL}`}>Student</th>
            <th scope="col" className={`whitespace-nowrap ${CELL}`}>Schedule &amp; workflow</th>
            <th scope="col" className={`whitespace-nowrap ${CELL}`}>Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-hairline">
          {SKELETON_ROWS.slice(0, count).map((row, index) => (
            <tr key={index} className="align-top">
              <td className={CELL}>
                <div className={`skeleton-shimmer h-4 rounded-xs ${row.name}`} />
                <div className="skeleton-shimmer mt-2 h-3 w-20 rounded-xs" />
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  {showTypeTag ? (
                    <div className="skeleton-shimmer h-5 w-16 rounded-full" />
                  ) : null}
                  <div className={`skeleton-shimmer h-3.5 rounded-xs ${row.meta}`} />
                </div>
                <div className={`skeleton-shimmer mt-2 h-3 rounded-xs ${row.sub}`} />
              </td>
              <td className={CELL}>
                <div className="flex flex-wrap items-center gap-2">
                  <div className={`skeleton-shimmer h-6 rounded-full ${row.badge}`} />
                  <div className="skeleton-shimmer h-3.5 w-12 rounded-xs" />
                </div>
                <div className={`skeleton-shimmer mt-2 h-3.5 rounded-xs ${row.step}`} />
              </td>
              <td className={CELL}>
                <div className="flex flex-wrap items-center gap-2">
                  <div className={`skeleton-shimmer h-11 rounded-sm ${row.action}`} />
                  {canManageAccounts ? (
                    <div className="skeleton-shimmer h-11 w-28 rounded-sm" />
                  ) : null}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export { StudentDirectoryTable };
