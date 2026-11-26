"use client";

import Link from "next/link";
import SearchField from "@/components/ui/searchField";
import FilterMenu from "@/components/ui/filterMenu";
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
import type { ExitExamCandidate, ExitExamRequest, GraduationContext, GraduationPage } from "@/types/graduation.types";
import { formatCairoDateTime } from "@/utils/format.utils";
import { graduationRequest, type GraduationMode } from "./graduationClient";
import { useGraduationAction } from "@/hooks/useGraduationAction";

export default function ExitExamWorkspace({ mode, initialStudent = "", requestsOnly = false }: { mode: GraduationMode; initialStudent?: string; requestsOnly?: boolean }) {
  const showRequestForm = mode === "advisor" && !requestsOnly;
  const showRequests = mode !== "advisor" || requestsOnly;
  const [studentId, setStudentId] = useState(initialStudent);
  const [selectedStudent, setSelectedStudent] = useState(initialStudent);
  const [candidates, setCandidates] = useState<GraduationPage<ExitExamCandidate> | null>(null);
  const [candidatePage, setCandidatePage] = useState(1);
  const [candidateError, setCandidateError] = useState("");
  const [eligibilityError, setEligibilityError] = useState("");
  const [context, setContext] = useState<GraduationContext | null>(null);
  const [reason, setReason] = useState("");
  const [status, setStatus] = useState("");
  const [advisorName, setAdvisorName] = useState("");
  const query = new URLSearchParams({ ...(status ? { status } : {}), ...(mode !== "student" && studentId.trim() ? { search: studentId.trim() } : {}), ...(mode === "coordinator" && advisorName.trim() ? { advisorName: advisorName.trim() } : {}) }).toString();
  const [data, setData] = useState<GraduationPage<ExitExamRequest> | null>(null);
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const { feedback, setFeedback, label } = useGraduationAction();
  useEffect(() => {
    if (!showRequestForm) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      graduationRequest<GraduationPage<ExitExamCandidate>>(`/api/exit-exam-requests/eligible-students?${new URLSearchParams({ search: studentId.trim(), page: String(candidatePage) })}`, { signal: controller.signal })
        .then(result => { if (!controller.signal.aborted) { setCandidates(result); setCandidateError(""); } })
        .catch(reason => { if (!controller.signal.aborted) setCandidateError(reason.message); });
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [showRequestForm, studentId, candidatePage, refresh]);
  useEffect(() => {
    if (!showRequestForm || !selectedStudent) return;
    const controller = new AbortController();
    graduationRequest<GraduationContext>(`/api/graduation-plans/context?studentId=${encodeURIComponent(selectedStudent)}`, { signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) { setContext(result); setEligibilityError(""); } })
      .catch(reason => { if (!controller.signal.aborted) setEligibilityError(reason.message); });
    return () => controller.abort();
  }, [showRequestForm, selectedStudent, refresh]);
  useEffect(() => {
    if (!showRequests) return;
    const controller = new AbortController();
    const timer = setTimeout(() => graduationRequest<GraduationPage<ExitExamRequest>>(`/api/exit-exam-requests?${query}&page=${page}`, { signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) { setData(result); setError(""); } })
      .catch(reason => { if (!controller.signal.aborted) setError(reason.message); }), 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [showRequests, query, page, refresh, studentId, status, advisorName]);
  async function requestExit(event: FormEvent) {
    event.preventDefault(); if (!context || context.failedCourseCodes.length !== 1) return;
    setBusy(true); setError(""); setMessage(""); setFeedback({ action: "request", phase: "pending" });
    try {
      await graduationRequest("/api/exit-exam-requests", { method: "POST", body: JSON.stringify({ studentId: context.student.studentId, courseCode: context.failedCourseCodes[0], reason }) });
      setReason(""); setContext(null); setSelectedStudent(""); setCandidates(null); setPage(1); setRefresh(value => value + 1); setMessage("Exit-exam request submitted for Coordinator review.");
      setFeedback({ action: "request", phase: "success" });
    } catch (reason) { setError(reason instanceof Error ? reason.message : "The request failed."); setFeedback({ action: "request", phase: "error" }); }
    finally { setBusy(false); }
  }
  const requestDetails = <>
    {eligibilityError && <Alert tone="error"><p>{eligibilityError}</p><SecondaryButton size="sm" className="mt-3" onClick={() => setRefresh(value => value + 1)}>Retry student eligibility</SecondaryButton></Alert>}
    {selectedStudent && !context && !eligibilityError && <Alert>Loading student eligibility…</Alert>}
    {context && <form onSubmit={requestExit} className="space-y-4">
      {context.failedCourseCodes.length !== 1 ? <Alert tone="info">Exactly one remaining failed course is required. This student has {context.failedCourseCodes.length}.</Alert> : context.exitExams.some(request => request.courseCode === context.failedCourseCodes[0] && request.term === context.terms[0]?.id && ["pending", "approved"].includes(request.status)) ? <Alert tone="info">A pending or approved exit-exam request already covers this course.</Alert> : <>
        <p className="text-sm font-medium">Failed course: {context.failedCourseCodes[0]}</p>
        <p className="text-sm text-muted">Published placements: {context.courses.find(course => course.code === context.failedCourseCodes[0])?.availableTerms.map(id => {
          const term = context.terms.find(term => term.id === id); return term ? `${term.season} ${term.academicYear}` : "";
        }).join(", ") || "None in the next three seasons"}</p>
        <TextField label="Explain why this course cannot be repeated before graduation" helperText="If an offering exists, explain why no valid placement remains. The Coordinator will assess your explanation." required maxLength={2000} value={reason} disabled={busy} onChange={event => setReason(event.target.value)} />
        <CreateSomethingButton type="submit" showIcon={false} disabled={busy || !reason.trim()} aria-live="polite">{label("request", "Submit exit-exam request")}</CreateSomethingButton>
      </>}
    </form>}
  </>;
  return <PageShell>
    <PageHeader kicker="Graduation" title={mode === "student" ? "My exit-exam requests" : requestsOnly ? "Active exit-exam requests" : "Exit-exam requests"}
      description={mode === "advisor" ? requestsOnly ? "Track your exit-exam requests and Coordinator responses." : "Request an exit exam for the single remaining failed course that cannot be repeated before graduation." : mode === "coordinator" ? "Assess why the failed course cannot be placed in the next three seasons, then record your decision and response." : "View the status and Coordinator response for requests submitted for you."}
      actions={mode === "advisor" ? <Link className={secondaryButtonClasses({ size: "sm" })} href={requestsOnly ? "/advisor/exit-exams" : "/advisor/exit-exams/requests"}>{requestsOnly ? "Request an exit exam" : "Active requests"}</Link> : undefined} />
    <div className="space-y-section py-section">
      {error && <Alert tone="error"><p>{error}</p><SecondaryButton size="sm" className="mt-3" onClick={() => setRefresh(value => value + 1)}>Retry</SecondaryButton></Alert>}
      {message && <Alert tone="success">{message}</Alert>}
      {showRequestForm && <section className="space-y-4" aria-labelledby="new-exit-heading"><SectionHeading id="new-exit-heading" title="Request an exit exam" />
        <SearchField label="Search eligible students" placeholder="Student ID, name or GUC email" maxLength={100} value={studentId} disabled={busy} onChange={event => {
          setStudentId(event.target.value); setContext(null); setSelectedStudent(""); setReason(""); setCandidatePage(1); setCandidates(null); setCandidateError(""); setEligibilityError(""); setPage(1); setData(null);
        }} />
        {candidateError && <Alert tone="error"><p>{candidateError}</p><SecondaryButton size="sm" className="mt-3" onClick={() => setRefresh(value => value + 1)}>Retry eligible students</SecondaryButton></Alert>}
        {!candidates && !candidateError && <p className="text-sm text-muted" role="status">Loading eligible students…</p>}
        {candidates && <section className="space-y-4" aria-label="Eligible students">
          <p className="text-sm text-muted" role="status">{candidates.total} eligible {candidates.total === 1 ? "student" : "students"}</p>
          {!candidates.entries.length ? <EmptyState>No eligible students match your search. Students need one remaining failed course and no pending or approved request for it in this planning window.</EmptyState> : <ul className="space-y-3">{candidates.entries.map(student => <li key={student.studentId} className="rounded-md border border-hairline bg-canvas">
            <button type="button" className="block w-full space-y-1 rounded-md p-4 text-left text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-info-border disabled:cursor-not-allowed disabled:text-muted" disabled={busy} aria-expanded={selectedStudent === student.studentId} aria-controls={`exit-student-${student.studentId}`} onClick={() => { setSelectedStudent(selectedStudent === student.studentId ? "" : student.studentId); setContext(null); setReason(""); setError(""); setEligibilityError(""); }}>
              <span className="block text-title-md">{student.fullName} · {student.studentId}</span>
              <span className="block break-words text-sm text-muted">{student.email}{student.major ? ` · ${student.major}` : ""}</span>
              <span className="block text-sm">Request exit exam · {student.courseCode}</span>
            </button>
            <div id={`exit-student-${student.studentId}`} hidden={selectedStudent !== student.studentId} className="space-y-4 border-t border-hairline p-4" role="region" aria-label={`Exit-exam details for ${student.fullName}`}>{selectedStudent === student.studentId ? requestDetails : null}</div>
          </li>)}</ul>}
          {candidates.totalPages > 1 && <nav className="flex flex-wrap items-center justify-between gap-4" aria-label="Eligible student pages">
            <SecondaryButton size="sm" disabled={candidatePage <= 1 || busy} onClick={() => { setCandidatePage(candidatePage - 1); setCandidates(null); setSelectedStudent(""); setContext(null); }}>Previous students</SecondaryButton>
            <span className="text-sm text-muted">Page {candidatePage} of {candidates.totalPages}</span>
            <SecondaryButton size="sm" disabled={candidatePage >= candidates.totalPages || busy} onClick={() => { setCandidatePage(candidatePage + 1); setCandidates(null); setSelectedStudent(""); setContext(null); }}>Next students</SecondaryButton>
          </nav>}
        </section>}
        {selectedStudent && candidates && !candidates.entries.some(student => student.studentId === selectedStudent) && <div className="space-y-4 rounded-md border border-hairline p-4">{requestDetails}</div>}
        {!context && feedback?.action === "request" && feedback.phase === "success" && <SecondaryButton disabled aria-live="polite">Submitted</SecondaryButton>}
      </section>}
      {showRequests && <>{mode !== "student" && <section className="space-y-4 rounded-md border border-hairline bg-surface-soft p-4" aria-label="Search and filter exit-exam requests">
        <SearchField label="Search students" placeholder="Student ID, name or GUC email" maxLength={100} value={studentId} onChange={event => { setStudentId(event.target.value); setPage(1); setData(null); setError(""); }}
          action={<FilterMenu
            columns={mode === "coordinator" ? 2 : 1}
            activeCount={[status, mode === "coordinator" ? advisorName : ""].filter(Boolean).length}
            onClear={() => { setStatus(""); setAdvisorName(""); setPage(1); setData(null); setError(""); }}
          >
            {mode === "coordinator" && <TextField label="Advisor name" placeholder="Any part of the Advisor's name" maxLength={100} value={advisorName} onChange={event => { setAdvisorName(event.target.value); setPage(1); setData(null); setError(""); }} />}
            <DropDown label="Request status" value={status} onChange={event => { setStatus(event.target.value); setPage(1); setData(null); }} options={[{ value: "", label: "All statuses" }, ...Object.entries(EXIT_EXAM_LABELS).map(([value, label]) => ({ value, label }))]} />
          </FilterMenu>} />
      </section>}
      {!data && !error && <Alert>Loading exit-exam requests…</Alert>}
      {data && <section id="exit-exam-requests" className="scroll-mt-40 space-y-4" aria-label="Exit-exam results">{mode !== "student" && <p className="text-sm text-muted" role="status">{data.total} requests</p>}
        {!data.entries.length ? <EmptyState>No exit-exam requests match this view.</EmptyState> : <ul className="space-y-4">{data.entries.map(request => <li key={request.id}><ExitExamCard request={request} coordinator={mode === "coordinator"} onDecision={() => setRefresh(value => value + 1)} /></li>)}</ul>}
        {data.totalPages > 1 && <nav className="flex flex-wrap items-center justify-between gap-4 border-t border-hairline pt-4" aria-label="Exit-exam pages">
          <SecondaryButton size="sm" disabled={page <= 1} onClick={() => { setPage(page - 1); setData(null); }}>Previous</SecondaryButton>
          <span className="text-sm text-muted">Page {page} of {data.totalPages}</span><SecondaryButton size="sm" disabled={page >= data.totalPages} onClick={() => { setPage(page + 1); setData(null); }}>Next</SecondaryButton>
        </nav>}
      </section>}
      </>}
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
