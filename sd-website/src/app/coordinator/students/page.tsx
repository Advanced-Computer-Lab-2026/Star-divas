"use client";

import { useEffect, useState } from "react";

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

const statusTone: Record<WorkflowStatus, string> = {
  scheduleAssigned: "bg-sky-50 text-sky-800 ring-sky-200",
  swapRequestOpen: "bg-amber-50 text-amber-800 ring-amber-200",
  swapCompleted: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  swapWithdrawn: "bg-stone-100 text-stone-700 ring-stone-200",
  swapExpired: "bg-rose-50 text-rose-800 ring-rose-200",
  notStarted: "bg-stone-100 text-stone-700 ring-stone-200",
  draft: "bg-amber-50 text-amber-800 ring-amber-200",
  readyForStudentReview: "bg-sky-50 text-sky-800 ring-sky-200",
  changeRequestPending: "bg-orange-50 text-orange-800 ring-orange-200",
  pendingApproval: "bg-orange-50 text-orange-800 ring-orange-200",
  awaitingPaymentChoice: "bg-amber-50 text-amber-800 ring-amber-200",
  deferredToNextInstallment: "bg-violet-50 text-violet-800 ring-violet-200",
  readyToProcess: "bg-teal-50 text-teal-800 ring-teal-200",
  processed: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  reopened: "bg-rose-50 text-rose-800 ring-rose-200",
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
        if (!response.ok) throw new Error(result.error ?? "Unable to load students");
        if (active) setStudents(result.students as Student[]);
      } catch {
        if (active) setError("The student list could not be loaded. Check the database connection and try again.");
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
    <main className="min-h-screen bg-[#f4f6f2] text-[#192521]">
      <header className="border-b border-[#dce3dd] bg-[#fbfcfa]">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between px-6 py-5 lg:px-10">
          <div className="flex items-center gap-3">
            <div aria-hidden="true" className="grid size-10 place-items-center rounded-md bg-[#174f43] text-sm font-bold text-white">G</div>
            <div>
              <p className="text-sm font-semibold tracking-[0.04em] text-[#174f43]">GUC · SCHEDULE MANAGEMENT</p>
              <p className="mt-0.5 text-xs text-[#6c7973]">Coordinator workspace</p>
            </div>
          </div>
          <span className="rounded-full border border-[#dce3dd] bg-white px-3 py-1.5 text-xs font-medium text-[#53615b]">Academic operations</span>
        </div>
      </header>

      <section className="mx-auto max-w-[1440px] px-6 pb-12 pt-9 lg:px-10">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#9b682a]">Student directory</p>
            <h1 className="text-3xl font-semibold tracking-tight text-[#192521]">Scheduling workflows</h1>
            <p className="mt-2 max-w-2xl text-sm text-[#66736d]">Current schedule progress and the next action for every GUC student.</p>
          </div>
          <div className="rounded-md border border-[#dce3dd] bg-white px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#77837d]">Students listed</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{loading || error ? "—" : students.length}</p>
          </div>
        </div>

        <div className="overflow-hidden rounded-md border border-[#dce3dd] bg-white shadow-[0_8px_28px_rgba(25,37,33,0.04)]">
          {error ? (
            <div role="alert" className="m-6 flex flex-wrap items-center justify-between gap-3 border-l-4 border-[#b44c38] bg-[#fff6f3] px-4 py-3 text-sm text-[#7e3328]">
              <span>{error}</span>
              <button type="button" onClick={() => { setLoading(true); setError(null); setReloadKey((key) => key + 1); }} className="rounded-sm border border-[#ddb0a8] bg-white px-3 py-1.5 text-xs font-semibold text-[#7e3328] hover:bg-[#fffaf8]">Retry</button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1120px] border-collapse text-left">
                <thead className="bg-[#f7f9f6] text-[11px] uppercase tracking-[0.08em] text-[#697770]">
                  <tr>
                    <th className="px-5 py-3.5 font-semibold">Student</th>
                    <th className="px-4 py-3.5 font-semibold">Student ID</th>
                    <th className="px-4 py-3.5 font-semibold">Type / major</th>
                    <th className="px-4 py-3.5 font-semibold">Semester</th>
                    <th className="px-4 py-3.5 font-semibold">Assigned advisor</th>
                    <th className="px-4 py-3.5 font-semibold">Workflow status</th>
                    <th className="px-4 py-3.5 font-semibold">Blocking step</th>
                    <th className="px-5 py-3.5 font-semibold">Last updated</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#edf0ed] text-sm">
                  {loading ? (
                    <tr><td className="px-5 py-12 text-center text-[#77837d]" colSpan={8}>Loading student workflows…</td></tr>
                  ) : students.length === 0 ? (
                    <tr><td className="px-5 py-12 text-center text-[#77837d]" colSpan={8}>No students found.</td></tr>
                  ) : students.map((student) => (
                    <tr key={student.studentId} className="align-top transition-colors hover:bg-[#fbfcfa]">
                      <td className="px-5 py-4">
                        <p className="font-semibold text-[#23312b]">{student.fullName}</p>
                        <p className="mt-1 text-xs text-[#738078]">{student.email}</p>
                      </td>
                      <td className="px-4 py-4 font-mono text-xs text-[#35423c]">{student.studentId}</td>
                      <td className="px-4 py-4">
                        <p className="font-medium text-[#35423c]">{student.studentType === "normalStudent" ? "Normal" : "Advising"}</p>
                        <p className="mt-1 text-xs text-[#738078]">{student.major ?? "—"}</p>
                      </td>
                      <td className="px-4 py-4 text-[#35423c]">{student.currentSemester ?? "—"}</td>
                      <td className="px-4 py-4">
                        {student.assignedAdvisorName ? (
                          <><p className="font-medium text-[#35423c]">{student.assignedAdvisorName}</p><p className="mt-1 text-xs text-[#738078]">{student.assignedAdvisorEmail}</p></>
                        ) : <span className="text-[#9aa39e]">—</span>}
                      </td>
                      <td className="px-4 py-4">
                        <span className={`inline-flex max-w-[190px] rounded-full px-2.5 py-1 text-xs font-semibold leading-4 ring-1 ring-inset ${statusTone[student.workflowStatus]}`}>
                          {statusLabels[student.workflowStatus]}
                        </span>
                      </td>
                      <td className="max-w-[220px] px-4 py-4 text-xs leading-5 text-[#53615b]">{student.blockingStep ?? <span className="text-[#9aa39e]">No action pending</span>}</td>
                      <td className="whitespace-nowrap px-5 py-4 text-xs text-[#66736d]">{formatUpdatedAt(student.lastUpdatedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <p className="mt-3 text-xs text-[#7b8781]">Workflow status is derived from schedule and request activity.</p>
      </section>
    </main>
  );
}