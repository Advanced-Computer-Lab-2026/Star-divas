"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import PageShell from "@/components/shared/pageShell";
import PageHeader from "@/components/shared/pageHeader";
import SectionHeading from "@/components/shared/sectionHeading";
import Alert from "@/components/ui/alert";
import DropDown from "@/components/ui/dropDown";
import EmptyState from "@/components/ui/emptyState";
import StatusBadge from "@/components/ui/statusBadge";
import { TextField } from "@/components/ui/textField";
import { CreateSomethingButton } from "@/components/ui/createSomethingButton";
import SecondaryButton, { secondaryButtonClasses } from "@/components/ui/secondaryButton";
import { EXIT_EXAM_LABELS } from "@/constants/graduation";
import type { ExitExamRequest, GraduationContext, GraduationPage } from "@/types/graduation.types";
import { formatCairoDateTime } from "@/utils/format.utils";
import { graduationHome, graduationRequest, type GraduationMode } from "./graduationClient";
import { useGraduationAction } from "@/hooks/useGraduationAction";

export default function ExitExamWorkspace({ mode, initialStudent = "" }: { mode: GraduationMode; initialStudent?: string }) {
  const [studentId, setStudentId] = useState(initialStudent);
  const [context, setContext] = useState<GraduationContext | null>(null);
  const [reason, setReason] = useState("");
  const [status, setStatus] = useState("");
  const [query, setQuery] = useState(initialStudent ? `studentId=${encodeURIComponent(initialStudent)}` : "");
  const [data, setData] = useState<GraduationPage<ExitExamRequest> | null>(null);
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const { feedback, setFeedback, label } = useGraduationAction();
  useEffect(() => {
    const controller = new AbortController();
    graduationRequest<GraduationPage<ExitExamRequest>>(`/api/exit-exam-requests?${query}&page=${page}`, { signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) { setData(result); setError(""); } })
      .catch(reason => { if (!controller.signal.aborted) setError(reason.message); });
    return () => controller.abort();
  }, [query, page, refresh]);
  async function loadStudent(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setContext(null); setFeedback({ action: "load", phase: "pending" });
    try { setContext(await graduationRequest<GraduationContext>(`/api/graduation-plans/context?studentId=${encodeURIComponent(studentId.trim())}`)); setFeedback({ action: "load", phase: "success" }); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not load this student."); setFeedback({ action: "load", phase: "error" }); }
    finally { setBusy(false); }
  }
  async function requestExit(event: FormEvent) {
    event.preventDefault(); if (!context || context.failedCourseCodes.length !== 1) return;
    setBusy(true); setError(""); setMessage(""); setFeedback({ action: "request", phase: "pending" });
    try {
      await graduationRequest("/api/exit-exam-requests", { method: "POST", body: JSON.stringify({ studentId: context.student.studentId, courseCode: context.failedCourseCodes[0], reason }) });
      setReason(""); setContext(null); setPage(1); setRefresh(value => value + 1); setMessage("Exit-exam request submitted for Coordinator review.");
      setFeedback({ action: "request", phase: "success" });
    } catch (reason) { setError(reason instanceof Error ? reason.message : "The request failed."); setFeedback({ action: "request", phase: "error" }); }
    finally { setBusy(false); }
  }
  return <PageShell>
    <PageHeader kicker="Graduation" title={mode === "student" ? "My exit-exam requests" : "Exit-exam requests"}
      description={mode === "advisor" ? "Request an exit exam for the single remaining failed course that cannot be repeated before graduation." : mode === "coordinator" ? "Assess why the failed course cannot be placed in the next three seasons, then record your decision and response." : "View the status and Coordinator response for requests submitted for you."}
      actions={<Link className={secondaryButtonClasses({ size: "sm" })} href={graduationHome(mode)}>Graduation plans</Link>} />
    <div className="space-y-section py-section">
      {error && <Alert tone="error"><p>{error}</p><SecondaryButton size="sm" className="mt-3" onClick={() => setRefresh(value => value + 1)}>Retry</SecondaryButton></Alert>}
      {message && <Alert tone="success">{message}</Alert>}
      {mode === "advisor" && <section className="space-y-4" aria-labelledby="new-exit-heading"><SectionHeading id="new-exit-heading" title="Request an exit exam" />
        <form onSubmit={loadStudent} className="space-y-4 rounded-md border border-hairline p-6">
          <TextField label="Advising student ID" placeholder="64-12345" required value={studentId} disabled={busy} onChange={event => { setStudentId(event.target.value); setContext(null); }} />
          <SecondaryButton type="submit" disabled={busy} aria-live="polite">{label("load", "Check eligibility")}</SecondaryButton>
        </form>
        {context && <form onSubmit={requestExit} className="space-y-4 rounded-md border border-hairline p-6">
          <p className="text-sm text-body">{context.student.fullName} · {context.student.studentId}</p>
          {context.failedCourseCodes.length !== 1 ? <Alert tone="info">Exactly one remaining failed course is required. This student has {context.failedCourseCodes.length}.</Alert> : <>
            <p className="text-sm font-medium">Failed course: {context.failedCourseCodes[0]}</p>
            <p className="text-sm text-muted">Published placements: {context.courses.find(course => course.code === context.failedCourseCodes[0])?.availableTerms.map(id => {
              const term = context.terms.find(term => term.id === id); return term ? `${term.season} ${term.academicYear}` : "";
            }).join(", ") || "None in the next three seasons"}</p>
            <TextField label="Explain why this course cannot be repeated before graduation" helperText="If an offering exists, explain why no valid placement remains. The Coordinator will assess your explanation." required maxLength={2000} value={reason} disabled={busy} onChange={event => setReason(event.target.value)} />
            <CreateSomethingButton type="submit" showIcon={false} disabled={busy || !reason.trim()} aria-live="polite">{label("request", "Submit exit-exam request")}</CreateSomethingButton>
          </>}
        </form>}
        {!context && feedback?.action === "request" && feedback.phase === "success" && <SecondaryButton disabled aria-live="polite">Submitted</SecondaryButton>}
      </section>}
      <form onSubmit={event => { event.preventDefault(); setQuery(status ? `status=${status}` : ""); setPage(1); setData(null); setRefresh(value => value + 1); }} className="space-y-4 rounded-md border border-hairline bg-surface-soft p-4" aria-label="Filter exit-exam requests">
        <DropDown label="Request status" value={status} onChange={event => setStatus(event.target.value)} options={[{ value: "", label: "All statuses" }, ...Object.entries(EXIT_EXAM_LABELS).map(([value, label]) => ({ value, label }))]} />
        <SecondaryButton type="submit" size="sm">Apply filter</SecondaryButton>
      </form>
      {!data && !error && <Alert>Loading exit-exam requests…</Alert>}
      {data && <section className="space-y-4" aria-label="Exit-exam results"><p className="text-sm text-muted" role="status">{data.total} requests</p>
        {!data.entries.length ? <EmptyState>No exit-exam requests match this view.</EmptyState> : <ul className="space-y-4">{data.entries.map(request => <li key={request.id}><ExitExamCard request={request} coordinator={mode === "coordinator"} onDecision={() => setRefresh(value => value + 1)} /></li>)}</ul>}
        {data.totalPages > 1 && <nav className="flex flex-wrap items-center justify-between gap-4 border-t border-hairline pt-4" aria-label="Exit-exam pages">
          <SecondaryButton size="sm" disabled={page <= 1} onClick={() => { setPage(page - 1); setData(null); }}>Previous</SecondaryButton>
          <span className="text-sm text-muted">Page {page} of {data.totalPages}</span><SecondaryButton size="sm" disabled={page >= data.totalPages} onClick={() => { setPage(page + 1); setData(null); }}>Next</SecondaryButton>
        </nav>}
      </section>}
    </div>
  </PageShell>;
}

function ExitExamCard({ request, coordinator, onDecision }: { request: ExitExamRequest; coordinator: boolean; onDecision: () => void }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { setFeedback, label } = useGraduationAction();
  async function decide(decision: "approved" | "rejected") {
    const action = decision === "approved" ? "approve" : "reject";
    setBusy(true); setError(""); setFeedback({ action, phase: "pending" });
    try { await graduationRequest(`/api/exit-exam-requests/${request.id}/decision`, { method: "POST", body: JSON.stringify({ version: request.version, decision, note }) }); setFeedback({ action, phase: "success" }); onDecision(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "The decision failed."); setFeedback({ action, phase: "error" }); }
    finally { setBusy(false); }
  }
  return <article className="space-y-4 rounded-md border border-hairline p-6">
    <div className="flex flex-wrap items-start justify-between gap-4"><div><h2 className="text-title-md font-normal">{request.courseCode} · {request.studentName || request.studentId}</h2>
      <p className="mt-1 text-sm text-muted">{request.studentId} · {request.season} {request.academicYear}</p></div>
      <StatusBadge tone={request.status === "approved" ? "success" : request.status === "rejected" ? "error" : "neutral"}>{EXIT_EXAM_LABELS[request.status]}</StatusBadge></div>
    <p className="break-words text-sm text-muted">Advisor: {request.advisorName} · {request.advisorEmail}</p>
    <p className="text-sm text-muted">Submitted {formatCairoDateTime(request.submittedAt)}</p>
    <div><p className="text-sm font-medium">Why this course cannot be repeated</p><p className="mt-1 whitespace-pre-wrap break-words text-sm text-body">{request.reason}</p></div>
    {request.coordinatorNote && <Alert tone={request.status === "approved" ? "success" : "info"}><p className="font-medium">Coordinator response</p><p className="mt-1 whitespace-pre-wrap break-words">{request.coordinatorNote}</p>{request.resolvedAt && <p className="mt-2 text-sm">Decided {formatCairoDateTime(request.resolvedAt)}</p>}</Alert>}
    {coordinator && request.status === "pending" && <form onSubmit={event => { event.preventDefault(); decide("approved"); }} className="space-y-4 border-t border-hairline pt-4">
      {error && <Alert tone="error">{error}</Alert>}
      <TextField label={`Response note for ${request.courseCode}, ${request.studentId}`} required maxLength={2000} value={note} disabled={busy} onChange={event => setNote(event.target.value)} />
      <div className="flex flex-wrap gap-2"><SecondaryButton type="submit" disabled={busy || !note.trim()} aria-live="polite">{label("approve", "Approve exit exam")}</SecondaryButton><SecondaryButton tone="danger" disabled={busy || !note.trim()} aria-live="polite" onClick={() => decide("rejected")}>{label("reject", "Reject exit exam")}</SecondaryButton></div>
    </form>}
  </article>;
}
