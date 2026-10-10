"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import Alert from "@/components/ui/alert";
import DropDown from "@/components/ui/dropDown";
import EmptyState from "@/components/ui/emptyState";
import SecondaryButton, { secondaryButtonClasses } from "@/components/ui/secondaryButton";
import StatusBadge from "@/components/ui/statusBadge";
import { TextField } from "@/components/ui/textField";
import PageHeader from "@/components/shared/pageHeader";
import PageShell from "@/components/shared/pageShell";
import SectionHeading from "@/components/shared/sectionHeading";
import WorkflowStatusBadge, {
  workflowStatusLabel,
} from "@/components/shared/workflowStatusBadge";
import AssignScheduleModal, { StudentToAssign } from "@/components/coordinator/assignScheduleModal";
import { StudentAccountStatusDialog } from "@/components/students/studentAccountStatusDialog";
import { STUDENT_TYPE_LABELS } from "@/components/students/studentTypeLabels";
import {
  ACADEMIC_STANDINGS,
  ACCOUNT_STATUSES,
  MAJORS,
  type AccountStatus,
} from "@/constants";
import { formatCairoDateTime, humanizeLabel } from "@/utils/format.utils";
import { getAdvisingScheduleHref } from "@/utils/schedule.utils";

type WorkflowStatus =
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

type Student = {
  studentId: string;
  fullName: string;
  email: string;
  studentType: "normalStudent" | "advisingStudent";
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
  workflowStatus: WorkflowStatus;
  blockingStep: string | null;
  lastUpdatedAt: string | null;
  accountStatus: AccountStatus;
};

type StudentFilterState = {
  search: string;
  studentType: string;
  assignedAdvisorId: string;
  major: string;
  semester: string;
  academicStanding: string;
  workflowStatus: string;
  accountStatus: string;
  blockingStep: string;
};

const COLUMNS = [
  "Student",
  "Type / major",
  "Semester",
  "Study group",
  "Assigned advisor",
  "Academic term",
  "Schedule status",
  "Pending requests",
  "Workflow status",
  "Blocking step",
  "Last update",
  "Account status",
  "Actions",
];

const WORKFLOW_STATUSES = [
  "scheduleAssigned",
  "swapRequestOpen",
  "swapCompleted",
  "swapWithdrawn",
  "swapExpired",
  "notStarted",
  "draft",
  "readyForStudentReview",
  "changeRequestPending",
  "pendingApproval",
  "awaitingPaymentChoice",
  "deferredToNextInstallment",
  "readyToProcess",
  "processed",
  "reopened",
] as const;

const SEMESTERS = Array.from({ length: 10 }, (_, index) => index + 1);

const BLOCKING_STEPS = [
  "Create a schedule",
  "Complete and validate the draft schedule",
  "Student review",
  "Resolve the pending slot-change request",
  "Wait for the Coordinator's decision",
  "Choose how to settle the approved extra-hours request",
  "Process the reviewed schedule",
  "Complete and review the reopened schedule",
  "Complete or withdraw the open swap request",
] as const;

const defaultFilters: StudentFilterState = {
  search: "",
  studentType: "",
  assignedAdvisorId: "",
  major: "",
  semester: "",
  academicStanding: "",
  workflowStatus: "",
  accountStatus: "",
  blockingStep: "",
};

function formatQueryString(filters: StudentFilterState) {
  const params = new URLSearchParams();

  if (filters.search.trim()) params.set("search", filters.search.trim());
  if (filters.studentType) params.set("studentType", filters.studentType);
  if (filters.assignedAdvisorId) {
    params.set("assignedAdvisorId", filters.assignedAdvisorId);
  }
  if (filters.major) params.set("major", filters.major);
  if (filters.semester) params.set("semester", filters.semester);
  if (filters.academicStanding) {
    params.set("academicStanding", filters.academicStanding);
  }
  if (filters.workflowStatus) {
    params.set("workflowStatus", filters.workflowStatus);
  }
  if (filters.accountStatus) {
    params.set("accountStatus", filters.accountStatus);
  }
  if (filters.blockingStep.trim()) {
    params.set("blockingStep", filters.blockingStep.trim());
  }

  return params.toString();
}

const PAGE_SIZE = 20;

export default function CoordinatorStudentsPage({
  workspace = "coordinator",
}: {
  workspace?: "coordinator" | "administrator";
}) {
  const directoryBasePath = workspace === "administrator" ? "/admin/students" : "/coordinator/students";
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [canManageAccounts, setCanManageAccounts] = useState(false);
  const [accountStatusMessage, setAccountStatusMessage] = useState("");
  const [accountStatusError, setAccountStatusError] = useState("");
  const [studentToUpdate, setStudentToUpdate] = useState<Student | null>(null);
  const [updatingAccountStatus, setUpdatingAccountStatus] = useState(false);
  const [filters, setFilters] = useState<StudentFilterState>(defaultFilters);
  const [reloadKey, setReloadKey] = useState(0);
  const [assignModalStudent, setAssignModalStudent] = useState<StudentToAssign | null>(null);
  const [advisors, setAdvisors] = useState<
    Array<{ id: string; name: string }>
  >([]);

  const queryString = useMemo(() => formatQueryString(filters), [filters]);
  const [pageState, setPageState] = useState({ query: queryString, page: 1 });
  const totalPages = Math.max(1, Math.ceil(students.length / PAGE_SIZE));
  const currentPage = Math.min(
    pageState.query === queryString ? pageState.page : 1,
    totalPages
  );
  const visibleStudents = students.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  function goToPage(page: number) {
    setPageState({ query: queryString, page });
  }

  useEffect(() => {
    let active = true;

    async function loadStudents() {
      setLoading(true);
      setError(null);

      try {
        const requestUrl = `/api/students${
          queryString ? `?${queryString}` : ""
        }`;
        const response = await fetch(requestUrl, { cache: "no-store" });
        const result = await response.json();

        if (!response.ok) {
          const message =
            response.status === 401
              ? "Sign in to view the student directory."
              : response.status === 403
                ? "This directory is available to Coordinators and Administrators."
                : "The student list could not be loaded. Check the database connection and try again.";
          throw new Error(message);
        }

        if (
          !Array.isArray(result?.students) ||
          typeof result.canManageAccounts !== "boolean"
        ) {
          throw new Error(
            "The student directory returned an invalid response."
          );
        }

        if (active) {
          const nextStudents = result.students as Student[];
          setStudents(nextStudents);
          setCanManageAccounts(result.canManageAccounts);

          if (!queryString) {
            const assignedAdvisors = new Map<string, string>();

            for (const student of nextStudents) {
              if (
                student.assignedAdvisorId &&
                student.assignedAdvisorName
              ) {
                assignedAdvisors.set(
                  student.assignedAdvisorId,
                  student.assignedAdvisorName
                );
              }
            }

            setAdvisors(
              Array.from(assignedAdvisors, ([id, name]) => ({
                id,
                name,
              })).sort((a, b) => a.name.localeCompare(b.name))
            );
          }
        }
      } catch (loadError) {
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Unable to load students."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadStudents();

    return () => {
      active = false;
    };
  }, [queryString, reloadKey]);

  function clearFilters() {
    setFilters(defaultFilters);
  }

  async function updateAccountStatus() {
    if (!studentToUpdate) return;

    const nextStatus =
      studentToUpdate.accountStatus === "active"
        ? "inactive"
        : "active";

    setUpdatingAccountStatus(true);
    setAccountStatusError("");

    try {
      const response = await fetch(
        `/api/students/${encodeURIComponent(
          studentToUpdate.studentId
        )}/account-status`,
        {
          method: "PATCH",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ accountStatus: nextStatus }),
        }
      );

      const result = await response.json().catch(() => null);

      if (!response.ok || result?.data?.accountStatus !== nextStatus) {
        throw new Error(
          result?.error ?? "The account status could not be updated."
        );
      }

      setStudents((current) =>
        current.map((student) =>
          student.studentId === studentToUpdate.studentId
            ? { ...student, accountStatus: nextStatus }
            : student
        )
      );

      setAccountStatusMessage(
        `${studentToUpdate.fullName}'s account is now ${nextStatus}.`
      );
      setStudentToUpdate(null);
      setReloadKey((value) => value + 1);
    } catch (reason) {
      setAccountStatusError(
        reason instanceof Error
          ? reason.message
          : "The account status could not be updated."
      );
    } finally {
      setUpdatingAccountStatus(false);
    }
  }

  return (
    <PageShell className="lg:max-w-none">
      <PageHeader
        kicker={workspace === "administrator" ? "Administrator workspace" : "Coordinator workspace"}
        title="Students"
        description="Scheduling workflow progress and the next action for every GUC student."
      />

      <div className="space-y-section py-section">
      {accountStatusMessage ? (
        <Alert tone="success">{accountStatusMessage}</Alert>
      ) : null}

      <section
        aria-labelledby="students-heading"
        className="space-y-4"
      >
        <SectionHeading
          id="students-heading"
          title="All students"
          count={loading || error ? undefined : students.length}
          description="Workflow status is derived from schedule and request activity."
        />

        <form
          className="rounded-md border border-hairline bg-surface-soft p-4"
          onSubmit={(event) => event.preventDefault()}
        >
          <TextField
            label="Search students"
            placeholder="Student ID, full name or GUC email"
            value={filters.search}
            onChange={(event) =>
              setFilters((current) => ({
                ...current,
                search: event.target.value,
              }))
            }
          />

          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <DropDown searchable
              label="Student type"
              value={filters.studentType}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  studentType: event.target.value,
                }))
              }
            >
              <option value="">All student types</option>
              <option value="normalStudent">{STUDENT_TYPE_LABELS.normalStudent}</option>
              <option value="advisingStudent">{STUDENT_TYPE_LABELS.advisingStudent}</option>
            </DropDown>

            <DropDown searchable
              label="Advisor"
              value={filters.assignedAdvisorId}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  assignedAdvisorId: event.target.value,
                }))
              }
            >
              <option value="">All advisors</option>
              {advisors.map((advisor) => (
                <option key={advisor.id} value={advisor.id}>
                  {advisor.name}
                </option>
              ))}
            </DropDown>

            <DropDown searchable
              label="Major"
              value={filters.major}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  major: event.target.value,
                }))
              }
            >
              <option value="">All majors</option>
              {MAJORS.map((major) => (
                <option key={major} value={major}>
                  {major}
                </option>
              ))}
            </DropDown>

            <DropDown searchable
              label="Semester"
              value={filters.semester}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  semester: event.target.value,
                }))
              }
            >
              <option value="">All semesters</option>
              {SEMESTERS.map((semester) => (
                <option key={semester} value={String(semester)}>
                  {semester}
                </option>
              ))}
            </DropDown>

            <DropDown searchable
              label="Academic standing"
              value={filters.academicStanding}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  academicStanding: event.target.value,
                }))
              }
            >
              <option value="">All standings</option>
              {ACADEMIC_STANDINGS.map((standing) => (
                <option key={standing} value={standing}>
                  {humanizeLabel(standing)}
                </option>
              ))}
            </DropDown>

            <DropDown searchable
              label="Workflow status"
              value={filters.workflowStatus}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  workflowStatus: event.target.value,
                }))
              }
            >
              <option value="">All workflow statuses</option>
              {WORKFLOW_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {workflowStatusLabel(status)}
                </option>
              ))}
            </DropDown>

            <DropDown searchable
              label="Account status"
              value={filters.accountStatus}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  accountStatus: event.target.value,
                }))
              }
            >
              <option value="">All account statuses</option>
              {ACCOUNT_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {humanizeLabel(status)}
                </option>
              ))}
            </DropDown>

            <DropDown searchable
              label="Blocking step"
              value={filters.blockingStep}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  blockingStep: event.target.value,
                }))
              }
            >
              <option value="">All blocking steps</option>
              {BLOCKING_STEPS.map((step) => (
                <option key={step} value={step}>
                  {step}
                </option>
              ))}
            </DropDown>
          </div>

          <div className="mt-4 flex justify-end">
            <SecondaryButton
              type="button"
              onClick={clearFilters}
              disabled={Object.values(filters).every(
                (value) => value === ""
              )}
            >
              Clear filters
            </SecondaryButton>
          </div>
        </form>

        {error ? (
          <Alert tone="error">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <span>{error}</span>
              <SecondaryButton
                size="sm"
                onClick={() => setReloadKey((value) => value + 1)}
              >
                Retry
              </SecondaryButton>
            </div>
          </Alert>
        ) : loading ? (
          <Alert>Loading students…</Alert>
        ) : students.length === 0 ? (
          <EmptyState>
            No students match the current search and filters.
          </EmptyState>
        ) : (
          <div className="overflow-x-auto rounded-md border border-hairline">
            <table className="student-directory-table w-full border-collapse text-left text-sm">
              <caption className="sr-only">Student directory results</caption>
              <thead className="bg-surface-soft text-muted">
                <tr>
                  {COLUMNS.map((heading) => (
                    <th
                      key={heading}
                      scope="col"
                      className="whitespace-nowrap px-4 py-3 font-medium"
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody className="divide-y divide-hairline">
                {visibleStudents.map((student) => (
                  <tr key={student.studentId} className="align-top">
                    <td className="px-4 py-3">
                      <p className="whitespace-nowrap font-medium text-ink">
                        {student.fullName}
                      </p>
                      <p className="mt-1 whitespace-nowrap text-muted">
                        {student.studentId}
                      </p>
                      <p className="mt-1 whitespace-nowrap text-muted">{student.email}</p>
                    </td>

                    <td className="px-4 py-3">
                      <p className="whitespace-nowrap text-body">
                        {STUDENT_TYPE_LABELS[student.studentType]}
                      </p>
                      <p className="mt-1 text-muted">
                        {student.major ?? "Undeclared"}
                      </p>
                    </td>

                    <td className="px-4 py-3 text-body">
                      {student.currentSemester ?? "—"}
                    </td>

                    <td className="px-4 py-3">
                      {student.studentType === "normalStudent" ? (
                        student.studyGroup ? (
                          <span className="whitespace-nowrap font-medium text-ink">Group {student.studyGroup}</span>
                        ) : (
                          <span className="text-muted">Unassigned</span>
                        )
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>

                    <td className="px-4 py-3">
                      {student.assignedAdvisorName ? (
                        <>
                          <p
                            className={
                              student.assignedAdvisorRemoved
                                ? "whitespace-nowrap text-error"
                                : "whitespace-nowrap text-body"
                            }
                          >
                            {student.assignedAdvisorName}
                          </p>
                          <p
                            className={
                              student.assignedAdvisorRemoved
                                ? "mt-1 whitespace-nowrap text-error"
                                : "mt-1 whitespace-nowrap text-muted"
                            }
                          >
                            {student.assignedAdvisorEmail}
                          </p>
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
                          {student.studentType === "advisingStudent"
                            ? "Unassigned"
                            : "—"}
                        </span>
                      )}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3 text-body">
                      {student.academicTerm
                        ? `${student.academicTerm.season} ${student.academicTerm.academicYear}`
                        : "No current term"}
                    </td>

                    <td className="px-4 py-3">
                      {student.scheduleStatus ? (
                        <WorkflowStatusBadge
                          status={student.scheduleStatus}
                        />
                      ) : (
                        <span className="whitespace-nowrap text-muted">No schedule</span>
                      )}
                    </td>

                    <td className="min-w-48 px-4 py-3 text-body">
                      {student.pendingRequestTypes?.length
                        ? student.pendingRequestTypes
                            .map(humanizeLabel)
                            .join(", ")
                        : "None"}
                    </td>

                    <td className="px-4 py-3">
                      <WorkflowStatusBadge
                        status={student.workflowStatus}
                      />
                    </td>

                    <td className="min-w-48 px-4 py-3 text-body">
                      {student.blockingStep ?? "—"}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3 text-body">
                      {student.lastUpdatedAt
                        ? formatCairoDateTime(student.lastUpdatedAt)
                        : "—"}
                    </td>

                    <td className="px-4 py-3">
                      <div className="flex flex-col items-start gap-2">
                        <StatusBadge
                          tone={
                            student.accountStatus === "active"
                              ? "success"
                              : "neutral"
                          }
                          dot
                          className="whitespace-nowrap"
                        >
                          {student.accountStatus === "active"
                            ? "Active"
                            : "Inactive"}
                        </StatusBadge>

                        {canManageAccounts ? (
                          <SecondaryButton
                            size="sm"
                            className="whitespace-nowrap"
                            tone={
                              student.accountStatus === "active"
                                ? "danger"
                                : "default"
                            }
                            onClick={() => {
                              setAccountStatusError("");
                              setStudentToUpdate(student);
                            }}
                          >
                            {student.accountStatus === "active"
                              ? "Deactivate"
                              : "Activate"}
                          </SecondaryButton>
                        ) : null}
                      </div>
                    </td>

                    <td className="px-4 py-3">
                      <div className="flex flex-col items-start gap-2">
                        {student.studentType === "normalStudent" && (
                          <SecondaryButton
                            size="sm"
                            className="whitespace-nowrap"
                            onClick={() => setAssignModalStudent(student)}
                          >
                            {student.studyGroup ? "Reassign group" : "Assign group"}
                          </SecondaryButton>
                        )}

                        <Link
                          href={`${directoryBasePath}/${encodeURIComponent(
                            student.studentId
                          )}${
                            student.academicTerm
                              ? `?term=${encodeURIComponent(
                                  student.academicTerm.id
                                )}`
                              : ""
                          }`}
                          className="inline-flex min-h-11 items-center whitespace-nowrap rounded-sm text-sm font-medium text-link active:text-link-active focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info-border"
                        >
                          Open student
                          <span className="sr-only">
                            {" "}
                            {student.fullName}
                          </span>
                        </Link>
                        {workspace === "coordinator" && student.studentType === "advisingStudent" && student.scheduleStatus && student.academicTerm ? (
                          <Link
                            className={secondaryButtonClasses({ size: "sm" })}
                            href={getAdvisingScheduleHref(student.studentId, student.academicTerm.id)}
                          >
                            View schedule
                            <span className="sr-only"> for {student.fullName}</span>
                          </Link>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!loading && !error && totalPages > 1 ? (
          <nav
            aria-label="Student pages"
            className="flex items-center justify-between gap-4 border-t border-hairline pt-4"
          >
            <SecondaryButton
              disabled={currentPage <= 1}
              onClick={() => goToPage(currentPage - 1)}
            >
              Previous
            </SecondaryButton>
            <p className="text-sm text-muted">
              Page {currentPage} of {totalPages}
            </p>
            <SecondaryButton
              disabled={currentPage >= totalPages}
              onClick={() => goToPage(currentPage + 1)}
            >
              Next
            </SecondaryButton>
          </nav>
        ) : null}
      </section>
      </div>

      <AssignScheduleModal
        student={assignModalStudent}
        isOpen={assignModalStudent !== null}
        onClose={() => setAssignModalStudent(null)}
        onAssigned={(studentId, newGroup) => {
          setStudents((prev) =>
            prev.map((s) =>
              s.studentId === studentId
                ? {
                    ...s,
                    studyGroup: newGroup,
                    workflowStatus: "scheduleAssigned",
                    lastUpdatedAt: new Date().toISOString(),
                  }
                : s
            )
          );
        }}
      />

      {studentToUpdate ? (
        <StudentAccountStatusDialog
          key={studentToUpdate.studentId}
          student={studentToUpdate}
          busy={updatingAccountStatus}
          error={accountStatusError}
          onClose={() => {
            if (!updatingAccountStatus) setStudentToUpdate(null);
          }}
          onConfirm={() => void updateAccountStatus()}
        />
      ) : null}
    </PageShell>
  );
}
