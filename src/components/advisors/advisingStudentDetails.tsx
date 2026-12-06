"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import type { AdvisorActor, AdvisorSummary, AdvisingStudentDetails } from "@/types/advisor.types";
import PageHeader from "@/components/shared/pageHeader";
import PageShell from "@/components/shared/pageShell";
import SectionHeading from "@/components/shared/sectionHeading";
import Alert from "@/components/ui/alert";
import { CreateSomethingButton } from "@/components/ui/createSomethingButton";
import DropDown from "@/components/ui/dropDown";
import EmptyState from "@/components/ui/emptyState";
import SecondaryButton, { secondaryButtonClasses } from "@/components/ui/secondaryButton";
import WorkflowStatusBadge from "@/components/shared/workflowStatusBadge";
import StatusBadge from "@/components/ui/statusBadge";
import { formatCairoDate, formatCairoDateTime, formatSeason, humanizeLabel } from "@/utils/format.utils";
import { getAdminScheduleHref, getAdvisingScheduleHref } from "@/utils/schedule.utils";
import { advisorRequest, isRetryableRequestError } from "./advisorUi";
import ScheduleActivityHistory from "@/components/schedule-activity/scheduleActivityHistory";
import ProbationStandingPanel from "@/components/academic-standing/probationStandingPanel";

/** The administrator workspace is read-only and links to its own directory and schedule view. */
export function AdvisingStudentDetailsView({ studentId, termId, workspace = "advising" }: { studentId: string; termId?: string; workspace?: "advising" | "administrator" }) {
  const [student, setStudent] = useState<AdvisingStudentDetails | null>(null);
  const [options, setOptions] = useState<{ actor: AdvisorActor; advisors: AdvisorSummary[]; demoMode?: boolean } | null>(null);
  const [advisorId, setAdvisorId] = useState("");
  const [error, setError] = useState("");
  const [canRetry, setCanRetry] = useState(true);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [savedAdvisorId, setSavedAdvisorId] = useState<string | null>(null);
  const endpoint = `/api/advising-students/${encodeURIComponent(studentId)}${termId ? `?term=${encodeURIComponent(termId)}` : ""}`;

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      advisorRequest<AdvisingStudentDetails>(endpoint, { signal: controller.signal }),
      advisorRequest<{ actor: AdvisorActor; advisors: AdvisorSummary[] }>("/api/advisors", { signal: controller.signal }),
    ]).then(([data, nextOptions]) => {
      if (controller.signal.aborted) return;
      setStudent(data); setOptions(nextOptions); setAdvisorId(data.assignedAdvisorId?._id || ""); setError("");
    }).catch(reason => {
      if (controller.signal.aborted) return;
      setError(reason.message); setCanRetry(isRetryableRequestError(reason));
    });
    return () => controller.abort();
  }, [endpoint, refresh]);

  async function assign(event: FormEvent) {
    event.preventDefault(); setBusy(true); setMessage(""); setError(""); setCanRetry(true); setSavedAdvisorId(null);
    try {
      await advisorRequest(endpoint, { method: "PATCH", body: JSON.stringify({ advisorId }) });
      setSavedAdvisorId(advisorId);
      setMessage("Advisor assignment updated. Previous assignments and advising records are preserved.");
      setRefresh(value => value + 1);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Assignment failed"); }
    finally { setBusy(false); }
  }

  const isAdministrator = workspace === "administrator";
  const isCoordinator = options?.actor.role === "coordinator";
  const backHref = isAdministrator ? "/admin/students" : isCoordinator ? "/coordinator/students" : "/advisor/students";
  const scheduleHref = isAdministrator ? getAdminScheduleHref : getAdvisingScheduleHref;
  const selectedScheduleHref = scheduleHref(studentId, termId ?? student?.academicTerm?.id);
  const termHistory = student?.termHistory?.length ? student.termHistory : student ? [{
    academicTerm: student.academicTerm ?? null, scheduleStatus: student.scheduleStatus ?? null,
    workflowStatus: student.workflowStatus ?? "notStarted", blockingStep: student.blockingStep ?? null,
    pendingRequestTypes: student.pendingRequestTypes ?? [], workflowUpdatedAt: student.workflowUpdatedAt ?? null,
  }] : [];
  const selectedTermHasSchedule = termId
    ? termHistory.some((progress) => progress.academicTerm?.id === termId && progress.scheduleStatus)
    : Boolean(student?.scheduleStatus);
  return <PageShell>
    <PageHeader
      back={{ href: backHref }}
      kicker={`Advising student · ${studentId}`}
      title={student?.fullName || "Student details"}
      description={student?.email}
      meta={options?.demoMode && <p>Local demo using {options.actor.fullName} · {options.actor.email}</p>}
      actions={<>
        {student && !isAdministrator && <>
          {(isCoordinator || (options?.actor.inAdvisingSystem && student.assignedAdvisorId?._id === options.actor._id)) && (
            <Link href={`/advising/students/${encodeURIComponent(studentId)}/chat${termId ? `?termId=${encodeURIComponent(termId)}` : ""}`} className={secondaryButtonClasses({ size: "sm" })}>Advising chat</Link>
          )}
          <Link href={`/advising/students/${encodeURIComponent(studentId)}/rules`} className={secondaryButtonClasses({ size: "sm" })}>Schedule rules</Link>
          <Link href={`/advising/students/${encodeURIComponent(studentId)}/academic-history`} className={secondaryButtonClasses({ size: "sm" })}>Academic history</Link>
          <Link href={`/advising/students/${encodeURIComponent(studentId)}/transcript`} className={secondaryButtonClasses({ size: "sm" })}>Transcript</Link>
          <Link href={`/${isCoordinator ? "coordinator" : "advisor"}/graduation-plans?studentId=${encodeURIComponent(studentId)}`} className={secondaryButtonClasses({ size: "sm" })}>Graduation plans</Link>
        </>}
        {student && isAdministrator ? <Link href={`/admin/students/${encodeURIComponent(studentId)}/rules`} className={secondaryButtonClasses({ size: "sm" })}>Advising rules</Link> : null}
        {student && (selectedTermHasSchedule || !isAdministrator) ? (
          <Link href={selectedScheduleHref} className={secondaryButtonClasses({ size: "sm" })}>
            {selectedTermHasSchedule ? "View schedule" : "Create schedule"}
          </Link>
        ) : null}
      </>}
    />
    <div className="space-y-section pb-section pt-6">
    {(options?.demoMode || error || message || !student) && <div className="space-y-3">
      {options?.demoMode && <Alert tone="info">
        Local-only demo data: changes stay in this development server&apos;s memory, reset when it restarts, and never reach MongoDB or send email.
      </Alert>}
      {error && <Alert tone="error"><div className="flex flex-wrap items-center justify-between gap-4"><span>{error}</span>{canRetry && <SecondaryButton size="sm" onClick={() => setRefresh(value => value + 1)}>Retry</SecondaryButton>}</div></Alert>}
      {message && <Alert tone="success">{message}</Alert>}
      {!student && !error && <Alert>Loading student details…</Alert>}
    </div>}
    {student && <>
      <section className="space-y-4" aria-labelledby="schedule-progress-heading">
        <SectionHeading id="schedule-progress-heading" title="Schedule and requests" />
        {termHistory.map((progress, index) => <div key={progress.academicTerm?.id ?? index} className="rounded-md border border-hairline bg-canvas p-6">
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div><dt className="text-caption text-muted">Academic term</dt><dd className="mt-1 text-sm font-medium text-ink">{progress.academicTerm ? `${progress.academicTerm.season} ${progress.academicTerm.academicYear}` : "No academic term"}</dd></div>
          <div><dt className="text-caption text-muted">Schedule status</dt><dd className="mt-1">{progress.scheduleStatus ? <WorkflowStatusBadge status={progress.scheduleStatus} /> : <span className="text-sm text-muted">No schedule</span>}</dd></div>
          <div><dt className="text-caption text-muted">Pending requests</dt><dd className="mt-1 text-sm font-medium text-ink">{progress.pendingRequestTypes?.length ? progress.pendingRequestTypes.map(humanizeLabel).join(", ") : "None"}</dd></div>
          <div><dt className="text-caption text-muted">Workflow status</dt><dd className="mt-1"><WorkflowStatusBadge status={progress.workflowStatus} /></dd></div>
          <div><dt className="text-caption text-muted">Blocking step</dt><dd className="mt-1 text-sm font-medium text-ink">{progress.blockingStep ?? "—"}</dd></div>
          <div><dt className="text-caption text-muted">Last workflow update</dt><dd className="mt-1 text-sm font-medium text-ink">{progress.workflowUpdatedAt ? formatCairoDateTime(progress.workflowUpdatedAt) : "—"}</dd></div>
          </dl>
          {progress.academicTerm && (progress.scheduleStatus || !isAdministrator) ? <div className="mt-4 border-t border-hairline pt-4">
            <Link
              href={scheduleHref(studentId, progress.academicTerm.id)}
              className={secondaryButtonClasses({ size: "sm" })}
            >
              {progress.scheduleStatus ? "View" : "Create"} {formatSeason(progress.academicTerm.season)} schedule
            </Link>
          </div> : null}
        </div>)}
      </section>
      <section className="space-y-4" aria-labelledby="overview-heading">
        <SectionHeading id="overview-heading" title="Academic and advising overview" />
        <div className="rounded-md border border-hairline bg-canvas p-6">
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[
            ["Major", student.major || "Undeclared"], ["Current semester", student.currentSemester ?? "—"],
            ["GPA", student.gpa ?? "—"], ["Academic standing", humanizeLabel(student.academicStanding)],
            ["Completed hours", student.academicRecord?.completedHours ?? "—"], ["Advising reason", humanizeLabel(student.advisingReason)],
            ["Assigned advisor", student.assignedAdvisorId?.fullName || "Unassigned"], ["Advisor email", student.assignedAdvisorId?.email || "—"],
          ].map(([label, value]) => <div key={label}><dt className="text-caption text-muted">{label}</dt><dd className={`mt-1 text-sm font-medium ${student.assignedAdvisorId?.inAdvisingSystem === false && (label === "Assigned advisor" || label === "Advisor email") ? "text-error" : "text-ink"}`}>{value}</dd>{label === "Assigned advisor" && student.assignedAdvisorId?.inAdvisingSystem === false && <div className="mt-2"><StatusBadge tone="error">Advisor removed</StatusBadge></div>}</div>)}</dl>
          {student.assignedAdvisorId && !student.assignedAdvisorId.inAdvisingSystem && <div className="mt-6"><Alert tone="error">The assigned advisor has been removed from the advising system. A coordinator can reassign this student.</Alert></div>}
        </div>
      </section>
      <ProbationStandingPanel studentId={studentId} onSaved={() => setRefresh(value => value + 1)} />
      {!isAdministrator && isCoordinator && <section className="space-y-4" aria-labelledby="assignment-heading">
        <SectionHeading id="assignment-heading" title="Assign or reassign advisor" />
        <form onSubmit={assign} className="rounded-md border border-hairline bg-surface-soft p-6">
          <DropDown searchable label="Active advisor" value={advisorId} disabled={busy} onChange={event => { setAdvisorId(event.target.value); setSavedAdvisorId(null); setMessage(""); }}>
            <option value="">Choose an advisor</option>{options.advisors.filter(advisor => advisor.inAdvisingSystem && advisor.accountStatus === "active").map(advisor => <option key={advisor._id} value={advisor._id}>{`${advisor.fullName} · ${advisor.email}`}</option>)}
          </DropDown>
          <div className="mt-4 flex flex-wrap items-center justify-end gap-2" aria-live="polite">
            {savedAdvisorId === advisorId && <StatusBadge tone="success" dot>Assignment saved</StatusBadge>}
            <CreateSomethingButton label={busy ? "Saving…" : savedAdvisorId === advisorId ? "Saved" : "Save assignment"} showIcon={false} type="submit" isLoading={busy} disabled={!advisorId || savedAdvisorId === advisorId || advisorId === student.assignedAdvisorId?._id} />
          </div>
        </form>
      </section>}
      <section className="space-y-4" aria-labelledby="courses-heading">
        <SectionHeading id="courses-heading" title="Academic record" actions={options?.actor.role === "advisor" ? <Link href={`/advising/students/${encodeURIComponent(studentId)}/academic-planner`} className={secondaryButtonClasses({ size: "sm" })}>Open roadmap & GPA lab</Link> : undefined} />
        <div className="grid gap-4 sm:grid-cols-2">{[
          ["Current courses", student.academicRecord?.current], ["Remaining courses", student.academicRecord?.remaining],
          ["Failed courses", student.academicRecord?.failed], ["Unattended courses", student.academicRecord?.unattended],
        ].map(([title, codes]) => <div key={String(title)} className="rounded-md border border-hairline bg-canvas p-6">
          <h3 className="text-base font-medium text-ink">{String(title)}</h3>
          <p className="mt-2 text-sm text-body">{Array.isArray(codes) && codes.length ? codes.join(", ") : "None recorded"}</p>
        </div>)}</div>
        <h3 className="text-base font-medium text-ink">Completed course attempts</h3>
        <div role="region" aria-label="Advisor assignment history" tabIndex={0} className="overflow-x-auto rounded-md border border-hairline">
          <table className="w-full border-collapse text-left text-sm"><caption className="sr-only">Completed course attempts</caption>
            <thead className="bg-surface-soft text-muted"><tr>{["Course", "Grade", "Academic year", "Season"].map(label => <th scope="col" className="whitespace-nowrap px-4 py-3 font-medium" key={label}>{label}</th>)}</tr></thead>
            <tbody className="divide-y divide-hairline">{student.academicRecord?.completed?.map((attempt, index) => <tr key={`${attempt.code}-${attempt.academicYear}-${attempt.season}-${index}`}>
              <td className="px-4 py-3 font-medium text-ink">{attempt.code}</td><td className="px-4 py-3 text-body">{attempt.grade}</td><td className="px-4 py-3 text-body">{attempt.academicYear}</td><td className="px-4 py-3 text-body">{formatSeason(attempt.season)}</td>
            </tr>)}{!student.academicRecord?.completed?.length && <tr><td colSpan={4} className="px-4 py-3 text-muted">No completed attempts recorded.</td></tr>}</tbody>
          </table>
        </div>
      </section>
      <section className="space-y-4" aria-labelledby="history-heading">
        <SectionHeading id="history-heading" title="Advisor assignment history" />
        {!student.advisorHistory?.length ? <EmptyState>No earlier assignments recorded.</EmptyState> :
        <ol className="divide-y divide-hairline rounded-md border border-hairline px-6">{student.advisorHistory.map((entry, index) => <li key={`${entry.assignedAt}-${index}`} className="py-4 text-sm">
          <p className="font-medium text-ink">{entry.advisorId?.fullName || "Previous advisor"} {entry.advisorId?.email && <span className="font-normal text-muted">· {entry.advisorId.email}</span>}</p>
          <p className="mt-1 text-muted">{formatCairoDate(entry.assignedAt)} — {entry.unassignedAt ? formatCairoDate(entry.unassignedAt) : "Current assignment"}</p>
        </li>)}</ol>}
      </section>
      {(isAdministrator || isCoordinator) && <ScheduleActivityHistory studentId={studentId} />}
    </>}
    </div>
  </PageShell>;
}
