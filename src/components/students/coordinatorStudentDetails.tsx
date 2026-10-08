"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { formatCairoDateTime } from "@/components/advisors/advisorUi";
import Alert from "@/components/ui/alert";
import SecondaryButton, { secondaryButtonClasses } from "@/components/ui/secondaryButton";
import PageHeader from "@/components/shared/pageHeader";
import PageShell from "@/components/shared/pageShell";
import SectionHeading from "@/components/shared/sectionHeading";

type StudentDetails = {
  studentId: string;
  fullName: string;
  email: string;
  studentType: "normalStudent" | "advisingStudent";
  major: string | null;
  currentSemester: number | null;
  assignedAdvisorName: string | null;
  assignedAdvisorEmail: string | null;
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

export function CoordinatorStudentDetails({ studentId }: { studentId: string }) {
  const [student, setStudent] = useState<StudentDetails | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function loadStudent() {
      setError("");
      try {
        const response = await fetch(`/api/students/${encodeURIComponent(studentId)}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Unable to load student details.");
        if (!controller.signal.aborted) setStudent(result.student as StudentDetails);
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
    ["Workflow status", readableLabel(student.workflowStatus)],
    ["Blocking step", readableLabel(student.blockingStep)],
    ["Last workflow update", student.lastUpdatedAt ? formatCairoDateTime(student.lastUpdatedAt) : "—"],
  ] : [];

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
                <dd className="mt-1 text-sm font-medium text-ink">{value}</dd>
              </div>
            ))}
          </dl>
        )}
      </section>
    </PageShell>
  );
}