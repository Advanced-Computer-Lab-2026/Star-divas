"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import StatusBadge from "@/components/ui/statusBadge";
import WorkflowStatusBadge, { workflowStatusLabel } from "@/components/shared/workflowStatusBadge";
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
  canManageAccounts,
  onAssignGroup,
  onToggleAccountStatus,
}: {
  students: StudentDirectoryRow[];
  directoryBasePath: string;
  workspace: "coordinator" | "administrator";
  studentTypeFilter?: "" | StudentType;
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
  const isNormalOnly = studentTypeFilter === "normalStudent";
  const showTypeTag = studentTypeFilter === "";
  const columns = [
    "Student",
    "Program",
    isNormalOnly ? "Study group" : "Advisor",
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
            const hasViewSchedule =
              workspace === "coordinator" &&
              student.studentType === "advisingStudent" &&
              Boolean(student.scheduleStatus && student.academicTerm);
            const hasAnyAction = hasAssignGroup || canManageAccounts || hasViewSchedule;
            const isLastRow = index === students.length - 1 && students.length > 1;

            const scheduleMeta: string[] = [
              student.academicTerm
                ? `${student.academicTerm.season} ${student.academicTerm.academicYear}`
                : "No current term",
            ];
            if (student.scheduleStatus && student.scheduleStatus !== student.workflowStatus) {
              scheduleMeta.push(`Schedule: ${workflowStatusLabel(student.scheduleStatus)}`);
            } else if (!student.scheduleStatus) {
              scheduleMeta.push("No schedule");
            }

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
                </td>

                <td className={CELL}>
                  <p className="text-sm font-medium text-ink">
                    {student.major ?? "Undeclared"}
                    <span className="font-normal text-muted tabular-nums">
                      {" "}· Sem {student.currentSemester ?? "—"}
                    </span>
                  </p>
                  {showTypeTag || (!isNormalOnly && student.studentType === "normalStudent") ? (
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-caption">
                      {showTypeTag ? (
                        <StatusBadge
                          tone={student.studentType === "advisingStudent" ? "info" : "neutral"}
                          className="whitespace-nowrap"
                        >
                          {SHORT_STUDENT_TYPE_LABELS[student.studentType]}
                        </StatusBadge>
                      ) : null}
                      {!isNormalOnly && student.studentType === "normalStudent" ? (
                        <span
                          className={
                            student.studyGroup
                              ? "whitespace-nowrap font-medium text-ink tabular-nums"
                              : "whitespace-nowrap text-muted"
                          }
                        >
                          {student.studyGroup ? `Group ${student.studyGroup}` : "No group"}
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                </td>

                {isNormalOnly ? (
                  <td className={CELL}>
                    {student.studyGroup ? (
                      <p className="whitespace-nowrap font-semibold text-ink tabular-nums">
                        Group {student.studyGroup}
                      </p>
                    ) : (
                      <span className="whitespace-nowrap text-muted">No group</span>
                    )}
                  </td>
                ) : (
                  <td className={CELL}>
                    {student.assignedAdvisorName ? (
                      <>
                        {student.assignedAdvisorEmail ? (
                          <CopyEmailButton
                            label={student.assignedAdvisorName}
                            email={student.assignedAdvisorEmail}
                            copied={copiedKey === `advisor:${student.studentId}`}
                            flipAbove={isLastRow}
                            className={
                              student.assignedAdvisorRemoved
                                ? "font-medium text-error"
                                : "font-medium text-ink transition-colors duration-[var(--motion-fast)] hover:text-link"
                            }
                            onCopy={() =>
                              handleCopyEmail(
                                `advisor:${student.studentId}`,
                                student.assignedAdvisorEmail!
                              )
                            }
                          />
                        ) : (
                          <p
                            className={
                              student.assignedAdvisorRemoved
                                ? "font-medium text-error"
                                : "font-medium text-ink"
                            }
                          >
                            {student.assignedAdvisorName}
                          </p>
                        )}
                        {student.assignedAdvisorRemoved ? (
                          <div className="mt-1.5">
                            <StatusBadge tone="error" className="whitespace-nowrap">
                              Advisor removed
                            </StatusBadge>
                          </div>
                        ) : null}
                      </>
                    ) : (
                      <span className="text-muted">
                        {student.studentType === "advisingStudent" ? "Unassigned" : "—"}
                      </span>
                    )}
                  </td>
                )}

                <td className={CELL}>
                  <WorkflowStatusBadge status={student.workflowStatus} />
                  {student.blockingStep ? (
                    <p className="mt-1.5 max-w-[18rem] text-sm text-body">
                      {student.blockingStep}
                    </p>
                  ) : null}
                  <p className="mt-1 text-caption text-muted tabular-nums">
                    {scheduleMeta.join(" · ")}
                    {student.lastUpdatedAt ? (
                      <>
                        {" · "}
                        <time
                          dateTime={student.lastUpdatedAt}
                          title={`Updated ${formatCairoDateTime(student.lastUpdatedAt)}`}
                          className="cursor-help underline decoration-dotted decoration-hairline underline-offset-2"
                        >
                          {formatShortCairoDate(student.lastUpdatedAt)}
                        </time>
                      </>
                    ) : null}
                  </p>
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

                    {hasViewSchedule && student.academicTerm ? (
                      <Link
                        className={`${ROW_ACTION_BASE} text-primary hover:bg-primary-container/60 active:bg-primary-container`}
                        href={getAdvisingScheduleHref(student.studentId, student.academicTerm.id)}
                      >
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
                        View schedule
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

export { StudentDirectoryTable };
