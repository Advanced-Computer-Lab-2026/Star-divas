"use client";

import SearchField from "@/components/ui/searchField";
import FilterMenu from "@/components/ui/filterMenu";
import { useEffect, useState } from "react";
import { ADVISING_REASONS, MAJORS, SCHEDULE_STATUSES } from "@/constants";
import PageHeader from "@/components/shared/pageHeader";
import PageShell from "@/components/shared/pageShell";
import SectionHeading from "@/components/shared/sectionHeading";
import Alert from "@/components/ui/alert";
import DropDown from "@/components/ui/dropDown";
import EmptyState from "@/components/ui/emptyState";
import SecondaryButton from "@/components/ui/secondaryButton";
import StatusBadge from "@/components/ui/statusBadge";
import { humanizeLabel } from "@/utils/format.utils";
import { AdvisorRequestError, advisorRequest, isRetryableRequestError } from "./advisorUi";
import type { AdvisorActor, AdvisorSummary, AdvisorTerm, AdvisingStudentPage, AdvisingStudentSummary } from "@/types/advisor.types";
import StudentDirectoryTable, { type StudentDirectoryRow } from "@/components/students/studentDirectoryTable";

/** Shapes an advising-student row for the shared directory table used by Coordinators. */
function toDirectoryRow(student: AdvisingStudentSummary): StudentDirectoryRow {
  const advisor = student.assignedAdvisorId;
  return {
    studentId: student.studentId,
    fullName: student.fullName,
    email: student.email,
    studentType: "advisingStudent",
    major: student.major ?? null,
    currentSemester: student.currentSemester ?? null,
    assignedAdvisorId: advisor?._id ?? null,
    assignedAdvisorName: advisor?.fullName ?? null,
    assignedAdvisorEmail: advisor?.email ?? null,
    assignedAdvisorRemoved: advisor?.inAdvisingSystem === false,
    academicTerm: student.academicTerm ?? null,
    scheduleStatus: student.scheduleStatus ?? null,
    pendingRequestTypes: student.pendingRequestTypes,
    workflowStatus: (student.workflowStatus ?? "notStarted") as StudentDirectoryRow["workflowStatus"],
    blockingStep: student.blockingStep ?? null,
    lastUpdatedAt: student.workflowUpdatedAt ?? null,
    accountStatus: (student.accountStatus ?? "active") as StudentDirectoryRow["accountStatus"],
  };
}

interface Options { actor: AdvisorActor; advisors: AdvisorSummary[]; terms: AdvisorTerm[]; emailConfigured: boolean; demoMode?: boolean }
const initialFilters = { search: "", advisorId: "", major: "", advisingReason: "", term: "", scheduleStatus: "", pendingRequestType: "" };

export function AdvisorWorkspace({ coordinator = false }: { coordinator?: boolean }) {
  const [options, setOptions] = useState<Options | null>(null);
  const [filters, setFilters] = useState(initialFilters);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [directory, setDirectory] = useState<AdvisingStudentPage | null>(null);
  const [error, setError] = useState("");
  const [canRetry, setCanRetry] = useState(true);
  const [denied, setDenied] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [email, setEmail] = useState("");
  const [actionError, setActionError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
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
      coordinator ? Promise.resolve(null) : advisorRequest<AdvisingStudentPage>(`/api/advising-students?${query}&page=${page}`, { signal: controller.signal }),
    ]).then(([nextOptions, students]) => {
      if (controller.signal.aborted) return;
      setOptions(nextOptions); setDirectory(students); setError(""); setDenied(false); setLoading(false);
    }).catch(reason => {
      if (controller.signal.aborted) return;
      setError(reason.message); setCanRetry(isRetryableRequestError(reason));
      setDenied(reason instanceof AdvisorRequestError && reason.status === 403); setLoading(false);
    });
    return () => controller.abort();
  }, [coordinator, query, page, refresh]);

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
  const termLabels = new Set((directory?.students ?? []).filter(student => student.academicTerm).map(student => `${student.academicTerm!.season} ${student.academicTerm!.academicYear}`));
  const sharedTermLabel = termLabels.size === 1 ? [...termLabels][0] : null;
  const advisorSearch = email.trim().toLowerCase();
  const matchingAdvisors = options?.advisors.filter(advisor =>
    !advisorSearch || advisor.email.toLowerCase().includes(advisorSearch) || advisor.fullName.toLowerCase().includes(advisorSearch)
  ) ?? [];
  return <PageShell>
    <PageHeader
      kicker={coordinator ? "Coordinator workspace" : "Advisor workspace"}
      title={coordinator ? "Manage advisors" : "Advising students"}
      meta={options?.demoMode ? <p>Local demo using {options.actor.fullName} · {options.actor.email}</p> : undefined}
    />

    <div className="space-y-section pb-section pt-6">
    {(options?.demoMode || error) && <div className="space-y-3">
      {options?.demoMode && <Alert tone="info">
        Local-only demo data: changes stay in this development server&apos;s memory, reset when it restarts, and never reach MongoDB or send email.
      </Alert>}
      {error && <Alert tone="error"><div className="flex flex-wrap items-center justify-between gap-4"><span>{error}</span>{canRetry && <SecondaryButton size="sm" onClick={() => { setLoading(true); setRefresh(value => value + 1); }}>Retry</SecondaryButton>}</div></Alert>}
    </div>}

    {coordinator && !denied && <section className="space-y-4" aria-labelledby="membership-heading">
      <SectionHeading id="membership-heading" title="Add or remove an advisor" />
      <div>
        <form onSubmit={event => event.preventDefault()}>
          <SearchField label="Search advisors" placeholder="Advisor name or GUC email" value={email} disabled={busy}
            onChange={event => { setEmail(event.target.value); setActionError(""); setMessage(""); setMembershipFeedback(""); }} />
        </form>
        <div className="mt-4 space-y-3 empty:hidden">
          {actionError && <Alert tone="error">{actionError}</Alert>}
          {message && <Alert tone="success">{message}</Alert>}
        </div>
        {canManage && <div className="mt-4">
          <h3 className="sr-only">{advisorSearch ? "Matching advisors" : "Advisor directory"}</h3>
          <div aria-live="polite" className="overflow-hidden rounded-lg border border-hairline bg-canvas px-5 shadow-[var(--shadow-card)]">
          {matchingAdvisors.length === 0 ? <EmptyState>No advisors match your search.</EmptyState> : <ul id="advisor-directory-list" className="divide-y divide-hairline">
            {matchingAdvisors.map(advisor => <li key={advisor._id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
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
                  aria-label={`${advisor.inAdvisingSystem ? "Remove advisor" : "Add advisor"} ${advisor.fullName}`}
                  onClick={() => changeMembership(advisor)}>
                  {membershipAdvisorId === advisor._id && busy ? (advisor.inAdvisingSystem ? "Removing…" : "Adding…") :
                    membershipAdvisorId === advisor._id && membershipFeedback ? membershipFeedback : advisor.inAdvisingSystem ? "Remove advisor" : "Add advisor"}
                </SecondaryButton>
              </div>
            </li>)}
          </ul>}
          </div>
        </div>}

      </div>
    </section>}

    {!coordinator && !denied && <section className="space-y-4" aria-labelledby="students-heading">
      <h2 id="students-heading" className="sr-only">Advising students</h2>
      <form onSubmit={event => event.preventDefault()}>
        <SearchField aria-label="Search students" placeholder="Search by student ID, full name or GUC email" value={filters.search}
          onChange={event => updateFilters({ ...filters, search: event.target.value })}
          action={<FilterMenu
            activeCount={Object.entries(filters).filter(([key, value]) => key !== "search" && value !== "").length}
            onClear={() => updateFilters({ ...initialFilters, search: filters.search })}
          >
            <DropDown searchable label="Advisor" pinnedValues={options?.actor.role === "advisor" ? ["", options.actor._id] : [""]} value={filters.advisorId} onChange={event => updateFilters({ ...filters, advisorId: event.target.value })}>
              <option value="">All advisors</option>
              {options?.actor.role === "advisor" && <option value={options.actor._id}>My assigned students</option>}
              {options?.advisors.filter(advisor => advisor._id !== (options.actor.role === "advisor" ? options.actor._id : "")).map(advisor => <option key={advisor._id} value={advisor._id}>{`${advisor.fullName}${advisor.inAdvisingSystem ? "" : " (removed)"}`}</option>)}
            </DropDown>
            <DropDown searchable label="Major" value={filters.major} onChange={event => updateFilters({ ...filters, major: event.target.value })}>
              <option value="">All majors</option>{MAJORS.map(major => <option key={major} value={major}>{major}</option>)}
            </DropDown>
            <DropDown searchable label="Advising reason" value={filters.advisingReason} onChange={event => updateFilters({ ...filters, advisingReason: event.target.value })}>
              <option value="">All reasons</option>{ADVISING_REASONS.map(reason => <option key={reason} value={reason}>{humanizeLabel(reason)}</option>)}
            </DropDown>
            <DropDown searchable label="Academic term" value={filters.term} onChange={event => updateFilters({ ...filters, term: event.target.value, scheduleStatus: "", pendingRequestType: "" })}>
              <option value="">Current academic term</option>{options?.terms.map(term => <option key={term._id} value={term._id}>{`${term.season} ${term.academicYear}`}</option>)}
            </DropDown>
            <DropDown searchable label="Schedule status" value={filters.scheduleStatus} helperText={filters.term ? undefined : "Uses the current academic term"} onChange={event => updateFilters({ ...filters, scheduleStatus: event.target.value })}>
              <option value="">All schedule statuses</option>{SCHEDULE_STATUSES.map(status => <option key={status} value={status}>{humanizeLabel(status)}</option>)}
            </DropDown>
            <DropDown searchable label="Pending request" value={filters.pendingRequestType} helperText={filters.term ? undefined : "Uses the current academic term"} onChange={event => updateFilters({ ...filters, pendingRequestType: event.target.value })}>
              <option value="">All request types</option><option value="slotChange">Slot change</option><option value="mandatoryCourseRemoval">Mandatory course removal</option><option value="extraHours">Extra credit hours</option><option value="exitExam">Exit exam</option><option value="graduationPlan">Graduation plan review</option>
            </DropDown>
          </FilterMenu>} />
      </form>
      {!loading && !error && directory ? <p className="flex items-baseline justify-end gap-2 text-sm text-muted">
        <span className="font-[family-name:var(--font-display)] text-title-lg font-semibold tabular-nums text-ink">{directory.total}</span>
        <span>{directory.total === 1 ? "student" : "students"}{sharedTermLabel ? ` · ${sharedTermLabel}` : ""}</span>
      </p> : null}
      <div aria-live="polite" aria-busy={loading}>
        {loading && <Alert>Loading students…</Alert>}
        {!loading && !error && directory?.students.length === 0 && <EmptyState>No advising students match these filters.</EmptyState>}
        {!loading && !error && !!directory?.students.length && <StudentDirectoryTable
          students={directory.students.map(toDirectoryRow)}
          directoryBasePath={`/${coordinator ? "coordinator" : "advisor"}/students`}
          workspace="advisor"
          studentTypeFilter="advisingStudent"
          sharedTermLabel={sharedTermLabel}
          canManageAccounts={false}
          onAssignGroup={() => undefined}
          onToggleAccountStatus={() => undefined}
        />}
      </div>
      {directory && directory.total > directory.pageSize && !error && <nav aria-label="Student pages" className="flex items-center justify-between gap-4 border-t border-hairline pt-4">
        <SecondaryButton disabled={page <= 1 || loading} onClick={() => { setLoading(true); setPage(page - 1); }}>Previous</SecondaryButton>
        <p className="text-sm text-muted">Page {page} of {Math.max(1, Math.ceil(directory.total / directory.pageSize))}</p>
        <SecondaryButton disabled={page * directory.pageSize >= directory.total || loading} onClick={() => { setLoading(true); setPage(page + 1); }}>Next</SecondaryButton>
      </nav>}
    </section>}
    </div>
  </PageShell>;
}
