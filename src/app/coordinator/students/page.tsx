"use client";

import { useEffect, useState } from "react";
import Alert from "@/components/ui/alert";
import SecondaryButton from "@/components/ui/secondaryButton";
import StatusBadge, { type StatusBadgeTone } from "@/components/ui/statusBadge";
import PageHeader from "@/components/shared/pageHeader";
import PageShell from "@/components/shared/pageShell";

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

const statusLabels: Record<WorkflowStatus, string> = {
  scheduleAssigned: "Schedule Assigned",
  swapRequestOpen: "Swap Request Open",
  swapCompleted: "Swap Completed",
  swapWithdrawn: "Swap Withdrawn",
  swapExpired: "Swap Expired",
  notStarted: "Not Started",
  draft: "Draft",
  readyForStudentReview: "Ready for Student Review",
  changeRequestPending: "Change Request Pending",
  pendingApproval: "Pending Approval",
  awaitingPaymentChoice: "Awaiting Payment Choice",
  deferredToNextInstallment: "Deferred to Next Installment",
  readyToProcess: "Ready to Process",
  processed: "Processed",
  reopened: "Reopened",
};

const statusTone: Record<WorkflowStatus, StatusBadgeTone> = {
  scheduleAssigned: "success",
  swapRequestOpen: "info",
  swapCompleted: "success",
  swapWithdrawn: "neutral",
  swapExpired: "error",
  notStarted: "neutral",
  draft: "default",
  readyForStudentReview: "info",
  changeRequestPending: "default",
  pendingApproval: "default",
  awaitingPaymentChoice: "default",
  deferredToNextInstallment: "neutral",
  readyToProcess: "success",
  processed: "success",
  reopened: "error",
};

function formatUpdatedAt(value: string | null) {
  if (!value) return "No workflow activity";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "No workflow activity";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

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

  return (
    <PageShell>
      <PageHeader
        kicker="Student directory"
        title="Scheduling workflows"
        description="Current schedule progress and the next action for every GUC student."
        actions={(
          <div className="border-l border-hairline pl-4">
            <p className="text-sm text-muted">Students listed</p>
            <p className="mt-1 text-title-lg font-medium tabular-nums text-ink">{loading || error ? "—" : students.length}</p>
          </div>
        )}
      />

      <section aria-label="Student workflow records" className="mt-8">
        {error ? (
          <Alert tone="error" className="flex flex-wrap items-center justify-between gap-4">
            <span>{error}</span>
            <SecondaryButton size="sm" onClick={() => { setLoading(true); setError(null); setReloadKey((key) => key + 1); }}>Retry</SecondaryButton>
          </Alert>
        ) : (
          <div className="overflow-x-auto border-y border-hairline">
            <table className="w-full min-w-[1120px] border-collapse text-left">
              <thead className="bg-surface-soft text-sm text-muted">
                  <tr>
                    <th className="px-5 py-3.5 font-medium">Student</th>
                    <th className="px-4 py-3.5 font-medium">Student ID</th>
                    <th className="px-4 py-3.5 font-medium">Type / major</th>
                    <th className="px-4 py-3.5 font-medium">Semester</th>
                    <th className="px-4 py-3.5 font-medium">Assigned advisor</th>
                    <th className="px-4 py-3.5 font-medium">Workflow status</th>
                    <th className="px-4 py-3.5 font-medium">Blocking step</th>
                    <th className="px-5 py-3.5 font-medium">Last updated</th>
                  </tr>
              </thead>
              <tbody className="divide-y divide-hairline text-sm">
                  {loading ? (
                    <tr><td className="px-5 py-12 text-center text-muted" colSpan={8}>Loading student workflows…</td></tr>
                  ) : students.length === 0 ? (
                    <tr><td className="px-5 py-12 text-center text-muted" colSpan={8}>No students found.</td></tr>
                  ) : students.map((student) => (
                    <tr key={student.studentId} className="align-top">
                      <td className="px-5 py-4">
                        <p className="font-medium text-ink">{student.fullName}</p>
                        <p className="mt-1 text-sm text-muted">{student.email}</p>
                      </td>
                      <td className="px-4 py-4 font-mono text-sm text-body">{student.studentId}</td>
                      <td className="px-4 py-4">
                        <p className="font-medium text-body">{student.studentType === "normalStudent" ? "Normal" : "Advising"}</p>
                        <p className="mt-1 text-sm text-muted">{student.major ?? "—"}</p>
                      </td>
                      <td className="px-4 py-4 text-body">{student.currentSemester ?? "—"}</td>
                      <td className="px-4 py-4">
                        {student.assignedAdvisorName ? (
                          <><p className="font-medium text-body">{student.assignedAdvisorName}</p><p className="mt-1 text-sm text-muted">{student.assignedAdvisorEmail}</p></>
                        ) : <span className="text-muted">—</span>}
                      </td>
                      <td className="px-4 py-4">
                        <StatusBadge tone={statusTone[student.workflowStatus]}>
                          {statusLabels[student.workflowStatus]}
                        </StatusBadge>
                      </td>
                      <td className="max-w-[220px] px-4 py-4 leading-5 text-body">{student.blockingStep ?? <span className="text-muted">No action pending</span>}</td>
                      <td className="whitespace-nowrap px-5 py-4 text-sm text-muted">{formatUpdatedAt(student.lastUpdatedAt)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 text-sm text-muted">Workflow status is derived from schedule and request activity.</p>
      </section>
    </PageShell>
  );
}