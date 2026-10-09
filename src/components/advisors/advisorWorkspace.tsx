"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ADVISING_REASONS, MAJORS, SCHEDULE_STATUSES } from "@/constants";
import PageHeader from "@/components/shared/pageHeader";
import PageShell from "@/components/shared/pageShell";
import SectionHeading from "@/components/shared/sectionHeading";
import WorkflowStatusBadge from "@/components/shared/workflowStatusBadge";
import Alert from "@/components/ui/alert";
import DropDown from "@/components/ui/dropDown";
import EmptyState from "@/components/ui/emptyState";
import SecondaryButton from "@/components/ui/secondaryButton";
import StatusBadge from "@/components/ui/statusBadge";
import { TextField } from "@/components/ui/textField";
import { formatCairoDateTime, humanizeLabel } from "@/utils/format.utils";
import { advisorRequest } from "./advisorUi";
import MembershipNotifications from "./membershipNotifications";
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
  const [actionError, setActionError] = useState("");
  const [message, setMessage] = useState("");
  const [emailError, setEmailError] = useState("");
  const [busy, setBusy] = useState(false);
  const [emails, setEmails] = useState<EmailEvent[]>([]);
  const [showAllMembershipNotifications, setShowAllMembershipNotifications] = useState(false);
  const [showAllAdvisors, setShowAllAdvisors] = useState(false);
  const [membershipFeedback, setMembershipFeedback] = useState("");
  const [membershipAdvisorId, setMembershipAdvisorId] = useState<string | null>(null);

  useEffect(() => {
    if (!membershipFeedback) return;
    const timer = setTimeout(() => setMembershipFeedback(""), 2500);
    return () => clearTimeout(timer);
  }, [membershipFeedback]);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      advisorRequest<Options>("/api/advisors", { signal: controller.signal }),
      advisorRequest<AdvisingStudentPage>(`/api/advising-students?${query}&page=${page}`, { signal: controller.signal }),
    ]).then(([nextOptions, students]) => {
      if (controller.signal.aborted) return;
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

  function updateFilters(nextFilters: typeof initialFilters) {
    setFilters(nextFilters);
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(nextFilters)) if (value) params.set(key, value);
    setLoading(true); setPage(1); setQuery(params.toString()); setRefresh(value => value + 1);
  }

  async function changeMembership(advisor: AdvisorSummary) {
    if (!advisor || busy) return;
    setBusy(true); setActionError(""); setMessage(""); setMembershipFeedback(""); setMembershipAdvisorId(advisor._id);
    try {
      const result = await advisorRequest<{ advisor: AdvisorSummary; emailStatus: string }>("/api/advisors", {
        method: "PATCH", body: JSON.stringify({ email: advisor.email, inAdvisingSystem: !advisor.inAdvisingSystem }),
      });
      setOptions(current => current ? { ...current, advisors: current.advisors.map(item => item._id === result.advisor._id ? result.advisor : item) } : current);
      setMembershipFeedback(result.advisor.inAdvisingSystem ? "Advisor added" : "Advisor removed");
      setMessage(`Advisor ${result.advisor.inAdvisingSystem ? "added to" : "removed from"} the advising system.`);
      setRefresh(value => value + 1);
    } catch (reason) { setActionError(reason instanceof Error ? reason.message : "Membership update failed"); }
    finally { setBusy(false); }
  }

  const canManage = coordinator && options?.actor.role === "coordinator";
  const advisorSearch = email.trim().toLowerCase();
  const matchingAdvisors = options?.advisors.filter(advisor =>
    !advisorSearch || advisor.email.toLowerCase().includes(advisorSearch) || advisor.fullName.toLowerCase().includes(advisorSearch)
  ) ?? [];
  const workspaceLinks = [
    ...(coordinator ? [
      { href: "/coordinator/students", label: "Students", active: false },
      { href: "/coordinator/advisors", label: "Advisors", active: true },
    ] : [{ href: "/advisor/students", label: "Advising students", active: true }]),
  ];
  return <PageShell>
    <PageHeader
      kicker={coordinator ? "Coordinator workspace" : "Advisor workspace"}
      title={coordinator ? "Manage advisors" : "Advising students"}
      description={coordinator ? "Manage advisor membership and assign the right advisor to each student." : "Find any advising student and review their academic and advising details."}
      meta={<>
        <nav aria-label="Advising workspace" className="flex flex-wrap gap-6">
          {workspaceLinks.map(link => <Link key={link.href} href={link.href} aria-current={link.active ? "page" : undefined}
            className={`inline-flex min-h-11 items-center rounded-sm text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info-border ${link.active ? "font-medium text-ink" : "text-muted active:text-ink"}`}>{link.label}</Link>)}
        </nav>
        {options?.demoMode && <p>Local demo using {options.actor.fullName} · {options.actor.email}</p>}
      </>}
    />

    <div className="space-y-section py-section">
    {!coordinator && <MembershipNotifications />}
    {(options?.demoMode || error) && <div className="space-y-3">
      {options?.demoMode && <Alert tone="info">
        Local-only demo data: changes stay in this development server&apos;s memory, reset when it restarts, and never reach MongoDB or send email.
      </Alert>}
      {error && <Alert tone="error"><div className="flex flex-wrap items-center justify-between gap-4"><span>{error}</span><SecondaryButton size="sm" onClick={() => { setLoading(true); setRefresh(value => value + 1); }}>Retry</SecondaryButton></div></Alert>}
    </div>}

    {coordinator && <section className="space-y-4" aria-labelledby="membership-heading">
      <SectionHeading id="membership-heading" title="Add or remove an advisor"
        description="Search by any part of an advisor's name or GUC email, then add or remove them beside the matching result. Previous advising activity stays preserved." />
      <div className="rounded-md border border-hairline bg-surface-soft p-6">
        <form onSubmit={event => event.preventDefault()}>
          <TextField label="Search advisors" placeholder="Advisor name or GUC email" value={email} disabled={busy}
            helperText="Matches appear as you type. Clear the search to see all advisors."
            onChange={event => { setEmail(event.target.value); setShowAllAdvisors(false); setActionError(""); setMessage(""); setMembershipFeedback(""); }} />
        </form>
        <div className="mt-4 space-y-3 empty:hidden">
          {actionError && <Alert tone="error">{actionError}</Alert>}
          {emailError && <Alert tone="error">Notification email status could not be loaded: {emailError}</Alert>}
          {message && <Alert tone="success">{message}</Alert>}
        </div>
        {canManage && <div className="mt-6 border-t border-hairline pt-6">
          <h3 className="text-base font-medium text-ink">{advisorSearch ? "Matching advisors" : "Advisor directory"}</h3>
          <div aria-live="polite" className="mt-3">
          {matchingAdvisors.length === 0 ? <EmptyState>No advisors match your search.</EmptyState> : <ul id="advisor-directory-list" className="divide-y divide-hairline">
            {(showAllAdvisors ? matchingAdvisors : matchingAdvisors.slice(0, 3)).map(advisor => <li key={advisor._id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
              <div>
                <p className="text-base font-medium text-ink">{advisor.fullName}</p>
                <p className="mt-1 text-sm text-muted">{advisor.email}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2" aria-live="polite">
                <StatusBadge tone={advisor.inAdvisingSystem ? "success" : "neutral"} className="whitespace-nowrap">
                  {advisor.inAdvisingSystem ? "In advising system" : "Removed / not added"}
                </StatusBadge>
                <SecondaryButton size="sm" className="whitespace-nowrap" tone={advisor.inAdvisingSystem ? "danger" : "default"}
                  disabled={busy || !!membershipFeedback || (!advisor.inAdvisingSystem && advisor.accountStatus !== "active")}
                  aria-label={`${advisor.inAdvisingSystem ? "Remove" : "Add"} ${advisor.fullName}`}
                  onClick={() => changeMembership(advisor)}>
                  {membershipAdvisorId === advisor._id && busy ? (advisor.inAdvisingSystem ? "Removing…" : "Adding…") :
                    membershipAdvisorId === advisor._id && membershipFeedback ? membershipFeedback : advisor.inAdvisingSystem ? "Remove advisor" : "Add advisor"}
                </SecondaryButton>
              </div>
            </li>)}
          </ul>}
          </div>
          {matchingAdvisors.length > 3 && <div className="mt-4">
            <SecondaryButton size="sm" aria-expanded={showAllAdvisors} aria-controls="advisor-directory-list" onClick={() => setShowAllAdvisors(value => !value)}>
              {showAllAdvisors ? "Show less" : `Show all advisors (${matchingAdvisors.length})`}
            </SecondaryButton>
          </div>}
        </div>}
        {emails.length > 0 && <div className="mt-6 border-t border-hairline pt-6">
          <h3 className="text-base font-medium text-ink">Recent membership notifications</h3>
          <ul id="membership-notification-list" className="mt-3 divide-y divide-hairline rounded-md border border-hairline bg-canvas">{(showAllMembershipNotifications ? emails : emails.slice(0, 3)).map(event => <li key={event._id} className="flex flex-wrap items-center justify-between gap-4 p-4 text-sm">
            <div>
              <p className="text-ink">{event.recipientEmail} · {event.added ? "Added" : "Removed"}</p>
              <p className="mt-1 text-muted"><time dateTime={event.createdAt}>{formatCairoDateTime(event.createdAt)}</time></p>
            </div>
            <span title="Sent to the advisor's profile">
              <StatusBadge tone="success" dot>Sent</StatusBadge>
            </span>
          </li>)}</ul>
          {emails.length > 3 && <div className="mt-4">
            <SecondaryButton size="sm" aria-expanded={showAllMembershipNotifications} aria-controls="membership-notification-list" onClick={() => setShowAllMembershipNotifications(value => !value)}>
              {showAllMembershipNotifications ? "Show less" : `Show all notifications (${emails.length})`}
            </SecondaryButton>
          </div>}
        </div>}
      </div>
    </section>}

    <section className="space-y-4" aria-labelledby="students-heading">
      <SectionHeading id="students-heading" title="Advising students" count={directory?.total}
        description="All advising students, including those assigned to other advisors." />
      <form onSubmit={event => event.preventDefault()} className="rounded-md border border-hairline bg-surface-soft p-4">
        <TextField label="Search students" placeholder="Student ID, full name or GUC email" value={filters.search}
          onChange={event => updateFilters({ ...filters, search: event.target.value })} />
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <DropDown label="Advisor" value={filters.advisorId} onChange={event => updateFilters({ ...filters, advisorId: event.target.value })}>
            <option value="">All advisors</option>
            {options?.actor.role === "advisor" && <option value={options.actor._id}>My assigned students</option>}
            {options?.advisors.filter(advisor => advisor._id !== (options.actor.role === "advisor" ? options.actor._id : "")).map(advisor => <option key={advisor._id} value={advisor._id}>{`${advisor.fullName}${advisor.inAdvisingSystem ? "" : " (removed)"}`}</option>)}
          </DropDown>
          <DropDown label="Major" value={filters.major} onChange={event => updateFilters({ ...filters, major: event.target.value })}>
            <option value="">All majors</option>{MAJORS.map(major => <option key={major} value={major}>{major}</option>)}
          </DropDown>
          <DropDown label="Advising reason" value={filters.advisingReason} onChange={event => updateFilters({ ...filters, advisingReason: event.target.value })}>
            <option value="">All reasons</option>{ADVISING_REASONS.map(reason => <option key={reason} value={reason}>{humanizeLabel(reason)}</option>)}
          </DropDown>
          <DropDown label="Academic term" value={filters.term} onChange={event => updateFilters({ ...filters, term: event.target.value, scheduleStatus: "", pendingRequestType: "" })}>
            <option value="">Current academic term</option>{options?.terms.map(term => <option key={term._id} value={term._id}>{`${term.season} ${term.academicYear}`}</option>)}
          </DropDown>
          <DropDown label="Schedule status" value={filters.scheduleStatus} helperText={filters.term ? undefined : "Uses the current academic term"} onChange={event => updateFilters({ ...filters, scheduleStatus: event.target.value })}>
            <option value="">All schedule statuses</option>{SCHEDULE_STATUSES.map(status => <option key={status} value={status}>{humanizeLabel(status)}</option>)}
          </DropDown>
          <DropDown label="Pending request" value={filters.pendingRequestType} helperText={filters.term ? undefined : "Uses the current academic term"} onChange={event => updateFilters({ ...filters, pendingRequestType: event.target.value })}>
            <option value="">All request types</option><option value="slotChange">Slot change</option><option value="mandatoryCourseRemoval">Mandatory course removal</option><option value="extraHours">Extra credit hours</option><option value="exitExam">Exit exam</option><option value="graduationPlan">Graduation plan review</option>
          </DropDown>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <SecondaryButton onClick={() => {
            setFilters(initialFilters); setQuery(""); setPage(1); setLoading(true); setRefresh(value => value + 1);
          }} disabled={Object.values(filters).every(value => value === "")}>Clear filters</SecondaryButton>
        </div>
      </form>
      <div aria-live="polite" aria-busy={loading}>
        {loading && <Alert>Loading students…</Alert>}
        {!loading && !error && directory?.students.length === 0 && <EmptyState>No advising students match these filters.</EmptyState>}
        {!loading && !error && !!directory?.students.length && <div className="overflow-x-auto rounded-md border border-hairline">
          <table className="w-full border-collapse text-left text-sm"><caption className="sr-only">Advising student results</caption>
            <thead className="bg-surface-soft text-muted"><tr>{["Student", "Type / major", "Semester", "Assigned advisor", "Academic term", "Schedule status", "Pending requests", "Workflow status", "Blocking step", "Last update", "Details"].map(heading => <th scope="col" key={heading} className="whitespace-nowrap px-4 py-3 font-medium">{heading}</th>)}</tr></thead>
            <tbody className="divide-y divide-hairline">{directory.students.map(student => <tr key={student._id} className="align-top">
              <td className="px-4 py-3"><p className="whitespace-nowrap font-medium text-ink">{student.fullName}</p><p className="mt-1 whitespace-nowrap text-muted">{student.studentId}</p><p className="mt-1 whitespace-nowrap text-muted">{student.email}</p></td>
              <td className="px-4 py-3"><p className="text-body">Advising</p><p className="mt-1 text-muted">{student.major || "Undeclared"}</p></td>
              <td className="px-4 py-3 text-body">{student.currentSemester ?? "—"}</td>
              <td className="px-4 py-3 text-body"><p className={student.assignedAdvisorId?.inAdvisingSystem === false ? "whitespace-nowrap text-error" : "whitespace-nowrap text-body"}>{student.assignedAdvisorId?.fullName || "Unassigned"}</p>{student.assignedAdvisorId && <p className={student.assignedAdvisorId.inAdvisingSystem === false ? "mt-1 whitespace-nowrap text-error" : "mt-1 whitespace-nowrap text-muted"}>{student.assignedAdvisorId.email}</p>}{student.assignedAdvisorId && !student.assignedAdvisorId.inAdvisingSystem && <div className="mt-2"><StatusBadge tone="error" className="whitespace-nowrap">Advisor removed</StatusBadge></div>}</td>
              <td className="whitespace-nowrap px-4 py-3 text-body">{student.academicTerm ? `${student.academicTerm.season} ${student.academicTerm.academicYear}` : "No current term"}</td>
              <td className="px-4 py-3">{student.scheduleStatus ? <WorkflowStatusBadge status={student.scheduleStatus} /> : <span className="whitespace-nowrap text-muted">No schedule</span>}</td>
              <td className="min-w-48 px-4 py-3 text-body">{student.pendingRequestTypes?.length ? student.pendingRequestTypes.map(humanizeLabel).join(", ") : "None"}</td>
              <td className="px-4 py-3"><WorkflowStatusBadge status={student.workflowStatus} /></td>
              <td className="min-w-48 px-4 py-3 text-body">{student.blockingStep ?? "—"}</td>
              <td className="whitespace-nowrap px-4 py-3 text-body">{student.workflowUpdatedAt ? formatCairoDateTime(student.workflowUpdatedAt) : "—"}</td>
              <td className="px-4 py-3"><Link className="inline-flex min-h-11 items-center whitespace-nowrap rounded-sm text-sm font-medium text-link active:text-link-active focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info-border" href={`/${coordinator ? "coordinator" : "advisor"}/students/${encodeURIComponent(student.studentId)}${student.academicTerm ? `?term=${encodeURIComponent(student.academicTerm.id)}` : ""}`}>Open student<span className="sr-only"> {student.fullName}</span></Link></td>
            </tr>)}</tbody>
          </table>
        </div>}
      </div>
      {directory && directory.total > directory.pageSize && !error && <nav aria-label="Student pages" className="flex items-center justify-between gap-4 border-t border-hairline pt-4">
        <SecondaryButton disabled={page <= 1 || loading} onClick={() => { setLoading(true); setPage(page - 1); }}>Previous</SecondaryButton>
        <p className="text-sm text-muted">Page {page} of {Math.max(1, Math.ceil(directory.total / directory.pageSize))}</p>
        <SecondaryButton disabled={page * directory.pageSize >= directory.total || loading} onClick={() => { setLoading(true); setPage(page + 1); }}>Next</SecondaryButton>
      </nav>}
    </section>
    </div>
  </PageShell>;
}
