"use client";

import { useEffect, useMemo, useState } from "react";
import SearchField from "@/components/ui/searchField";
import FilterMenu from "@/components/ui/filterMenu";
import Alert from "@/components/ui/alert";
import DropDown from "@/components/ui/dropDown";
import EmptyState from "@/components/ui/emptyState";
import SecondaryButton from "@/components/ui/secondaryButton";
import PageHeader from "@/components/shared/pageHeader";
import PageShell from "@/components/shared/pageShell";
import SectionHeading from "@/components/shared/sectionHeading";
import { workflowStatusLabel } from "@/components/shared/workflowStatusBadge";
import AssignScheduleModal, { StudentToAssign } from "@/components/coordinator/assignScheduleModal";
import { StudentAccountStatusDialog } from "@/components/students/studentAccountStatusDialog";
import StudentDirectoryTable, {
  type StudentDirectoryRow,
} from "@/components/students/studentDirectoryTable";
import {
  ACADEMIC_STANDINGS,
  ACCOUNT_STATUSES,
  MAJORS,
} from "@/constants";
import { cx } from "@/utils/classNames";
import { humanizeLabel } from "@/utils/format.utils";

type Student = StudentDirectoryRow;

type StudentFilterState = {
  search: string;
  studentType: "" | "advisingStudent" | "normalStudent";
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

const STUDENT_TYPE_FILTER_OPTIONS = [
  { value: "advisingStudent", label: "Advising" },
  { value: "normalStudent", label: "Normal" },
] as const;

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

  const sharedTermLabel = useMemo(() => {
    const terms = new Set<string>();
    for (const student of students) {
      if (student.academicTerm) {
        terms.add(`${student.academicTerm.season} ${student.academicTerm.academicYear}`);
      }
    }
    return terms.size === 1 ? Array.from(terms)[0] : null;
  }, [students]);

  const summaryMetrics = useMemo(() => {
    const ready = !loading && !error;
    const advisingCount = students.filter(
      (student) => student.studentType === "advisingStudent"
    ).length;
    const normalCount = students.filter(
      (student) => student.studentType === "normalStudent"
    ).length;
    const pendingCount = students.filter(
      (student) =>
        Boolean(student.blockingStep) ||
        (student.pendingRequestTypes?.length ?? 0) > 0
    ).length;

    return [
      {
        label: "Total matching",
        value: ready ? String(students.length) : "—",
        dotColor: "bg-primary",
        note: ready ? "Current filter scope" : "Loading directory",
      },
      {
        label: "Advising students",
        value: ready ? String(advisingCount) : "—",
        dotColor: "bg-secondary",
        note: "Advisor-guided plans",
      },
      {
        label: "Normal students",
        value: ready ? String(normalCount) : "—",
        dotColor: "bg-success-border",
        note: "Group-assigned schedules",
      },
      {
        label: "Action / requests pending",
        value: ready ? String(pendingCount) : "—",
        dotColor: "bg-tertiary",
        note: "Blocking step or open request",
      },
    ];
  }, [error, loading, students]);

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

  // Filters inside the Filters menu; clearing them keeps search text and the student-type toggle.
  function clearFilters() {
    setFilters((current) => ({
      ...defaultFilters,
      search: current.search,
      studentType: current.studentType,
    }));
  }
  const activeFilterCount = Object.entries(filters).filter(
    ([key, value]) => key !== "search" && key !== "studentType" && value !== ""
  ).length;

  function toggleStudentType(type: "advisingStudent" | "normalStudent") {
    setFilters((current) => ({
      ...current,
      studentType: current.studentType === type ? "" : type,
    }));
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
    <PageShell>
      <PageHeader
        kicker={workspace === "administrator" ? "Administrator workspace" : "Coordinator workspace"}
        title="Students"
        description="Scheduling workflow progress and the next action for every GUC student."
      />

      <div className="space-y-section py-section">
        {accountStatusMessage ? (
          <Alert tone="success">{accountStatusMessage}</Alert>
        ) : null}

        <section aria-label="Directory summary">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {summaryMetrics.map((metric) => (
              <div
                key={metric.label}
                className="rounded-lg border border-hairline bg-canvas p-4 shadow-[var(--shadow-card)]"
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${metric.dotColor}`}
                    aria-hidden="true"
                  />
                  <p className="text-caption font-medium text-muted">
                    {metric.label}
                  </p>
                </div>
                <p className="mt-2 text-[28px] font-semibold leading-tight text-ink tabular-nums">
                  {metric.value}
                </p>
                <p className="mt-1 text-caption text-muted">{metric.note}</p>
              </div>
            ))}
          </div>
        </section>

        <section
          aria-labelledby="students-heading"
          className="space-y-4"
        >
          <SectionHeading
            id="students-heading"
            title="All students"
            count={loading || error ? undefined : students.length}
            description={
              sharedTermLabel
                ? `${sharedTermLabel} · Workflow status is derived from schedule and request activity.`
                : "Workflow status is derived from schedule and request activity."
            }
          />

          <form
            className="rounded-lg border border-hairline bg-canvas p-5 shadow-[var(--shadow-card)]"
            onSubmit={(event) => event.preventDefault()}
          >
            <SearchField
              label="Search students"
              placeholder="Student ID, full name or GUC email"
              value={filters.search}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  search: event.target.value,
                }))
              }
              action={
                <FilterMenu activeCount={activeFilterCount} onClear={clearFilters}>
                  <DropDown
                    searchable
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

                  <DropDown
                    searchable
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

                  <DropDown
                    searchable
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

                  <DropDown
                    searchable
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

                  <DropDown
                    searchable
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

                  <DropDown
                    searchable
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

                  <DropDown
                    searchable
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
                </FilterMenu>
              }
            />


          </form>

          <div
            role="group"
            aria-label="Filter by student type"
            className="flex flex-wrap items-center gap-2"
          >
            {STUDENT_TYPE_FILTER_OPTIONS.map((option) => {
              const selected = filters.studentType === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggleStudentType(option.value)}
                  className={cx(
                    "inline-flex min-h-11 cursor-pointer select-none items-center gap-1.5 rounded-sm border px-4 py-2 text-sm font-medium transition-colors duration-[var(--motion-fast)]",
                    "focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus-ring",
                    selected
                      ? "border-transparent bg-secondary-container text-on-secondary-container"
                      : "border-hairline bg-canvas text-body hover:bg-surface-hover hover:text-ink active:bg-surface-strong"
                  )}
                >
                  {selected ? (
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 20 20"
                      className="h-4 w-4 shrink-0"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M4.5 10.5 8 14l7.5-8" />
                    </svg>
                  ) : null}
                  {option.label}
                </button>
              );
            })}
          </div>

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
            <EmptyState title="No matching students">
              No students match the current search and filters.
            </EmptyState>
          ) : (
            <StudentDirectoryTable
              students={visibleStudents}
              directoryBasePath={directoryBasePath}
              workspace={workspace}
              studentTypeFilter={filters.studentType}
              sharedTermLabel={sharedTermLabel}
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
              className="flex items-center justify-between gap-4 rounded-lg border border-hairline bg-canvas px-4 py-3 shadow-[var(--shadow-card)]"
            >
              <SecondaryButton
                size="sm"
                disabled={currentPage <= 1}
                onClick={() => goToPage(currentPage - 1)}
              >
                Previous
              </SecondaryButton>
              <p className="text-sm font-medium text-muted tabular-nums">
                Page {currentPage} of {totalPages}
              </p>
              <SecondaryButton
                size="sm"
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
