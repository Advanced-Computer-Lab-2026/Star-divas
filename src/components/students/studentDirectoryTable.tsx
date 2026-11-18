import Link from "next/link";
import SecondaryButton, { secondaryButtonClasses } from "@/components/ui/secondaryButton";
import StatusBadge from "@/components/ui/statusBadge";
import WorkflowStatusBadge from "@/components/shared/workflowStatusBadge";
import { STUDENT_TYPE_LABELS, type StudentType } from "@/components/students/studentTypeLabels";
import type { AccountStatus } from "@/constants";
import { formatCairoDateTime, humanizeLabel } from "@/utils/format.utils";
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

const COLUMNS = [
  "Student",
  "Program",
  "Advisor",
  "Term & schedule",
  "Workflow",
  "Requests",
  "Actions",
];

const CELL = "px-4 py-3.5";

export default function StudentDirectoryTable({
  students,
  directoryBasePath,
  workspace,
  canManageAccounts,
  onAssignGroup,
  onToggleAccountStatus,
}: {
  students: StudentDirectoryRow[];
  directoryBasePath: string;
  workspace: "coordinator" | "administrator";
  canManageAccounts: boolean;
  onAssignGroup: (student: StudentDirectoryRow) => void;
  onToggleAccountStatus: (student: StudentDirectoryRow) => void;
}) {
  return (
    <div
      role="region"
      aria-label="Student directory results"
      tabIndex={0}
      className="overflow-x-auto rounded-lg border border-hairline bg-canvas shadow-[var(--shadow-card)] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[rgba(0,122,255,0.35)]"
    >
      <table className="w-full table-auto border-collapse text-left text-sm">
        <caption className="sr-only">Student directory results</caption>
        <thead className="border-b border-hairline bg-surface-hover text-caption font-semibold text-muted">
          <tr>
            {COLUMNS.map((heading) => (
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
          {students.map((student) => (
            <tr
              key={student.studentId}
              className="align-top transition-colors duration-[var(--motion-fast)] hover:bg-[#F7F7FA]"
            >
              <td className={CELL}>
                <p className="font-semibold text-ink">{student.fullName}</p>
                <p className="mt-0.5 whitespace-nowrap text-caption font-medium text-muted tabular-nums">
                  {student.studentId}
                </p>
                <p
                  className="mt-1 block max-w-[12rem] truncate text-caption text-muted"
                  title={student.email}
                >
                  {student.email}
                </p>
                <div className="mt-2">
                  <StatusBadge
                    tone={student.accountStatus === "active" ? "success" : "neutral"}
                    dot
                    className="whitespace-nowrap"
                  >
                    {student.accountStatus === "active" ? "Active" : "Inactive"}
                  </StatusBadge>
                </div>
              </td>

              <td className={CELL}>
                <p className="whitespace-nowrap font-medium text-ink">
                  {STUDENT_TYPE_LABELS[student.studentType]}
                </p>
                <p className="mt-1 text-body">{student.major ?? "Undeclared"}</p>
                <p className="mt-1 whitespace-nowrap text-caption text-muted tabular-nums">
                  Semester {student.currentSemester ?? "—"}
                </p>
                {student.studentType === "normalStudent" ? (
                  student.studyGroup ? (
                    <p className="mt-1 whitespace-nowrap text-caption font-semibold text-ink tabular-nums">
                      Group {student.studyGroup}
                    </p>
                  ) : (
                    <p className="mt-1 whitespace-nowrap text-caption text-muted">No group</p>
                  )
                ) : null}
              </td>

              <td className={CELL}>
                {student.assignedAdvisorName ? (
                  <>
                    <p
                      className={
                        student.assignedAdvisorRemoved
                          ? "font-medium text-error"
                          : "font-medium text-ink"
                      }
                    >
                      {student.assignedAdvisorName}
                    </p>
                    {student.assignedAdvisorEmail ? (
                      <p
                        className={`mt-1 block max-w-[11rem] truncate text-caption ${
                          student.assignedAdvisorRemoved ? "text-error" : "text-muted"
                        }`}
                        title={student.assignedAdvisorEmail}
                      >
                        {student.assignedAdvisorEmail}
                      </p>
                    ) : null}
                    {student.assignedAdvisorRemoved && (
                      <div className="mt-2">
                        <StatusBadge tone="error" className="whitespace-nowrap">
                          Advisor removed
                        </StatusBadge>
                      </div>
                    )}
                  </>
                ) : (
                  <span className="text-muted">
                    {student.studentType === "advisingStudent" ? "Unassigned" : "—"}
                  </span>
                )}
              </td>

              <td className={CELL}>
                <p className="whitespace-nowrap font-medium text-ink tabular-nums">
                  {student.academicTerm
                    ? `${student.academicTerm.season} ${student.academicTerm.academicYear}`
                    : "No current term"}
                </p>
                <div className="mt-2">
                  {student.scheduleStatus ? (
                    <WorkflowStatusBadge status={student.scheduleStatus} />
                  ) : (
                    <span className="whitespace-nowrap text-caption text-muted">No schedule</span>
                  )}
                </div>
              </td>

              <td className={CELL}>
                <WorkflowStatusBadge status={student.workflowStatus} />
                {student.blockingStep ? (
                  <p className="mt-2 max-w-[16rem] text-sm text-body">{student.blockingStep}</p>
                ) : null}
                <p className="mt-1.5 text-caption text-muted tabular-nums">
                  Updated{" "}
                  {student.lastUpdatedAt
                    ? formatCairoDateTime(student.lastUpdatedAt)
                    : "—"}
                </p>
              </td>

              <td className={`${CELL} text-body`}>
                {student.pendingRequestTypes?.length
                  ? student.pendingRequestTypes.map(humanizeLabel).join(", ")
                  : <span className="text-muted">None</span>}
              </td>

              <td className={CELL}>
                <div className="flex flex-col items-start gap-2">
                  {workspace === "coordinator" && student.studentType === "normalStudent" && (
                    <SecondaryButton
                      size="sm"
                      className="whitespace-nowrap"
                      onClick={() => onAssignGroup(student)}
                    >
                      {student.studyGroup ? "Reassign group" : "Assign group"}
                    </SecondaryButton>
                  )}

                  {canManageAccounts ? (
                    <SecondaryButton
                      size="sm"
                      className="whitespace-nowrap"
                      tone={student.accountStatus === "active" ? "danger" : "default"}
                      onClick={() => onToggleAccountStatus(student)}
                    >
                      {student.accountStatus === "active" ? "Deactivate" : "Activate"}
                      <span className="sr-only"> {student.fullName}</span>
                    </SecondaryButton>
                  ) : null}

                  {workspace === "coordinator" &&
                  student.studentType === "advisingStudent" &&
                  student.scheduleStatus &&
                  student.academicTerm ? (
                    <Link
                      className={`${secondaryButtonClasses({ size: "sm" })} whitespace-nowrap`}
                      href={getAdvisingScheduleHref(student.studentId, student.academicTerm.id)}
                    >
                      View schedule
                      <span className="sr-only"> for {student.fullName}</span>
                    </Link>
                  ) : null}

                  <Link
                    href={`${directoryBasePath}/${encodeURIComponent(student.studentId)}${
                      student.academicTerm
                        ? `?term=${encodeURIComponent(student.academicTerm.id)}`
                        : ""
                    }`}
                    className="inline-flex min-h-11 items-center whitespace-nowrap rounded-sm px-1 text-sm font-semibold text-link hover:underline active:text-link-active focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[rgba(0,122,255,0.35)]"
                  >
                    Open student
                    <span className="sr-only"> {student.fullName}</span>
                  </Link>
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
