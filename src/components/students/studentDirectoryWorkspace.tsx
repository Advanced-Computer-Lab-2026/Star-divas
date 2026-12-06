"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import SearchField from "@/components/ui/searchField";
import FilterMenu from "@/components/ui/filterMenu";
import Alert from "@/components/ui/alert";
import DropDown from "@/components/ui/dropDown";
import EmptyState from "@/components/ui/emptyState";
import SecondaryButton from "@/components/ui/secondaryButton";
import PageHeader from "@/components/shared/pageHeader";
import PageShell from "@/components/shared/pageShell";
import { workflowStatusLabel } from "@/components/shared/workflowStatusBadge";
import AssignScheduleModal, { StudentToAssign } from "@/components/coordinator/assignScheduleModal";
import { StudentAccountStatusDialog } from "@/components/students/studentAccountStatusDialog";
import StudentDirectoryTable, {
  StudentDirectoryTableSkeleton,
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

const STUDENT_TYPE_OPTIONS = [
  { value: "", label: "All students" },
  { value: "advisingStudent", label: "Advising" },
  { value: "normalStudent", label: "Normal" },
] as const;

type StudentTypeOptionValue = (typeof STUDENT_TYPE_OPTIONS)[number]["value"];

function StudentTypeSegmentedControl({
  value,
  onChange,
}: {
  value: StudentTypeOptionValue;
  onChange: (next: StudentTypeOptionValue) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [indicator, setIndicator] = useState<{
    left: number;
    width: number;
    animate: boolean;
  } | null>(null);

  useLayoutEffect(() => {
    const container = containerRef.current;
    const measure = (animate: boolean) => {
      const activeButton = buttonRefs.current[value || "all"];
      if (!activeButton) return;
      const nextLeft = activeButton.offsetLeft;
      const nextWidth = activeButton.offsetWidth;
      setIndicator((prev) => {
        if (prev && prev.left === nextLeft && prev.width === nextWidth) {
          return prev;
        }
        return {
          left: nextLeft,
          width: nextWidth,
          animate: animate && prev !== null,
        };
      });
    };

    measure(true);

    if (!container || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => measure(false));
    observer.observe(container);
    return () => observer.disconnect();
  }, [value]);

  return (
    <div
      ref={containerRef}
      role="group"
      aria-label="Filter by student type"
      className="relative inline-flex rounded-full bg-surface-container-high p-1"
    >
      {indicator ? (
        <span
          aria-hidden="true"
          style={{
            width: `${indicator.width}px`,
            transform: `translate3d(${indicator.left}px, 0, 0)`,
          }}
          className={cx(
            "pointer-events-none absolute inset-y-1 left-0 z-0 rounded-full bg-canvas shadow-[var(--shadow-segment)]",
            indicator.animate
              ? "transition-[transform,width] duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
              : "transition-none"
          )}
        />
      ) : null}

      {STUDENT_TYPE_OPTIONS.map((option) => {
        const key = option.value || "all";
        const selected = value === option.value;
        return (
          <button
            key={key}
            ref={(node) => {
              buttonRefs.current[key] = node;
            }}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(option.value)}
            className={cx(
              "relative z-10 min-h-10 cursor-pointer select-none rounded-full px-4 text-sm font-medium transition-colors duration-[var(--motion-standard)]",
              "focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus-ring",
              selected
                ? cx("text-ink", !indicator && "bg-canvas shadow-[var(--shadow-segment)]")
                : "text-muted hover:text-ink"
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

const PAGE_SIZE = 20;

export default function StudentDirectoryWorkspace({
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
        kicker={workspace === "administrator" ? undefined : "Coordinator workspace"}
        title="Students"
      />

      <div className="space-y-section pb-section pt-6">
        {accountStatusMessage ? (
          <Alert tone="success">{accountStatusMessage}</Alert>
        ) : null}

        <section
          aria-label="Students"
          className="space-y-4"
        >

          <form onSubmit={(event) => event.preventDefault()}>
            <SearchField
              aria-label="Search students"
              placeholder="Search by student ID, full name or GUC email"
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

          <div className="flex flex-wrap items-center justify-between gap-3">
          <StudentTypeSegmentedControl
            value={filters.studentType}
            onChange={(studentType) =>
              setFilters((current) => ({ ...current, studentType }))
            }
          />
          <p className="flex items-baseline gap-2 text-sm text-muted" aria-live="polite">
            {loading ? (
              <span
                aria-hidden="true"
                className="skeleton-shimmer inline-block h-5 w-36 rounded-full"
              />
            ) : !error ? (
              <>
                <span className="font-[family-name:var(--font-display)] text-title-lg font-semibold tabular-nums text-ink">{students.length}</span>
                <span>{students.length === 1 ? "student" : "students"}{sharedTermLabel ? ` · ${sharedTermLabel}` : ""}</span>
              </>
            ) : null}
          </p>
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
            <StudentDirectoryTableSkeleton
              studentTypeFilter={filters.studentType}
              canManageAccounts={canManageAccounts}
            />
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
