"use client";

import { useEffect, useState } from "react";
import { formatCairoDateTime } from "@/components/advisors/advisorUi";
import Alert from "@/components/ui/alert";
import EmptyState from "@/components/ui/emptyState";
import SecondaryButton from "@/components/ui/secondaryButton";
import PageHeader from "@/components/shared/pageHeader";
import PageShell from "@/components/shared/pageShell";
import SectionHeading from "@/components/shared/sectionHeading";
import WorkflowStatusBadge from "@/components/shared/workflowStatusBadge";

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
};

const COLUMNS = ["Student", "Type / major", "Semester", "Assigned advisor", "Workflow status", "Blocking step", "Last update"];

export default function CoordinatorStudentsPage() {
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;

    async function loadStudents() {
      try {
        const response = await fetch("/api/students", { cache: "no-store" });
        const result = await response.json();
        if (!response.ok) {
          const message = response.status === 401
            ? "Sign in to view the student directory."
            : response.status === 403
              ? "This directory is available to Coordinators and Administrators."
              : "The student list could not be loaded. Check the database connection and try again.";
          throw new Error(message);
        }
        if (active) setStudents(result.students as Student[]);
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
  }, [reloadKey]);

  function retry() {
    setLoading(true);
    setError(null);
    setReloadKey((key) => key + 1);
  }

  return (
    <PageShell>
      <PageHeader
        kicker="Coordinator workspace"
        title="Scheduling workflows"
        description="Current schedule progress and the next action for every GUC student."
      />

      <section aria-labelledby="students-heading" className="space-y-4 py-section">
        <SectionHeading
          id="students-heading"
          title="All students"
          count={loading || error ? undefined : students.length}
          description="Workflow status is derived from schedule and request activity."
        />

        {error ? (
          <Alert tone="error">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <span>{error}</span>
              <SecondaryButton size="sm" onClick={retry}>Retry</SecondaryButton>
            </div>
          </Alert>
        ) : loading ? (
          <Alert>Loading student workflows…</Alert>
        ) : students.length === 0 ? (
          <EmptyState>No students found.</EmptyState>
        ) : (
          <div className="overflow-x-auto rounded-md border border-hairline">
            <table className="w-full min-w-[960px] border-collapse text-left text-sm">
              <thead className="bg-surface-soft text-muted">
                <tr>
                  {COLUMNS.map((heading) => (
                    <th key={heading} scope="col" className="whitespace-nowrap px-4 py-3 font-medium">{heading}</th>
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
                    <td className="whitespace-nowrap px-4 py-3 text-body">{student.lastUpdatedAt ? formatCairoDateTime(student.lastUpdatedAt) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </PageShell>
  );
}
