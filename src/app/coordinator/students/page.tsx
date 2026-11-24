"use client";

import { useEffect, useMemo, useState } from "react";
import Alert from "@/components/ui/alert";
import DropDown from "@/components/ui/dropDown";
import EmptyState from "@/components/ui/emptyState";
import SecondaryButton from "@/components/ui/secondaryButton";
import StatusBadge from "@/components/ui/statusBadge";
import { TextField } from "@/components/ui/textField";
import PageHeader from "@/components/shared/pageHeader";
import PageShell from "@/components/shared/pageShell";
import SectionHeading from "@/components/shared/sectionHeading";
import { workflowStatusLabel } from "@/components/shared/workflowStatusBadge";
import AssignScheduleModal, { StudentToAssign } from "@/components/coordinator/assignScheduleModal";
import { StudentAccountStatusDialog } from "@/components/students/studentAccountStatusDialog";
import { STUDENT_TYPE_LABELS } from "@/components/students/studentTypeLabels";
import StudentDirectoryTable, {
  type StudentDirectoryRow,
} from "@/components/students/studentDirectoryTable";
import {
  ACADEMIC_STANDINGS,
  ACCOUNT_STATUSES,
  MAJORS,
} from "@/constants";
import { humanizeLabel } from "@/utils/format.utils";

type Student = StudentDirectoryRow;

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
  const advancedFilterCount = [
    filters.academicStanding,
    filters.workflowStatus,
    filters.accountStatus,
    filters.blockingStep,
  ].filter(Boolean).length;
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
          </div>

          <details className="mt-4 rounded-sm border border-hairline bg-canvas">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 rounded-sm px-4 py-2 text-sm font-medium text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info-border">
              <span className="min-w-0">
                More filters:
                {" "}
                <span className="font-normal text-muted">
                  Standing, workflow, account and blocking step
                </span>
              </span>
              {advancedFilterCount > 0 ? (
                <StatusBadge>{`${advancedFilterCount} active`}</StatusBadge>
              ) : null}
            </summary>
            <div className="grid gap-4 border-t border-hairline p-4 sm:grid-cols-2 lg:grid-cols-4">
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
          </details>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm text-muted" role="status" aria-live="polite">
              {loading ? "Updating results…" : error ? "Results unavailable" : `${students.length} ${students.length === 1 ? "student" : "students"} found`}
            </p>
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
          <StudentDirectoryTable
            students={visibleStudents}
            directoryBasePath={directoryBasePath}
            workspace={workspace}
            canManageAccounts={canManageAccounts}
            onAssignGroup={setAssignModalStudent}
            onToggleAccountStatus={(student) => {
              setAccountStatusError("");
              setStudentToUpdate(student);
            }}
          />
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
