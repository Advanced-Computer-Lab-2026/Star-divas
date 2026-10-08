"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { formatCairoDateTime } from "@/components/advisors/advisorUi";
import Alert from "@/components/ui/alert";
import DropDown from "@/components/ui/dropDown";
import EmptyState from "@/components/ui/emptyState";
import SecondaryButton from "@/components/ui/secondaryButton";
import { TextField } from "@/components/ui/textField";
import PageHeader from "@/components/shared/pageHeader";
import PageShell from "@/components/shared/pageShell";
import SectionHeading from "@/components/shared/sectionHeading";
import WorkflowStatusBadge from "@/components/shared/workflowStatusBadge";
import StatusBadge from "@/components/ui/statusBadge";
import { StudentAccountStatusDialog } from "@/components/students/studentAccountStatusDialog";
import type { AccountStatus } from "@/constants";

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
  assignedAdvisorName: string | null;
  assignedAdvisorEmail: string | null;
  workflowStatus: WorkflowStatus;
  blockingStep: string | null;
  lastUpdatedAt: string | null;
  accountStatus: AccountStatus;
};

type StudentFilterState = {
  search: string;
  studentType: string;
  major: string;
  semester: string;
  academicStanding: string;
  workflowStatus: string;
  accountStatus: string;
  blockingStep: string;
};

const COLUMNS = ["Student", "Type / major", "Semester", "Assigned advisor", "Workflow status", "Blocking step", "Last update", "Account status", "Details"];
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
const MAJORS = ["CS", "DMET"] as const;
const ACADEMIC_STANDINGS = ["good", "probation"] as const;
const ACCOUNT_STATUSES = ["active", "inactive"] as const;
const defaultFilters: StudentFilterState = {
  search: "",
  studentType: "",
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
  if (filters.major) params.set("major", filters.major);
  if (filters.semester) params.set("semester", filters.semester);
  if (filters.academicStanding) params.set("academicStanding", filters.academicStanding);
  if (filters.workflowStatus) params.set("workflowStatus", filters.workflowStatus);
  if (filters.accountStatus) params.set("accountStatus", filters.accountStatus);
  if (filters.blockingStep.trim()) params.set("blockingStep", filters.blockingStep.trim());

  return params.toString();
}

export default function CoordinatorStudentsPage() {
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

  const queryString = useMemo(() => formatQueryString(filters), [filters]);

  useEffect(() => {
    let active = true;

    async function loadStudents() {
      setLoading(true);
      setError(null);

      try {
        const requestUrl = `/api/students${queryString ? `?${queryString}` : ""}`;
        const response = await fetch(requestUrl, { cache: "no-store" });
        const result = await response.json();
        if (!response.ok) {
          const message = response.status === 401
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
          throw new Error("The student directory returned an invalid response.");
        }
        if (active) {
          setStudents(result.students as Student[]);
          setCanManageAccounts(result.canManageAccounts);
        }
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : "Unable to load students.");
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
      studentToUpdate.accountStatus === "active" ? "inactive" : "active";
    setUpdatingAccountStatus(true);
    setAccountStatusError("");
    try {
      const response = await fetch(
        `/api/students/${encodeURIComponent(studentToUpdate.studentId)}/account-status`,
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
    <PageShell className="max-w-[1400px]">
      <PageHeader
        kicker="Coordinator workspace"
        title="Scheduling workflows"
        description="Current schedule progress and the next action for every GUC student."
      />

      {accountStatusMessage ? (
        <Alert tone="success">{accountStatusMessage}</Alert>
      ) : null}

      <section aria-labelledby="students-heading" className="space-y-4 py-section">
        <SectionHeading
          id="students-heading"
          title="All students"
          count={loading || error ? undefined : students.length}
          description="Workflow status is derived from schedule and request activity."
        />

        <form className="rounded-md border border-hairline bg-surface-soft p-4" onSubmit={(event) => event.preventDefault()}>
          <TextField
            label="Search students"
            placeholder="Student ID, full name or GUC email"
            value={filters.search}
            onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value }))}
          />

          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <DropDown
              label="Student type"
              value={filters.studentType}
              onChange={(event) => setFilters((current) => ({ ...current, studentType: event.target.value }))}
            >
              <option value="">All student types</option>
              <option value="normalStudent">Normal students</option>
              <option value="advisingStudent">Advising students</option>
            </DropDown>

            <DropDown
              label="Major"
              value={filters.major}
              onChange={(event) => setFilters((current) => ({ ...current, major: event.target.value }))}
            >
              <option value="">All majors</option>
              {MAJORS.map((major) => (
                <option key={major} value={major}>{major}</option>
              ))}
            </DropDown>

            <DropDown
              label="Semester"
              value={filters.semester}
              onChange={(event) => setFilters((current) => ({ ...current, semester: event.target.value }))}
            >
              <option value="">All semesters</option>
              {Array.from({ length: 20 }, (_, index) => index + 1).map((semester) => (
                <option key={semester} value={String(semester)}>{semester}</option>
              ))}
            </DropDown>

            <DropDown
              label="Academic standing"
              value={filters.academicStanding}
              onChange={(event) => setFilters((current) => ({ ...current, academicStanding: event.target.value }))}
            >
              <option value="">All standings</option>
              {ACADEMIC_STANDINGS.map((standing) => (
                <option key={standing} value={standing}>{standing === "good" ? "Good" : "Probation"}</option>
              ))}
            </DropDown>

            <DropDown
              label="Workflow status"
              value={filters.workflowStatus}
              onChange={(event) => setFilters((current) => ({ ...current, workflowStatus: event.target.value }))}
            >
              <option value="">All workflow statuses</option>
              {WORKFLOW_STATUSES.map((status) => (
                <option key={status} value={status}>{status}</option>
              ))}
            </DropDown>

            <DropDown
              label="Account status"
              value={filters.accountStatus}
              onChange={(event) => setFilters((current) => ({ ...current, accountStatus: event.target.value }))}
            >
              <option value="">All account statuses</option>
              {ACCOUNT_STATUSES.map((status) => (
                <option key={status} value={status}>{status === "active" ? "Active" : "Inactive"}</option>
              ))}
            </DropDown>

            <TextField
              label="Blocking step"
              placeholder="Any blocking step"
              value={filters.blockingStep}
              onChange={(event) => setFilters((current) => ({ ...current, blockingStep: event.target.value }))}
            />
          </div>

          <div className="mt-4 flex justify-end">
            <SecondaryButton type="button" onClick={clearFilters} disabled={Object.values(filters).every((value) => value === "")}>
              Clear filters
            </SecondaryButton>
          </div>
        </form>

        {error ? (
          <Alert tone="error">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <span>{error}</span>
              <SecondaryButton size="sm" onClick={() => setReloadKey((value) => value + 1)}>Retry</SecondaryButton>
            </div>
          </Alert>
        ) : loading ? (
          <Alert>Loading student workflows…</Alert>
        ) : students.length === 0 ? (
          <EmptyState>No students match the current search and filters.</EmptyState>
        ) : (
          <div className="overflow-x-auto rounded-md border border-hairline">
            <table className="w-full min-w-[1040px] border-collapse text-left text-sm">
              <thead className="bg-surface-soft text-muted">
                <tr>
                  {COLUMNS.map((heading) => (
                    <th key={heading} scope="col" className="px-4 py-3 font-medium">{heading}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {students.map((student) => (
                  <tr key={student.studentId} className="align-top">
                    <td className="px-4 py-3">
                      <p className="font-medium text-ink">{student.fullName}</p>
                      <p className="mt-1 whitespace-nowrap text-muted">{student.studentId}</p>
                      <p className="mt-1 text-muted">{student.email}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-body">{student.studentType === "normalStudent" ? "Normal" : "Advising"}</p>
                      <p className="mt-1 text-muted">{student.major ?? "Undeclared"}</p>
                    </td>
                    <td className="px-4 py-3 text-body">{student.currentSemester ?? "—"}</td>
                    <td className="px-4 py-3">
                      {student.assignedAdvisorName ? (
                        <>
                          <p className="text-body">{student.assignedAdvisorName}</p>
                          <p className="mt-1 text-muted">{student.assignedAdvisorEmail}</p>
                        </>
                      ) : (
                        <span className="text-muted">{student.studentType === "advisingStudent" ? "Unassigned" : "—"}</span>
                      )}
                    </td>
                    <td className="px-4 py-3"><WorkflowStatusBadge status={student.workflowStatus} /></td>
                    <td className="min-w-40 px-4 py-3 text-body">{student.blockingStep ?? "—"}</td>
                    <td className="px-4 py-3 text-body">{student.lastUpdatedAt ? formatCairoDateTime(student.lastUpdatedAt) : "—"}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col items-start gap-2">
                        <StatusBadge
                          tone={
                            student.accountStatus === "active"
                              ? "success"
                              : "neutral"
                          }
                          dot
                        >
                          {student.accountStatus === "active"
                            ? "Active"
                            : "Inactive"}
                        </StatusBadge>
                        {canManageAccounts ? (
                          <SecondaryButton
                            size="sm"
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
                      <Link
                        href={`/coordinator/students/${encodeURIComponent(student.studentId)}`}
                        className="whitespace-nowrap font-medium text-link active:text-link-active"
                      >
                        Open student<span className="sr-only"> {student.fullName}</span>
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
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
