"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import PageShell from "@/components/shared/pageShell";
import PageHeader from "@/components/shared/pageHeader";
import SectionHeading from "@/components/shared/sectionHeading";
import Alert from "@/components/ui/alert";
import DropDown from "@/components/ui/dropDown";
import EmptyState from "@/components/ui/emptyState";
import { TextField } from "@/components/ui/textField";
import { CreateSomethingButton } from "@/components/ui/createSomethingButton";
import SecondaryButton, { secondaryButtonClasses } from "@/components/ui/secondaryButton";
import StatusBadge from "@/components/ui/statusBadge";
import { GRADUATION_PLAN_LABELS } from "@/constants/graduation";
import { TERM_SEASONS } from "@/constants";
import GraduationStudentPicker from "./graduationStudentPicker";
import type { GraduationContext, GraduationPage, GraduationPlan } from "@/types/graduation.types";
import { formatCairoDateTime } from "@/utils/format.utils";
import { consumeGraduationNotice, graduationHome, graduationRequest, rememberGraduationNotice, type GraduationMode } from "./graduationClient";
import { useGraduationAction, type GraduationAction } from "@/hooks/useGraduationAction";
import { graduationSelectionIssue } from "@/utils/graduation.utils";

type Detail = { plan: GraduationPlan; context: GraduationContext | null; issues: string[]; exitExamCourseCode?: string | null };
export default function GraduationPlanEditor({ id, initialStudent = "", studentView = false }: { id?: string; initialStudent?: string; studentView?: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<GraduationMode>(studentView ? "student" : "advisor");
  const studentId = initialStudent;
  const [plan, setPlan] = useState<GraduationPlan | null>(null);
  const [context, setContext] = useState<GraduationContext | null>(null);
  const [assignments, setAssignments] = useState<Record<string, string>>({});
  const [selectionNotice, setSelectionNotice] = useState<{ code: string; message: string } | null>(null);
  const [saved, setSaved] = useState("");
  const [exitId, setExitId] = useState("");
  const [exitCourseCode, setExitCourseCode] = useState<string | null>(null);
  const [issues, setIssues] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [submissionError, setSubmissionError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [note, setNote] = useState("");
  const { feedback, setFeedback, label } = useGraduationAction();
  const deleteDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (studentView) return;
    const controller = new AbortController();
    fetch("/api/auth/me", { signal: controller.signal, cache: "no-store" }).then(response => response.json())
      .then(result => { if (!controller.signal.aborted && result.user?.role === "coordinator") setMode("coordinator"); }).catch(() => {});
    return () => controller.abort();
  }, [studentView]);
  useEffect(() => {
    if (!id && !studentId) return;
    const controller = new AbortController();
    const load = async () => {
      if (!id) {
        const existing = await graduationRequest<GraduationPage<GraduationPlan>>(`/api/graduation-plans?studentId=${encodeURIComponent(studentId)}`, { signal: controller.signal });
        if (controller.signal.aborted) return;
        if (existing.entries.length) { router.replace(`/advising/graduation-plans/${existing.entries[0].id}`); return; }
      }
      const detail = id ? await graduationRequest<Detail>(`/api/graduation-plans/${id}`, { signal: controller.signal }) : null;
      const nextContext = detail ? detail.context : await graduationRequest<GraduationContext>(`/api/graduation-plans/context?studentId=${encodeURIComponent(studentId)}`, { signal: controller.signal });
      if (controller.signal.aborted) return;
      if (!id && nextContext?.hasExistingPlan) {
        if (nextContext.existingPlanId) { router.replace(`/advising/graduation-plans/${nextContext.existingPlanId}`); return; }
        throw new Error("A graduation plan already exists for this student. Only its creating Advisor can open their private work.");
      }
      const next: Record<string, string> = {};
      for (const term of detail?.plan.terms ?? []) for (const code of term.courses) next[code] = term.term;
      const nextExit = detail?.plan.exitExamRequestId ?? "";
      setPlan(detail?.plan ?? null); setContext(nextContext); setAssignments(next); setExitId(nextExit);
      setSelectionNotice(null);
      setExitCourseCode(detail?.exitExamCourseCode ?? null);
      setSaved(JSON.stringify([next, nextExit])); setIssues(detail?.issues ?? nextContext?.issues ?? []); setError(""); setSubmissionError("");
      if (id && consumeGraduationNotice(`saved:${id}`)) {
        setFeedback({ action: "save", phase: "success" }); setMessage("Private draft saved. Only you can view it.");
      }
      if (id && consumeGraduationNotice(`submitted:${id}`)) {
        setFeedback({ action: "submit", phase: "success" }); setMessage("Plan saved and submitted for Coordinator review.");
      }
      if (!id) { setFeedback({ action: "load", phase: "success" }); setBusy(false); }
    };
    load().catch(reason => { if (!controller.signal.aborted) { setError(reason.message); setBusy(false); if (!id) setFeedback({ action: "load", phase: "error" }); } });
    return () => controller.abort();
  }, [id, studentId, refresh, router, setFeedback]);
  const editable = mode === "advisor" && (!plan || plan.status === "privateDraft");
  const dropdownTerms = [...(context?.terms ?? [])].sort((a, b) => TERM_SEASONS.indexOf(a.season) - TERM_SEASONS.indexOf(b.season));
  const dirty = JSON.stringify([assignments, exitId]) !== saved;
  async function mutate(action: GraduationAction, work: () => Promise<unknown>, success: string) {
    setBusy(true); setError(""); setSubmissionError(""); setMessage(""); setFeedback({ action, phase: "pending" });
    try { await work(); setFeedback({ action, phase: "success" }); setMessage(success); setRefresh(value => value + 1); }
    catch (reason) {
      const message = reason instanceof Error ? reason.message : "The request failed.";
      if (action === "submit") setSubmissionError(message); else setError(message);
      setFeedback({ action, phase: "error" });
    }
    finally { setBusy(false); }
  }
  async function persistDraft() {
    if (!context) throw new Error("Load the student's graduation information first.");
    const payload = { terms: context.terms.map(term => ({ term: term.id, courses: context.courses.filter(course => assignments[course.code] === term.id).map(course => course.code) })), exitExamRequestId: exitId || null };
    const result = await graduationRequest<GraduationPlan>(plan ? `/api/graduation-plans/${plan.id}` : "/api/graduation-plans", {
      method: plan ? "PATCH" : "POST", body: JSON.stringify(plan ? { ...payload, version: plan.version } : { ...payload, studentId: context.student.studentId }),
    });
    setPlan(previous => ({ ...previous, ...result })); setSaved(JSON.stringify([assignments, exitId]));
    return result;
  }
  async function save() {
    await mutate("save", async () => {
      const result = await persistDraft();
      if (!id) { rememberGraduationNotice(`saved:${result.id}`); router.replace(`/advising/graduation-plans/${result.id}`); }
    }, "Private draft saved. Only you can view it.");
  }
  async function submit() {
    await mutate("submit", async () => {
      const draft = await persistDraft();
      try {
        const submitted = await graduationRequest<GraduationPlan>(`/api/graduation-plans/${draft.id}/submit`, { method: "POST", body: JSON.stringify({ version: draft.version }) });
        setPlan(previous => ({ ...previous, ...submitted }));
        if (!id) { rememberGraduationNotice(`submitted:${submitted.id}`); router.replace(`/advising/graduation-plans/${submitted.id}`); }
      } catch (reason) {
        throw new Error(`Your changes were saved. ${reason instanceof Error ? reason.message : "Submission failed. Please try again."}`);
      }
    }, "Plan saved and submitted for Coordinator review.");
  }
  function selectTerm(code: string, termId: string) {
    if (!context) return;
    const message = graduationSelectionIssue(context, assignments, code, termId);
    if (message) { setSelectionNotice({ code, message }); return; }
    setAssignments({ ...assignments, [code]: termId }); setSelectionNotice(null);
  }
  const selectedExit = context?.exitExams.find(item => item.id === exitId);
  const unassigned = context?.courses.filter(course => !assignments[course.code] && course.code !== selectedExit?.courseCode) ?? [];
  return <PageShell>
    <PageHeader kicker="Graduation" title={plan ? `${plan.studentName || plan.studentId} · Graduation plan` : "Create graduation plan"}
      description="Plan the next Winter, Spring and Summer seasons within one year."
      actions={<Link href={graduationHome(mode)} className={secondaryButtonClasses({ size: "sm" })}>Back to plans</Link>} />
    <div className="space-y-section py-section">
      {error && <Alert tone="error"><p>{error}</p><SecondaryButton className="mt-3" size="sm" disabled={busy} onClick={() => setRefresh(value => value + 1)}>Reload</SecondaryButton></Alert>}
      {message && <Alert tone="success">{message}</Alert>}
      {!id && !studentId && <GraduationStudentPicker />}
      {!id && studentId && !context && !error && <Alert>Loading student’s graduation plan…</Alert>}
      {id && !plan && !error && <Alert>Loading graduation plan…</Alert>}
      {plan && <section className="space-y-4" aria-label="Plan status">
        <StatusBadge tone={plan.status === "accepted" ? "success" : "neutral"}>{GRADUATION_PLAN_LABELS[plan.status]}</StatusBadge>
        <p className="text-sm text-muted">Advisor: {plan.advisorName || "Creating advisor"}{plan.advisorEmail ? ` · ${plan.advisorEmail}` : ""}</p>
        {plan.submittedAt && <p className="text-sm text-muted">Submitted {formatCairoDateTime(plan.submittedAt)}</p>}
        {plan.coordinatorNote && <Alert tone={plan.status === "accepted" ? "success" : "info"}><p className="font-medium">Coordinator response</p><p className="mt-1 whitespace-pre-wrap">{plan.coordinatorNote}</p></Alert>}
        {plan.status === "submitted" && <Alert tone="info">Submitted plans are read-only while awaiting the Coordinator&apos;s decision.</Alert>}
      </section>}
      {context && <>
        <section className="space-y-4" aria-labelledby="remaining-courses-heading">
          <SectionHeading id="remaining-courses-heading" title="Remaining courses" description={`${context.student.fullName} · ${context.student.studentId} · ${context.courses.length} remaining courses`} />
          <span className="sr-only" role="status">{selectionNotice?.message}</span>
          {issues.length > 0 && <Alert tone="info"><p className="font-medium">Current validation</p><ul className="mt-2 list-disc space-y-1 pl-4">{issues.map(issue => <li key={issue}>{issue}</li>)}</ul></Alert>}
          {!context.courses.length ? <EmptyState>No remaining courses are recorded.</EmptyState> : <div className="space-y-4">{context.courses.map(course => <div key={course.code} className="grid gap-4 rounded-md border border-hairline p-4 md:grid-cols-2">
            <div><h3 className="text-sm font-medium">{course.code} · {course.title}</h3><p className="mt-1 text-sm text-muted">{course.creditHours ?? "Unknown"} credit hours</p>
              <p className="mt-1 text-sm text-muted">Prerequisites: {course.prerequisites.join(", ") || "None"}</p>
              {course.availableTerms.length > 0 && <p className="mt-1 text-sm text-muted">Available terms: {dropdownTerms.filter(term => course.availableTerms.includes(term.id)).map(term => `${term.season} ${term.academicYear}`).join("; ")}</p>}
              {!course.availableTerms.length && <p className="mt-1 text-sm text-muted">No published offering in this planning window.</p>}</div>
            {editable ? <DropDown label={`Term for ${course.code}`} disabled={busy || selectedExit?.courseCode === course.code} value={assignments[course.code] || ""} onChange={event => selectTerm(course.code, event.target.value)}
              pinnedValues={["", ...dropdownTerms.map(term => term.id)]}
              error={selectionNotice?.code === course.code ? selectionNotice.message : undefined}
              options={[{ value: "", label: selectedExit?.courseCode === course.code ? "Approved exit exam" : "Unassigned" }, ...dropdownTerms.map(term => ({ value: term.id, label: `${term.season} ${term.academicYear}` }))]} /> :
              <p className="text-sm text-body">{selectedExit?.courseCode === course.code ? "Approved exit exam" : (() => { const term = context.terms.find(item => item.id === assignments[course.code]); return term ? `${term.season} ${term.academicYear}` : "Unassigned"; })()}</p>}
          </div>)}</div>}
        </section>
        <section className="space-y-4" aria-labelledby="term-hours-heading"><SectionHeading id="term-hours-heading" title="Term credit hours" />
          <div className="grid gap-4 md:grid-cols-3">{context.terms.map(term => {
            const hours = context.courses.filter(course => assignments[course.code] === term.id).reduce((sum, course) => sum + (course.creditHours ?? 0), 0);
            return <div key={term.id} className="rounded-md border border-hairline bg-surface-soft p-4"><h3 className="text-sm font-medium">{term.season} {term.academicYear}</h3><p className="mt-2 text-sm text-body">{hours} / {term.creditLimit} allowed hours</p></div>;
          })}</div>
        </section>
        {editable && <section className="space-y-4" aria-labelledby="exit-exam-heading"><SectionHeading id="exit-exam-heading" title="Approved exit exam" description="An approved exam may replace only the single failed course it covers." />
          <DropDown label="Exit-exam approval" value={exitId} disabled={busy} onChange={event => {
            setExitId(event.target.value);
            setSelectionNotice(null);
            const exit = context.exitExams.find(item => item.id === event.target.value);
            if (exit) setAssignments({ ...assignments, [exit.courseCode]: "" });
          }} options={[{ value: "", label: "No exit exam" }, ...context.exitExams.filter(exit => exit.status === "approved" && exit.term === context.terms[0]?.id).map(exit => ({ value: exit.id, label: `${exit.courseCode} · Approved` }))]} />
          <Link href={`/advisor/exit-exams?studentId=${encodeURIComponent(context.student.studentId)}`} className={secondaryButtonClasses({ size: "sm" })}>Manage exit-exam requests</Link>
        </section>}
      </>}
      {!context && plan && <section className="space-y-4" aria-label="Accepted term roadmap">{plan.terms.map(term => <div key={term.term} className="space-y-3 rounded-md border border-hairline p-6">
        <h2 className="text-title-md font-normal">{term.season} {term.academicYear}</h2><p className="text-sm text-muted">{term.termHours} credit hours</p>
        {term.courses.length ? <ul className="list-disc space-y-1 pl-4 text-sm">{term.courses.map(code => <li key={code}>{code}</li>)}</ul> : <p className="text-sm text-muted">No courses assigned to this term.</p>}
      </div>)}{plan.exitExamRequestId && <div className="space-y-3"><Alert tone="info">{exitCourseCode ? `${exitCourseCode} is covered by an approved exit exam.` : "This plan includes an approved exit exam."}</Alert>
        <Link href={mode === "student" ? "/student/exit-exams" : `/${mode}/exit-exams`} className={secondaryButtonClasses({ size: "sm" })}>View the exit-exam decision</Link>
      </div>}</section>}
      {editable && context && <div className="space-y-4 border-t border-hairline pt-4">
        <p className="text-sm text-muted" role="status">{unassigned.length} unassigned {unassigned.length === 1 ? "course" : "courses"}.{dirty ? " You have unsaved changes." : ""}</p>
        <div className="flex flex-wrap gap-2"><SecondaryButton disabled={busy || !context.terms.length} onClick={save} aria-live="polite">{label("save", "Save private draft")}</SecondaryButton>
          <CreateSomethingButton showIcon={false} disabled={busy || !context.terms.length} aria-live="polite" onClick={submit}>{label("submit", "Submit plan")}</CreateSomethingButton>
          {plan && <SecondaryButton tone="danger" disabled={busy} onClick={() => deleteDialog.current?.showModal()}>Delete draft</SecondaryButton>}
        </div>
        {submissionError && <Alert tone="error">{submissionError}</Alert>}
      </div>}
      {!editable && feedback?.action === "submit" && feedback.phase === "success" && <CreateSomethingButton showIcon={false} disabled aria-live="polite">Submitted</CreateSomethingButton>}
      {mode === "coordinator" && plan?.status === "submitted" && <form onSubmit={event => { event.preventDefault(); mutate("accept", () => graduationRequest(`/api/graduation-plans/${plan.id}/decision`, { method: "POST", body: JSON.stringify({ version: plan.version, decision: "accepted", note }) }), "Plan accepted. It is now visible to the student."); }} className="space-y-4 rounded-md border border-hairline p-6">
        <SectionHeading title="Coordinator decision" description="Acceptance confirms that all remaining graduation requirements fit within one year." />
        <TextField label="Response note" required maxLength={2000} value={note} disabled={busy} onChange={event => setNote(event.target.value)} />
        <div className="flex flex-wrap gap-2"><CreateSomethingButton type="submit" showIcon={false} disabled={busy || !note.trim()} aria-live="polite">{label("accept", "Accept plan")}</CreateSomethingButton>
          <SecondaryButton tone="danger" disabled={busy || !note.trim()} aria-live="polite" onClick={() => mutate("reject", async () => {
            await graduationRequest(`/api/graduation-plans/${plan.id}/decision`, { method: "POST", body: JSON.stringify({ version: plan.version, decision: "rejected", note }) });
            router.push("/coordinator/graduation-plans");
          }, "Plan returned to its creating Advisor as a private draft.")}>{label("reject", "Reject and return to Advisor")}</SecondaryButton></div>
      </form>}
      <dialog ref={deleteDialog} aria-labelledby="delete-plan-title" className="fixed inset-0 m-auto max-h-[calc(100dvh-32px)] w-[calc(100%-32px)] max-w-2xl overflow-y-auto rounded-md border border-hairline bg-canvas p-6 text-ink backdrop:bg-overlay">
        <h2 id="delete-plan-title" className="text-title-lg font-normal">Delete this private draft?</h2>
        <div className="mt-6 grid gap-2 sm:flex sm:justify-end"><SecondaryButton disabled={busy} onClick={() => deleteDialog.current?.close()}>Cancel</SecondaryButton><SecondaryButton tone="danger" disabled={busy} aria-live="polite" onClick={() => {
          if (!plan) return;
          mutate("delete", async () => { await graduationRequest(`/api/graduation-plans/${plan.id}`, { method: "DELETE", body: JSON.stringify({ version: plan.version }) }); rememberGraduationNotice("deleted"); deleteDialog.current?.close(); router.push(graduationHome(mode)); }, "Draft deleted.");
        }}>{label("delete", "Confirm deletion")}</SecondaryButton></div>
      </dialog>
    </div>
  </PageShell>;
}
