"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ADVISING_REASONS, MAJORS, SCHEDULE_STATUSES } from "@/constants";
import PageHeader from "@/components/shared/pageHeader";
import PageShell from "@/components/shared/pageShell";
import SectionHeading from "@/components/shared/sectionHeading";
import WorkflowStatusBadge from "@/components/shared/workflowStatusBadge";
import Alert from "@/components/ui/alert";
import { CreateSomethingButton } from "@/components/ui/createSomethingButton";
import DropDown from "@/components/ui/dropDown";
import EmptyState from "@/components/ui/emptyState";
import SecondaryButton from "@/components/ui/secondaryButton";
import StatusBadge from "@/components/ui/statusBadge";
import { TextField } from "@/components/ui/textField";
import { advisorRequest, displayLabel, formatCairoDateTime } from "./advisorUi";
import type { AdvisorActor, AdvisorSummary, AdvisorTerm, AdvisingStudentPage } from "@/types/advisor.types";

interface Options { actor: AdvisorActor; advisors: AdvisorSummary[]; terms: AdvisorTerm[]; emailConfigured: boolean; demoMode?: boolean }
interface EmailEvent { _id: string; recipientEmail: string; added: boolean; status: string; lastError: string | null; createdAt: string }
const initialFilters = { search: "", advisorId: "", major: "", advisingReason: "", term: "", scheduleStatus: "", pendingRequestType: "" };

export function AdvisorWorkspace({ coordinator = false }: { coordinator?: boolean }) {
  const [options, setOptions] = useState<Options | null>(null);
  const [filters, setFilters] = useState(initialFilters);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [directory, setDirectory] = useState<AdvisingStudentPage | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [email, setEmail] = useState("");
  const [lookup, setLookup] = useState<AdvisorSummary | null>(null);
  const [actionError, setActionError] = useState("");
  const [message, setMessage] = useState("");
  const [emailError, setEmailError] = useState("");
  const [busy, setBusy] = useState(false);
  const [emails, setEmails] = useState<EmailEvent[]>([]);
  const lookupVersion = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      advisorRequest<Options>("/api/advisors", { signal: controller.signal }),
      advisorRequest<AdvisingStudentPage>(`/api/advising-students?${query}&page=${page}`, { signal: controller.signal }),
    ]).then(([nextOptions, students]) => {
      setOptions(nextOptions); setDirectory(students); setError(""); setLoading(false);
    }).catch(reason => {
      if (!controller.signal.aborted) { setError(reason.message); setLoading(false); }
    });
    return () => controller.abort();
  }, [query, page, refresh]);

  useEffect(() => {
    if (!coordinator || options?.actor.role !== "coordinator") return;
    const controller = new AbortController();
    advisorRequest<EmailEvent[]>("/api/advisors/emails", { signal: controller.signal })
      .then(events => { setEmails(events); setEmailError(""); })
      .catch(reason => { if (!controller.signal.aborted) setEmailError(reason instanceof Error ? reason.message : "Unable to load notification emails"); });
    return () => controller.abort();
  }, [coordinator, options?.actor.role, refresh]);

  function applyFilters(event: FormEvent) {
    event.preventDefault();
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
    setLoading(true); setPage(1); setQuery(params.toString()); setRefresh(value => value + 1);
  }

  async function lookupAdvisor(event: FormEvent) {
    event.preventDefault();
    const version = ++lookupVersion.current;
    setBusy(true); setActionError(""); setMessage(""); setLookup(null);
    try {
      const advisor = await advisorRequest<AdvisorSummary>(`/api/advisors?email=${encodeURIComponent(email)}`);
      if (version === lookupVersion.current) setLookup(advisor);
    } catch (reason) {
      if (version === lookupVersion.current) setActionError(reason instanceof Error ? reason.message : "Advisor lookup failed");
    } finally { setBusy(false); }
  }

  async function changeMembership() {
    if (!lookup) return;
    setBusy(true); setActionError(""); setMessage("");
    try {
      const result = await advisorRequest<{ advisor: AdvisorSummary; emailStatus: string }>("/api/advisors", {
        method: "PATCH", body: JSON.stringify({ email: lookup.email, inAdvisingSystem: !lookup.inAdvisingSystem }),
      });
      setLookup(result.advisor);
      setMessage(`Advisor ${result.advisor.inAdvisingSystem ? "added" : "removed"}. ${result.emailStatus === "sent" ? "Notification email accepted for delivery." : "Notification email is pending. Retry it below."}`);
      setRefresh(value => value + 1);
    } catch (reason) { setActionError(reason instanceof Error ? reason.message : "Membership update failed"); }
    finally { setBusy(false); }
  }

  async function retryEmail(id: string) {
    setBusy(true); setActionError("");
    try {
      const result = await advisorRequest<{ status: string }>(`/api/advisors/emails/${id}`, { method: "POST", body: "{}" });
      setMessage(result.status === "sent" ? "Notification email accepted for delivery." : "Email is pending or already being processed.");
      setRefresh(value => value + 1);
    } catch (reason) { setActionError(reason instanceof Error ? reason.message : "Email retry failed"); }
    finally { setBusy(false); }
  }

  const canManage = coordinator && options?.actor.role === "coordinator";
  const workspaceLinks = [
    { href: "/advisor/students", label: "Advising students", active: !coordinator },
    ...(coordinator ? [{ href: "/coordinator/advisors", label: "Advisor management", active: true }] : []),
  ];
  return <PageShell>
    <PageHeader
      kicker={coordinator ? "Coordinator workspace" : "Advisor workspace"}
      title={coordinator ? "Manage advisors" : "Advising students"}
      description={coordinator ? "Manage advisor membership and assign the right advisor to each student." : "Find any advising student and review their academic and advising details."}
      meta={<>
        <nav aria-label="Advising workspace" className="flex flex-wrap gap-6">
          {workspaceLinks.map(link => <Link key={link.href} href={link.href} aria-current={link.active ? "page" : undefined}
            className={link.active ? "font-medium text-ink" : "text-muted active:text-ink"}>{link.label}</Link>)}
        </nav>
        {options && <p>Local demo using {options.actor.fullName} · {options.actor.email}</p>}
      </>}
    />

    <div className="space-y-section py-section">
    {(options?.demoMode || error) && <div className="space-y-3">
      {options?.demoMode && <Alert tone="info">
        Local-only demo data: changes stay in this development server&apos;s memory, reset when it restarts, and never reach MongoDB or send email.
      </Alert>}
      {error && <Alert tone="error">{error}</Alert>}
    </div>}

    {coordinator && <section className="space-y-4" aria-labelledby="membership-heading">
      <SectionHeading id="membership-heading" title="Add or remove an advisor"
        description="Enter an existing advisor's GUC staff email and find them before adding or removing them. Previous advising activity stays preserved." />
      <div className="rounded-md border border-hairline bg-surface-soft p-6">
        <form onSubmit={lookupAdvisor}>
          <TextField label="Advisor GUC email" type="email" placeholder="name@guc.edu.eg" required value={email} disabled={busy}
            onChange={event => { lookupVersion.current += 1; setEmail(event.target.value); setLookup(null); setMessage(""); }} />
          <div className="mt-4 flex flex-wrap gap-2">
            <SecondaryButton type="submit" disabled={busy || !canManage}>Find advisor</SecondaryButton>
            <CreateSomethingButton label={lookup?.inAdvisingSystem ? "Remove advisor" : "Add advisor"} showIcon={false}
              isLoading={busy && !!lookup} disabled={!canManage || !lookup || busy}
              onClick={changeMembership} />
          </div>
        </form>
        {lookup && <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-md border border-hairline bg-canvas p-4">
          <div>
            <p className="text-base font-medium text-ink">{lookup.fullName}</p>
            <p className="mt-1 text-sm text-muted">{lookup.email} · {displayLabel(lookup.accountStatus)} account</p>
          </div>
          <StatusBadge tone={lookup.inAdvisingSystem ? "success" : "neutral"} dot>
            {lookup.inAdvisingSystem ? "In advising system" : "Outside advising system"}
          </StatusBadge>
        </div>}
        <div className="mt-4 space-y-3 empty:hidden">
          {canManage && !options.demoMode && !options.emailConfigured && <Alert tone="info">Email delivery is not configured. Membership changes will queue notification emails for later delivery.</Alert>}
          {actionError && <Alert tone="error">{actionError}</Alert>}
          {emailError && <Alert tone="error">Notification email status could not be loaded: {emailError}</Alert>}
          {message && <Alert tone="success">{message}</Alert>}
        </div>
        {canManage && <div className="mt-6 border-t border-hairline pt-6">
          <h3 className="text-base font-medium text-ink">Advisor directory</h3>
          {options.advisors.length === 0 ? <p className="mt-2 text-sm text-muted">No advisors found.</p> : <ul className="mt-3 divide-y divide-hairline">
            {options.advisors.map(advisor => <li key={advisor._id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
              <span className="text-ink">{advisor.fullName} <span className="text-muted">· {advisor.email}</span></span>
              <StatusBadge tone={advisor.inAdvisingSystem ? "success" : "neutral"}>
                {advisor.inAdvisingSystem ? "In advising system" : "Removed / not added"}
              </StatusBadge>
            </li>)}
          </ul>}
        </div>}
        {emails.length > 0 && <div className="mt-6 border-t border-hairline pt-6">
          <h3 className="text-base font-medium text-ink">Recent notification emails</h3>
          <ul className="mt-3 divide-y divide-hairline">{emails.map(event => <li key={event._id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
            <div>
              <p className="text-ink">{event.recipientEmail} · {event.added ? "Added" : "Removed"} · {event.status === "sent" ? "Accepted for delivery" : displayLabel(event.status)}</p>
              {event.lastError && <p className="mt-1 text-error">{event.lastError}</p>}
            </div>
            {event.status !== "sent" && <SecondaryButton size="sm" disabled={busy} onClick={() => retryEmail(event._id)}>Retry email</SecondaryButton>}
          </li>)}</ul>
        </div>}
      </div>
    </section>}

    <section className="space-y-4" aria-labelledby="students-heading">
      <SectionHeading id="students-heading" title="Advising students" count={directory?.total}
        description="All advising students, including those assigned to other advisors." />
      <form onSubmit={applyFilters} className="rounded-md border border-hairline bg-surface-soft p-4">
        <TextField label="Search students" placeholder="Student ID, full name or GUC email" value={filters.search}
          onChange={event => setFilters({ ...filters, search: event.target.value })} />
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <DropDown label="Advisor" value={filters.advisorId} onChange={event => setFilters({ ...filters, advisorId: event.target.value })}>
            <option value="">All advisors</option>
            {options?.actor.role === "advisor" && <option value={options.actor._id}>My assigned students</option>}
            {options?.advisors.filter(advisor => advisor._id !== (options.actor.role === "advisor" ? options.actor._id : "")).map(advisor => <option key={advisor._id} value={advisor._id}>{`${advisor.fullName}${advisor.inAdvisingSystem ? "" : " (removed)"}`}</option>)}
          </DropDown>
          <DropDown label="Major" value={filters.major} onChange={event => setFilters({ ...filters, major: event.target.value })}>
            <option value="">All majors</option>{MAJORS.map(major => <option key={major} value={major}>{major}</option>)}
          </DropDown>
          <DropDown label="Advising reason" value={filters.advisingReason} onChange={event => setFilters({ ...filters, advisingReason: event.target.value })}>
            <option value="">All reasons</option>{ADVISING_REASONS.map(reason => <option key={reason} value={reason}>{displayLabel(reason)}</option>)}
          </DropDown>
          <DropDown label="Academic term" value={filters.term} onChange={event => setFilters({ ...filters, term: event.target.value, scheduleStatus: "", pendingRequestType: "" })}>
            <option value="">Select a term</option>{options?.terms.map(term => <option key={term._id} value={term._id}>{`${term.season} ${term.academicYear}`}</option>)}
          </DropDown>
          <DropDown label="Schedule status" value={filters.scheduleStatus} disabled={!filters.term} helperText={filters.term ? undefined : "Select a term first"} onChange={event => setFilters({ ...filters, scheduleStatus: event.target.value })}>
            <option value="">All schedule statuses</option>{SCHEDULE_STATUSES.map(status => <option key={status} value={status}>{displayLabel(status)}</option>)}
          </DropDown>
          <DropDown label="Pending request" value={filters.pendingRequestType} disabled={!filters.term} helperText={filters.term ? undefined : "Select a term first"} onChange={event => setFilters({ ...filters, pendingRequestType: event.target.value })}>
            <option value="">All request types</option><option value="slotChange">Slot change</option><option value="mandatoryCourseRemoval">Mandatory course removal</option><option value="extraHours">Extra credit hours</option><option value="exitExam">Exit exam</option><option value="graduationPlan">Graduation plan review</option>
          </DropDown>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <SecondaryButton type="submit" disabled={!options || loading}>Apply filters</SecondaryButton>
          <SecondaryButton onClick={() => {
            setFilters(initialFilters); setQuery(""); setPage(1); setLoading(true); setRefresh(value => value + 1);
          }} disabled={!options || loading}>Clear filters</SecondaryButton>
        </div>
      </form>
      <div aria-live="polite" aria-busy={loading}>
        {loading && <Alert>Loading students…</Alert>}
        {!loading && !error && directory?.students.length === 0 && <EmptyState>No advising students match these filters.</EmptyState>}
        {!loading && !error && !!directory?.students.length && <div className="overflow-x-auto rounded-md border border-hairline">
          <table className="w-full min-w-[960px] border-collapse text-left text-sm"><caption className="sr-only">Advising student results</caption>
            <thead className="bg-surface-soft text-muted"><tr>{["Student", "Major / semester", "Assigned advisor", "Workflow status", "Blocking step", "Last update", "Details"].map(heading => <th scope="col" key={heading} className="whitespace-nowrap px-4 py-3 font-medium">{heading}</th>)}</tr></thead>
            <tbody className="divide-y divide-hairline">{directory.students.map(student => <tr key={student._id} className="align-top">
              <td className="px-4 py-3"><p className="font-medium text-ink">{student.fullName}</p><p className="mt-1 text-muted">{student.studentId}</p><p className="mt-1 text-muted">{student.email}</p></td>
              <td className="px-4 py-3 text-body">{student.major || "Undeclared"} / {student.currentSemester ?? "—"}</td>
              <td className="px-4 py-3 text-body">{student.assignedAdvisorId?.fullName || "Unassigned"}{student.assignedAdvisorId && !student.assignedAdvisorId.inAdvisingSystem && <div className="mt-2"><StatusBadge tone="error">Advisor removed — reassign</StatusBadge></div>}</td>
              <td className="px-4 py-3"><WorkflowStatusBadge status={student.workflowStatus} /></td>
              <td className="px-4 py-3 text-body">{displayLabel(student.blockingStep)}</td>
              <td className="px-4 py-3 text-body">{student.workflowUpdatedAt ? formatCairoDateTime(student.workflowUpdatedAt) : "—"}</td>
              <td className="px-4 py-3"><Link className="whitespace-nowrap font-medium text-link active:text-link-active" href={`/advisor/students/${encodeURIComponent(student.studentId)}${coordinator ? "?workspace=coordinator" : ""}`}>Open student<span className="sr-only"> {student.fullName}</span></Link></td>
            </tr>)}</tbody>
          </table>
        </div>}
      </div>
      {directory && !error && <nav aria-label="Student pages" className="flex items-center justify-between gap-4 border-t border-hairline pt-4">
        <SecondaryButton disabled={page <= 1 || loading} onClick={() => { setLoading(true); setPage(page - 1); }}>Previous</SecondaryButton>
        <p className="text-sm text-muted">Page {page} of {Math.max(1, Math.ceil(directory.total / directory.pageSize))}</p>
        <SecondaryButton disabled={page * directory.pageSize >= directory.total || loading} onClick={() => { setLoading(true); setPage(page + 1); }}>Next</SecondaryButton>
      </nav>}
    </section>
    </div>
  </PageShell>;
}
