"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { formatCairoDateTime } from "@/components/advisors/advisorUi";
import Alert from "@/components/ui/alert";
import SecondaryButton, { secondaryButtonClasses } from "@/components/ui/secondaryButton";
import PageHeader from "@/components/shared/pageHeader";
import PageShell from "@/components/shared/pageShell";
import SectionHeading from "@/components/shared/sectionHeading";
import StatusBadge from "@/components/ui/statusBadge";
import WorkflowStatusBadge from "@/components/shared/workflowStatusBadge";
import { AdvisingStudentDetailsView } from "@/components/advisors/advisingStudentDetails";

type StudentDetails = {
  studentId: string;
  fullName: string;
  email: string;
  studentType: "normalStudent" | "advisingStudent";
  major: string | null;
  currentSemester: number | null;
  assignedAdvisorName: string | null;
  assignedAdvisorEmail: string | null;
  assignedAdvisorRemoved: boolean;
  academicTerm: { season: string; academicYear: string } | null;
  scheduleStatus: string | null;
  pendingRequestTypes?: string[];
  academicStanding: string | null;
  accountStatus: "active" | "inactive";
  workflowStatus: string;
  blockingStep: string | null;
  lastUpdatedAt: string | null;
};

function readableLabel(value: string | null | undefined) {
  if (!value) return "—";
  const words = value.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function CoordinatorStudentDetails({ studentId, termId }: { studentId: string; termId?: string }) {
  const [student, setStudent] = useState<StudentDetails | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [isCoordinator, setIsCoordinator] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    async function loadStudent() {
      setError("");
      try {
        const [response, actorResponse] = await Promise.all([fetch(`/api/students/${encodeURIComponent(studentId)}`, {
          cache: "no-store",
          signal: controller.signal,
        }), fetch("/api/auth/me", { cache: "no-store", signal: controller.signal })]);
        const actorResult = actorResponse.ok ? await actorResponse.json() : null;
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Unable to load student details.");
        if (!controller.signal.aborted) {
          setStudent(result.student as StudentDetails);
          setIsCoordinator(actorResult?.user?.role === "coordinator");
        }
      } catch (reason) {
        if (!controller.signal.aborted) {
          setError(reason instanceof Error ? reason.message : "Unable to load student details.");
        }
      }
    }

    void loadStudent();
    return () => controller.abort();
  }, [studentId, retry]);

  const details: Array<[string, string]> = student ? [
    ["Student ID", student.studentId],
    ["GUC email", student.email],
    ["Student type", readableLabel(student.studentType)],
    ["Major", student.major ?? "Undeclared"],
    ["Current semester", student.currentSemester?.toString() ?? "—"],
    ["Academic standing", readableLabel(student.academicStanding)],
    ["Account status", readableLabel(student.accountStatus)],
    ["Assigned advisor", student.assignedAdvisorName ?? "Unassigned"],
    ["Advisor email", student.assignedAdvisorEmail ?? "—"],
    ["Academic term", student.academicTerm ? `${student.academicTerm.season} ${student.academicTerm.academicYear}` : "No current term"],
    ["Schedule status", student.scheduleStatus ? readableLabel(student.scheduleStatus) : "No schedule"],
    ["Pending requests", student.pendingRequestTypes?.length ? student.pendingRequestTypes.map(readableLabel).join(", ") : "None"],
    ["Workflow status", readableLabel(student.workflowStatus)],
    ["Blocking step", readableLabel(student.blockingStep)],
    ["Last workflow update", student.lastUpdatedAt ? formatCairoDateTime(student.lastUpdatedAt) : "—"],
  ] : [];

  if (student?.studentType === "advisingStudent" && isCoordinator) {
    return <AdvisingStudentDetailsView studentId={studentId} termId={termId} />;
  }

  return (
    <PageShell>
      <PageHeader
        kicker={`Student details · ${studentId}`}
        title={student?.fullName ?? "Student details"}
        description={student?.email}
        actions={
          <Link href="/coordinator/students" className={secondaryButtonClasses({ size: "sm" })}>
            Back to student directory
          </Link>
        }
      />

      <section className="space-y-4 py-section" aria-labelledby="student-profile-heading">
        <SectionHeading id="student-profile-heading" title="Student profile and workflow" />
        {error ? (
          <Alert tone="error">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <span>{error}</span>
              <SecondaryButton size="sm" onClick={() => setRetry((value) => value + 1)}>Retry</SecondaryButton>
            </div>
          </Alert>
        ) : !student ? (
          <Alert>Loading student details…</Alert>
        ) : (
          <dl className="grid gap-4 rounded-md border border-hairline bg-canvas p-6 sm:grid-cols-2 lg:grid-cols-3">
            {details.map(([label, value]) => (
              <div key={label}>
                <dt className="text-caption text-muted">{label}</dt>
                <dd className={`mt-1 text-sm font-medium ${student.assignedAdvisorRemoved && (label === "Assigned advisor" || label === "Advisor email") ? "text-error" : "text-ink"}`}>{label === "Schedule status" && student.scheduleStatus ? <WorkflowStatusBadge status={student.scheduleStatus} /> : label === "Workflow status" ? <WorkflowStatusBadge status={student.workflowStatus} /> : value}</dd>
                {label === "Assigned advisor" && student.assignedAdvisorRemoved && <div className="mt-2"><StatusBadge tone="error">Advisor removed</StatusBadge></div>}
              </div>
            ))}
          </dl>
        )}
      </section>
    </PageShell>
  );
}
