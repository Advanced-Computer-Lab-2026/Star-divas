"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ADVISING_REASONS, MAJORS, SCHEDULE_STATUSES } from "@/constants";
import { TextField } from "@/components/ui/textField";
import { CreateSomethingButton } from "@/components/ui/createSomethingButton";
import { AdvisorSelect, advisorRequest, displayLabel, secondaryButton } from "./advisorUi";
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
  return <main className="mx-auto w-full max-w-7xl px-md py-section text-ink md:px-lg">
    <div className="mb-lg flex flex-wrap items-center justify-between gap-md border-b border-hairline pb-md">
      <Link href="/" className="font-medium">GUC advising</Link>
      <nav aria-label="Advising" className="flex gap-lg text-sm">
        <Link href="/advisor/students" className="text-link">Advising students</Link>
        {coordinator && <Link href="/coordinator/advisors" className="text-link">Advisor management</Link>}
      </nav>
    </div>
    <header className="mb-lg rounded-lg bg-surface-dark px-lg py-lg text-on-dark">
      <p className="mb-xs text-sm">{coordinator ? "Coordinator workspace" : "Advisor workspace"}</p>
      <h1 className="text-3xl font-medium">{coordinator ? "Manage advisors" : "Advising students"}</h1>
      <p className="mt-xs text-sm">{coordinator ? "Manage advisor membership and assign the right advisor to each student." : "Find any advising student and review their academic and advising details."}</p>
      {options && <p className="mt-md text-sm">Local demo using {options.actor.fullName} · {options.actor.email}</p>}
    </header>

    {options?.demoMode && <p role="status" className="mb-lg rounded-md bg-signature-cream p-md text-sm">
      Local-only demo data: changes stay in this development server&apos;s memory, reset when it restarts, and never reach MongoDB or send email.
    </p>}
    {error && <div role="alert" className="mb-lg rounded-md bg-signature-cream p-md text-body">{error}</div>}

    {coordinator && <section className="mb-lg rounded-lg border border-hairline bg-surface-soft p-lg" aria-labelledby="membership-heading">
      <h2 id="membership-heading" className="text-xl font-medium">Add or remove an advisor</h2>
      <p className="mt-xs text-sm text-muted">Enter an existing advisor&apos;s GUC staff email and find them before adding or removing them. Previous advising activity stays preserved.</p>
      <form onSubmit={lookupAdvisor} className="mt-md flex flex-col items-end gap-md sm:flex-row">
        <TextField label="Advisor GUC email" type="email" placeholder="name@guc.edu.eg" required value={email} disabled={busy}
          onChange={event => { lookupVersion.current += 1; setEmail(event.target.value); setLookup(null); setMessage(""); }} />
        <button className={`${secondaryButton} shrink-0`} disabled={busy || !canManage}>Find advisor</button>
        <CreateSomethingButton label={lookup?.inAdvisingSystem ? "Remove advisor" : "Add advisor"}
          isLoading={busy && !!lookup} disabled={!canManage || !lookup || busy}
          onClick={changeMembership} />
      </form>
      {lookup && <div className="mt-md flex flex-wrap items-center justify-between gap-md rounded-md bg-canvas p-md">
        <div><p className="font-medium">{lookup.fullName}</p><p className="text-sm text-muted">{lookup.email}</p>
          <p className="mt-xs text-sm">{lookup.inAdvisingSystem ? "In advising system" : "Outside advising system"} · {displayLabel(lookup.accountStatus)} account</p></div>
      </div>}
      {canManage && !options.demoMode && !options.emailConfigured && <p className="mt-md text-sm text-signature-coral">Email delivery is not configured. Membership changes will queue notification emails for later delivery.</p>}
      {actionError && <p role="alert" className="mt-md text-sm text-signature-coral">{actionError}</p>}
      {emailError && <p role="alert" className="mt-md text-sm text-signature-coral">Notification email status could not be loaded: {emailError}</p>}
      {message && <p role="status" className="mt-md text-sm text-success">{message}</p>}
      {canManage && <div className="mt-lg">
        <h3 className="font-medium">Advisor directory</h3>
        {options.advisors.length === 0 ? <p className="mt-xs text-sm text-muted">No advisors found.</p> : <ul className="mt-sm divide-y divide-hairline">
          {options.advisors.map(advisor => <li key={advisor._id} className="flex flex-wrap justify-between gap-xs py-sm text-sm">
            <span>{advisor.fullName} <span className="text-muted">· {advisor.email}</span></span>
            <span>{advisor.inAdvisingSystem ? "In advising system" : "Removed / not added"}</span>
          </li>)}
        </ul>}
      </div>}
      {emails.length > 0 && <div className="mt-lg">
        <h3 className="font-medium">Recent notification emails</h3>
        <ul className="mt-sm divide-y divide-hairline">{emails.map(event => <li key={event._id} className="flex flex-wrap items-center justify-between gap-sm py-sm text-sm">
          <div><p>{event.recipientEmail} · {event.added ? "Added" : "Removed"} · {event.status === "sent" ? "Accepted for delivery" : displayLabel(event.status)}</p>
            {event.lastError && <p className="mt-xs text-signature-coral">{event.lastError}</p>}</div>
          {event.status !== "sent" && <button type="button" className={secondaryButton} disabled={busy} onClick={() => retryEmail(event._id)}>Retry email</button>}
        </li>)}</ul>
      </div>}
    </section>}

    <section aria-labelledby="students-heading">
      <div className="mb-md flex flex-wrap items-center justify-between gap-sm">
        <div><h2 id="students-heading" className="text-xl font-medium">Advising students</h2>
          <p className="mt-xs text-sm text-muted">All advising students, including those assigned to other advisors.</p></div>
        {directory && <span className="rounded-md bg-signature-mint px-md py-xs text-sm">{directory.total} students</span>}
      </div>
      <form onSubmit={applyFilters} className="mb-lg rounded-lg border border-hairline p-lg">
        <TextField label="Search students" placeholder="Student ID, full name or GUC email" value={filters.search}
          onChange={event => setFilters({ ...filters, search: event.target.value })} />
        <div className="mt-md grid gap-md sm:grid-cols-2 lg:grid-cols-3">
          <AdvisorSelect label="Advisor" value={filters.advisorId} onChange={event => setFilters({ ...filters, advisorId: event.target.value })}>
            <option value="">All advisors</option>
            {options?.actor.role === "advisor" && <option value={options.actor._id}>My assigned students</option>}
            {options?.advisors.filter(advisor => advisor._id !== (options.actor.role === "advisor" ? options.actor._id : "")).map(advisor => <option key={advisor._id} value={advisor._id}>{advisor.fullName}{advisor.inAdvisingSystem ? "" : " (removed)"}</option>)}
          </AdvisorSelect>
          <AdvisorSelect label="Major" value={filters.major} onChange={event => setFilters({ ...filters, major: event.target.value })}>
            <option value="">All majors</option>{MAJORS.map(major => <option key={major}>{major}</option>)}
          </AdvisorSelect>
          <AdvisorSelect label="Advising reason" value={filters.advisingReason} onChange={event => setFilters({ ...filters, advisingReason: event.target.value })}>
            <option value="">All reasons</option>{ADVISING_REASONS.map(reason => <option key={reason} value={reason}>{displayLabel(reason)}</option>)}
          </AdvisorSelect>
          <AdvisorSelect label="Academic term" value={filters.term} onChange={event => setFilters({ ...filters, term: event.target.value, scheduleStatus: "", pendingRequestType: "" })}>
            <option value="">Select a term</option>{options?.terms.map(term => <option key={term._id} value={term._id}>{term.season} {term.academicYear}</option>)}
          </AdvisorSelect>
          <AdvisorSelect label="Schedule status" value={filters.scheduleStatus} disabled={!filters.term} onChange={event => setFilters({ ...filters, scheduleStatus: event.target.value })}>
            <option value="">All schedule statuses</option>{SCHEDULE_STATUSES.map(status => <option key={status} value={status}>{displayLabel(status)}</option>)}
          </AdvisorSelect>
          <AdvisorSelect label="Pending request" value={filters.pendingRequestType} disabled={!filters.term} onChange={event => setFilters({ ...filters, pendingRequestType: event.target.value })}>
            <option value="">All request types</option><option value="slotChange">Slot change</option><option value="mandatoryCourseRemoval">Mandatory course removal</option><option value="extraHours">Extra credit hours</option><option value="exitExam">Exit exam</option><option value="graduationPlan">Graduation plan review</option>
          </AdvisorSelect>
        </div>
        <div className="mt-md flex flex-wrap gap-sm">
          <CreateSomethingButton label="Search and apply filters" showIcon={false} type="submit" disabled={!options || loading} />
          <button type="button" className={secondaryButton} onClick={() => {
            setFilters(initialFilters); setQuery(""); setPage(1); setLoading(true); setRefresh(value => value + 1);
          }} disabled={!options || loading}>Clear filters</button>
        </div>
      </form>
      <div aria-live="polite" aria-busy={loading}>
        {loading && <p className="py-lg text-muted">Loading students…</p>}
        {!loading && !error && directory?.students.length === 0 && <div className="rounded-lg bg-signature-cream p-lg">No advising students match these filters.</div>}
        {!loading && !error && !!directory?.students.length && <div className="overflow-x-auto rounded-lg border border-hairline">
          <table className="w-full text-left text-sm"><caption className="sr-only">Advising student results</caption>
            <thead className="bg-surface-soft"><tr>{["Student", "Major / semester", "Assigned advisor", "Workflow status", "Blocking step", "Last update", "Details"].map(heading => <th scope="col" key={heading} className="whitespace-nowrap px-md py-sm font-medium">{heading}</th>)}</tr></thead>
            <tbody className="divide-y divide-hairline">{directory.students.map(student => <tr key={student._id}>
              <td className="px-md py-md"><p className="font-medium">{student.fullName}</p><p className="mt-xxs text-muted">{student.studentId}</p><p className="mt-xxs text-muted">{student.email}</p></td>
              <td className="px-md py-md">{student.major || "Undeclared"} / {student.currentSemester ?? "—"}</td>
              <td className="px-md py-md">{student.assignedAdvisorId?.fullName || "Unassigned"}{student.assignedAdvisorId && !student.assignedAdvisorId.inAdvisingSystem && <p className="mt-xxs text-signature-coral">Advisor removed — reassign</p>}</td>
              <td className="px-md py-md">{displayLabel(student.workflowStatus)}</td>
              <td className="px-md py-md">{displayLabel(student.blockingStep)}</td>
              <td className="px-md py-md">{student.workflowUpdatedAt ? new Date(student.workflowUpdatedAt).toLocaleString("en-GB", { timeZone: "Africa/Cairo" }) : "—"}</td>
              <td className="px-md py-md"><Link className="whitespace-nowrap text-link underline" href={`/advisor/students/${encodeURIComponent(student.studentId)}${coordinator ? "?workspace=coordinator" : ""}`}>Open student<span className="sr-only"> {student.fullName}</span></Link></td>
            </tr>)}</tbody>
          </table>
        </div>}
      </div>
      {directory && !error && <div className="mt-md flex items-center justify-between gap-md">
        <button className={secondaryButton} disabled={page <= 1 || loading} onClick={() => { setLoading(true); setPage(page - 1); }}>Previous</button>
        <p className="text-sm text-muted">Page {page} of {Math.max(1, Math.ceil(directory.total / directory.pageSize))}</p>
        <button className={secondaryButton} disabled={page * directory.pageSize >= directory.total || loading} onClick={() => { setLoading(true); setPage(page + 1); }}>Next</button>
      </div>}
    </section>
  </main>;
}
