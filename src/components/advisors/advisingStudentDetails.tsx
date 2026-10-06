"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import type { AdvisorActor, AdvisorSummary, AdvisingStudentDetails } from "@/types/advisor.types";
import { AdvisorSelect, advisorRequest, displayLabel, secondaryButton } from "./advisorUi";
import { CreateSomethingButton } from "@/components/ui/createSomethingButton";

export function AdvisingStudentDetailsView({ studentId }: { studentId: string }) {
  const [student, setStudent] = useState<AdvisingStudentDetails | null>(null);
  const [options, setOptions] = useState<{ actor: AdvisorActor; advisors: AdvisorSummary[]; demoMode?: boolean } | null>(null);
  const [advisorId, setAdvisorId] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const endpoint = `/api/advising-students/${encodeURIComponent(studentId)}`;

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      advisorRequest<AdvisingStudentDetails>(endpoint, { signal: controller.signal }),
      advisorRequest<{ actor: AdvisorActor; advisors: AdvisorSummary[] }>("/api/advisors", { signal: controller.signal }),
    ]).then(([data, nextOptions]) => {
      setStudent(data); setOptions(nextOptions); setAdvisorId(data.assignedAdvisorId?._id || ""); setError("");
    }).catch(reason => { if (!controller.signal.aborted) setError(reason.message); });
    return () => controller.abort();
  }, [endpoint, refresh]);

  async function assign(event: FormEvent) {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      await advisorRequest(endpoint, { method: "PATCH", body: JSON.stringify({ advisorId }) });
      setMessage("Advisor assignment updated. Previous assignments and advising records are preserved.");
      setRefresh(value => value + 1);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Assignment failed"); }
    finally { setBusy(false); }
  }

  return <main className="mx-auto w-full max-w-7xl px-md py-section text-ink md:px-lg">
    <Link href={options?.actor.role === "coordinator" ? "/coordinator/advisors" : "/advisor/students"} className={`${secondaryButton} mb-lg`}>Back to advising students</Link>
    <header className="rounded-lg bg-surface-dark p-lg text-on-dark">
      <p className="mb-xs text-sm">Advising student · {studentId}</p>
      <h1 className="text-3xl font-medium">{student?.fullName || "Student details"}</h1>
      {student && <p className="mt-xs text-sm">{student.email}</p>}
      {options && <p className="mt-md text-sm">Local demo using {options.actor.fullName} · {options.actor.email}</p>}
    </header>
    {options?.demoMode && <p role="status" className="mt-lg rounded-md bg-signature-cream p-md text-sm">
      Local-only demo data: changes stay in this development server&apos;s memory, reset when it restarts, and never reach MongoDB or send email.
    </p>}
    {error && <p role="alert" className="mt-lg rounded-md bg-signature-cream p-md text-body">{error}</p>}
    {message && <p role="status" className="mt-lg text-success">{message}</p>}
    {!student && !error && <p className="mt-lg text-muted">Loading student details…</p>}
    {student && <>
      <section className="mt-lg rounded-lg border border-hairline p-lg" aria-labelledby="overview-heading">
        <h2 id="overview-heading" className="text-xl font-medium">Academic and advising overview</h2>
        <dl className="mt-md grid gap-lg sm:grid-cols-2 lg:grid-cols-3">{[
          ["Major", student.major || "Undeclared"], ["Current semester", student.currentSemester ?? "—"],
          ["GPA", student.gpa ?? "—"], ["Academic standing", displayLabel(student.academicStanding)],
          ["Completed hours", student.academicRecord?.completedHours ?? "—"], ["Advising reason", displayLabel(student.advisingReason)],
          ["Assigned advisor", student.assignedAdvisorId?.fullName || "Unassigned"], ["Advisor email", student.assignedAdvisorId?.email || "—"],
          ["Workflow status", displayLabel(student.workflowStatus)], ["Blocking step", displayLabel(student.blockingStep)],
          ["Last workflow update", student.workflowUpdatedAt ? new Date(student.workflowUpdatedAt).toLocaleString("en-GB", { timeZone: "Africa/Cairo" }) : "—"],
        ].map(([label, value]) => <div key={label}><dt className="text-xs text-muted">{label}</dt><dd className="mt-xs text-sm font-medium">{value}</dd></div>)}</dl>
        {student.assignedAdvisorId && !student.assignedAdvisorId.inAdvisingSystem && <p className="mt-md text-sm text-signature-coral">The assigned advisor has been removed from the advising system. A coordinator can reassign this student.</p>}
      </section>
      {options?.actor.role === "coordinator" && <section className="mt-lg rounded-lg bg-signature-cream p-lg" aria-labelledby="assignment-heading">
        <h2 id="assignment-heading" className="text-xl font-medium">Assign or reassign advisor</h2>
        <p className="mt-xs text-sm">Changing the advisor preserves this student’s schedules, requests, plans and assignment history.</p>
        <form onSubmit={assign} className="mt-md flex flex-col items-end gap-md sm:flex-row">
          <div className="w-full"><AdvisorSelect label="Active advisor" value={advisorId} required onChange={event => setAdvisorId(event.target.value)}>
            <option value="">Choose an advisor</option>{options.advisors.filter(advisor => advisor.inAdvisingSystem && advisor.accountStatus === "active").map(advisor => <option key={advisor._id} value={advisor._id}>{advisor.fullName} · {advisor.email}</option>)}
          </AdvisorSelect></div>
          <CreateSomethingButton label="Save assignment" showIcon={false} type="submit" isLoading={busy} disabled={!advisorId || advisorId === student.assignedAdvisorId?._id} className="shrink-0" />
        </form>
      </section>}
      <section className="mt-lg" aria-labelledby="courses-heading">
        <h2 id="courses-heading" className="text-xl font-medium">Academic record</h2>
        <div className="mt-md grid gap-md sm:grid-cols-2">{[
          ["Current courses", student.academicRecord?.current], ["Remaining courses", student.academicRecord?.remaining],
          ["Failed courses", student.academicRecord?.failed], ["Unattended courses", student.academicRecord?.unattended],
        ].map(([title, codes]) => <div key={String(title)} className="rounded-lg bg-surface-soft p-lg">
          <h3 className="font-medium">{String(title)}</h3>
          <p className="mt-xs text-sm text-body">{Array.isArray(codes) && codes.length ? codes.join(", ") : "None recorded"}</p>
        </div>)}</div>
        <div className="mt-md overflow-x-auto rounded-lg border border-hairline">
          <table className="w-full text-left text-sm"><caption className="p-md text-left font-medium">Completed course attempts</caption>
            <thead className="bg-surface-soft"><tr>{["Course", "Grade", "Academic year", "Season"].map(label => <th scope="col" className="px-md py-sm" key={label}>{label}</th>)}</tr></thead>
            <tbody className="divide-y divide-hairline">{student.academicRecord?.completed?.map((attempt, index) => <tr key={`${attempt.code}-${attempt.academicYear}-${attempt.season}-${index}`}>
              <td className="px-md py-sm">{attempt.code}</td><td className="px-md py-sm">{attempt.grade}</td><td className="px-md py-sm">{attempt.academicYear}</td><td className="px-md py-sm">{displayLabel(attempt.season)}</td>
            </tr>)}{!student.academicRecord?.completed?.length && <tr><td colSpan={4} className="p-md text-muted">No completed attempts recorded.</td></tr>}</tbody>
          </table>
        </div>
      </section>
      <section className="mt-lg rounded-lg border border-hairline p-lg" aria-labelledby="history-heading">
        <h2 id="history-heading" className="text-xl font-medium">Advisor assignment history</h2>
        {!student.advisorHistory.length && <p className="mt-xs text-sm text-muted">No earlier assignments recorded.</p>}
        <ol className="mt-md divide-y divide-hairline">{student.advisorHistory.map((entry, index) => <li key={`${entry.assignedAt}-${index}`} className="py-sm text-sm">
          <p className="font-medium">{entry.advisorId?.fullName || "Previous advisor"} {entry.advisorId?.email && <span className="font-normal text-muted">· {entry.advisorId.email}</span>}</p>
          <p className="mt-xs text-muted">{new Date(entry.assignedAt).toLocaleDateString("en-GB", { timeZone: "Africa/Cairo" })} — {entry.unassignedAt ? new Date(entry.unassignedAt).toLocaleDateString("en-GB", { timeZone: "Africa/Cairo" }) : "Current assignment"}</p>
        </li>)}</ol>
      </section>
    </>}
  </main>;
}
