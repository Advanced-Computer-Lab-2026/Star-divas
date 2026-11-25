"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Alert from "@/components/ui/alert";
import DropDown from "@/components/ui/dropDown";
import EmptyState from "@/components/ui/emptyState";
import PageHeader from "@/components/shared/pageHeader";
import PageShell from "@/components/shared/pageShell";
import SecondaryButton from "@/components/ui/secondaryButton";
import SearchField from "@/components/ui/searchField";
import TextField from "@/components/ui/textField";
import FilterMenu from "@/components/ui/filterMenu";
import { EXTRA_HOURS_DECISIONS, SETTLEMENT_OPTIONS, SETTLEMENT_STATUSES } from "@/constants";
import type { AcademicTerm } from "@/types/term.types";
import type { ExtraHoursRequestListItem, ExtraHoursRequestListResponse } from "@/types/extraHours.types";
import { formatSeason, formatCairoDateTime, humanizeLabel } from "@/utils/format.utils";

interface Filters {
  studentId: string;
  advisorSearch: string;
  termId: string;
  decision: string;
  settlementOption: string;
  settlementStatus: string;
}

const EMPTY_FILTERS: Filters = {
  studentId: "",
  advisorSearch: "",
  termId: "",
  decision: "",
  settlementOption: "",
  settlementStatus: "",
};

function termName(term: AcademicTerm): string {
  return `${formatSeason(term.season)} ${term.academicYear}`;
}

async function fetchRequestPage(params: URLSearchParams): Promise<ExtraHoursRequestListResponse> {
  const response = await fetch(`/api/extra-hours-requests?${params}`, {
    cache: "no-store",
    credentials: "same-origin",
  });
  if (response.status === 401) {
    window.location.replace("/api/auth/logout");
    throw new Error("Your session has expired.");
  }
  const body = await response.json().catch(() => null);
  if (!response.ok || !body?.success || !body.data) {
    throw new Error(body?.error ?? "Unable to load extra-hours requests.");
  }
  return body.data as ExtraHoursRequestListResponse;
}

export default function ExtraHoursRequestsPage() {
  const [terms, setTerms] = useState<AcademicTerm[]>([]);
  const [termsError, setTermsError] = useState("");
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState<Filters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<ExtraHoursRequestListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadToken, setReloadToken] = useState(0);
  const [reviewingId, setReviewingId] = useState("");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [submittingId, setSubmittingId] = useState("");
  const [actionError, setActionError] = useState("");
  const [actionSuccess, setActionSuccess] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetch("/api/terms", { cache: "no-store", credentials: "same-origin" })
      .then(async (response) => {
        const body = await response.json().catch(() => null);
        if (response.status === 401) {
          window.location.replace("/api/auth/logout");
          return [];
        }
        if (!response.ok || !Array.isArray(body?.data)) {
          throw new Error(body?.error ?? "Unable to load academic terms.");
        }
        return body.data as AcademicTerm[];
      })
      .then((loaded) => { if (!cancelled) setTerms(loaded); })
      .catch((caught: unknown) => {
        if (!cancelled) setTermsError(caught instanceof Error ? caught.message : "Unable to load academic terms.");
      });
    return () => { cancelled = true; };
  }, []);

  const query = useMemo(() => {
    const params = new URLSearchParams({ page: String(page), pageSize: "20" });
    for (const [key, value] of Object.entries(appliedFilters)) {
      if (value) params.set(key, value);
    }
    return params;
  }, [appliedFilters, page]);

  const loadRequests = useCallback(async () => {
    try {
      setResult(await fetchRequestPage(query));
      setError("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to load extra-hours requests.");
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    let cancelled = false;
    fetchRequestPage(query)
      .then((data) => { if (!cancelled) { setResult(data); setError(""); } })
      .catch((caught: unknown) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : "Unable to load extra-hours requests.");
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [query, reloadToken]);

  const termOptions = useMemo(() => [
    { label: "All terms", value: "" },
    ...terms.map((term) => ({ label: termName(term), value: term.id })),
  ], [terms]);

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setAppliedFilters({ ...filters });
    setPage(1);
    setReviewingId("");
    setActionError("");
    setActionSuccess("");
  }

  function clearFilters() {
    setLoading(true);
    setError("");
    setFilters(EMPTY_FILTERS);
    setAppliedFilters(EMPTY_FILTERS);
    setPage(1);
    setReviewingId("");
  }

  async function decide(request: ExtraHoursRequestListItem, decision: "approved" | "rejected") {
    const requestId = String(request._id);
    const note = (notes[requestId] ?? "").trim();
    if (!note) {
      setActionError("Enter a decision note before approving or rejecting this request.");
      return;
    }
    setSubmittingId(requestId);
    setActionError("");
    setActionSuccess("");
    try {
      const response = await fetch(`/api/extra-hours-requests/${encodeURIComponent(requestId)}/decision`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ decision, note }),
      });
      if (response.status === 401) {
        window.location.replace("/api/auth/logout");
        return;
      }
      const body = await response.json().catch(() => null);
      if (!response.ok || !body?.success) {
        throw new Error(body?.error ?? "Unable to record the Coordinator decision.");
      }
      setActionSuccess(`Request ${decision}. The advising schedule was not changed.`);
      setReviewingId("");
      await loadRequests();
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : "Unable to record the Coordinator decision.");
    } finally {
      setSubmittingId("");
    }
  }

  return (
    <PageShell>
      <PageHeader
        kicker="Advising operations"
        title="Extra-hours requests"
        description="Search and filter Advisor requests, verify their course and eligibility details, then record a reasoned decision. Approval does not add courses to a schedule or settle a payment."
      />
      <div className="mt-8 space-y-6">
        <form onSubmit={applyFilters} className="space-y-4 rounded-md border border-hairline bg-canvas p-4">
          <SearchField
            label="Search by student ID"
            value={filters.studentId}
            onChange={(event) => setFilters({ ...filters, studentId: event.target.value })}
            placeholder="e.g. 64-12345"
            autoComplete="off"
            action={<FilterMenu
              submitOnDone
              activeCount={[filters.advisorSearch, filters.termId !== EMPTY_FILTERS.termId ? filters.termId : "", filters.decision, filters.settlementOption, filters.settlementStatus].filter(Boolean).length}
              onClear={() => setFilters({ ...EMPTY_FILTERS, studentId: filters.studentId })}
            >
                <TextField
                  label="Advisor name or email"
                  value={filters.advisorSearch}
                  onChange={(event) => setFilters({ ...filters, advisorSearch: event.target.value })}
                  placeholder="Search Advisor name or GUC email"
                  autoComplete="off"
                />
                <DropDown
                  label="Academic term"
                  options={termOptions}
                  value={filters.termId}
                  onChange={(event) => setFilters({ ...filters, termId: event.target.value })}
                  disabled={Boolean(termsError)}
                />
                <DropDown
                  label="Coordinator decision"
                  options={[
                    { label: "All decisions", value: "" },
                    ...EXTRA_HOURS_DECISIONS.map((decision) => ({ label: humanizeLabel(decision), value: decision })),
                  ]}
                  value={filters.decision}
                  onChange={(event) => setFilters({ ...filters, decision: event.target.value })}
                />
                <DropDown
                  label="Settlement option"
                  options={[
                    { label: "All options", value: "" },
                    { label: "Not selected", value: "none" },
                    ...SETTLEMENT_OPTIONS.map((option) => ({ label: humanizeLabel(option), value: option })),
                  ]}
                  value={filters.settlementOption}
                  onChange={(event) => setFilters({ ...filters, settlementOption: event.target.value })}
                />
                <DropDown
                  label="Settlement status"
                  options={[
                    { label: "All statuses", value: "" },
                    { label: "Not selected", value: "none" },
                    ...SETTLEMENT_STATUSES.map((status) => ({ label: humanizeLabel(status), value: status })),
                  ]}
                  value={filters.settlementStatus}
                  onChange={(event) => setFilters({ ...filters, settlementStatus: event.target.value })}
                />
            </FilterMenu>}
          />
          {termsError ? (
            <Alert tone="error" title="Academic terms unavailable">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span>{termsError}</span>
                <SecondaryButton size="sm" onClick={() => window.location.reload()}>Retry</SecondaryButton>
              </div>
            </Alert>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <SecondaryButton type="submit" size="sm" disabled={loading}>Search</SecondaryButton>
            <SecondaryButton size="sm" onClick={clearFilters} disabled={loading}>Clear search and filters</SecondaryButton>
          </div>
        </form>

        {actionError ? <Alert tone="error">{actionError}</Alert> : null}
        {actionSuccess ? <Alert tone="success">{actionSuccess}</Alert> : null}
        {loading ? <Alert>Loading extra-hours requests…</Alert> : null}
        {error ? (
          <Alert tone="error" title="Requests unavailable">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>{error}</span>
              <SecondaryButton size="sm" onClick={() => { setLoading(true); setError(""); setReloadToken((value) => value + 1); }}>Retry</SecondaryButton>
            </div>
          </Alert>
        ) : null}
        {!loading && !error && result?.items.length === 0 ? (
          <EmptyState title="No extra-hours requests">Try changing or clearing the search and filters.</EmptyState>
        ) : null}
        {!loading && result?.items.length ? (
          <ul className="divide-y divide-hairline rounded-md border border-hairline bg-canvas px-4">
            {result.items.map((request) => {
              const id = String(request._id);
              const pending = request.coordinatorDecision === "pending";
              return (
                <li key={id} className="space-y-4 py-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="text-base font-medium text-ink">
                        {request.studentName} · {request.studentId}
                      </h2>
                      <p className="mt-1 text-sm text-muted">
                        {request.advisorName} ({request.advisorEmail}) · {formatSeason(request.season)} {request.academicYear} · {formatCairoDateTime(request.submittedAt)}
                      </p>
                      <p className="mt-1 text-sm text-body">
                        {request.requestedHours} requested hours · EGP {request.totalCost.toLocaleString("en-US")} · {humanizeLabel(request.coordinatorDecision)} · {humanizeLabel(request.settlementStatus ?? "not selected")}
                      </p>
                    </div>
                    {pending ? (
                      <SecondaryButton size="sm" onClick={() => {
                        setReviewingId(reviewingId === id ? "" : id);
                        setActionError("");
                      }}>
                        {reviewingId === id ? "Close review" : "Review request"}
                      </SecondaryButton>
                    ) : null}
                  </div>
                  <div className="grid gap-3 md:grid-cols-2">
                    <div className="rounded-sm bg-surface-soft p-3 text-sm text-body">
                      <p className="font-medium text-ink">Eligibility snapshot</p>
                      {request.eligibilityChecks ? (
                        <>
                          <p>Standard allowance: {request.eligibilityChecks.standardAllowance} h</p>
                          <p>Hours already selected: {request.eligibilityChecks.selectedHours} h</p>
                          <p>Maximum total: {request.eligibilityChecks.maximumTotalHours} h</p>
                          <p>Within limit when submitted: {request.eligibilityChecks.requestedHoursWithinLimit ? "Yes" : "No"}</p>
                          <p>Probation: {request.eligibilityChecks.probation ? "Yes" : "No"}</p>
                          <p>Graduating within one year: {request.eligibilityChecks.graduatingWithinOneYear ? "Yes" : "No"}</p>
                        </>
                      ) : <p>Not recorded for this request. Approval will recheck current eligibility.</p>}
                    </div>
                    <div className="rounded-sm bg-surface-soft p-3 text-sm text-body">
                      <p className="font-medium text-ink">Requested courses</p>
                      <ul className="mt-1 space-y-1">
                        {request.courses.map((course) => (
                          <li key={course.code}>
                            {course.code}: {course.creditHours} h {course.isRepeat ? "(repeat)" : "(new)"} × EGP {course.pricePerHour.toLocaleString("en-US")} = EGP {course.subtotal.toLocaleString("en-US")}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                  {request.coordinatorNote ? (
                    <p className="text-sm text-muted">Coordinator note: {request.coordinatorNote}</p>
                  ) : null}
                  {reviewingId === id && pending ? (
                    <div className="space-y-3 rounded-sm border border-hairline p-4">
                      <label className="block space-y-1">
                        <span className="text-sm font-medium text-ink">Required decision note</span>
                        <textarea
                          className="min-h-24 w-full rounded-sm border border-hairline bg-canvas p-3 text-sm text-body focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info-border"
                          value={notes[id] ?? ""}
                          maxLength={1000}
                          onChange={(event) => setNotes({ ...notes, [id]: event.target.value })}
                          aria-label={`Decision note for ${request.studentId}`}
                        />
                      </label>
                      <div className="flex flex-wrap gap-2">
                        <SecondaryButton
                          size="sm"
                          onClick={() => void decide(request, "approved")}
                          disabled={Boolean(submittingId) || !notes[id]?.trim()}
                        >
                          {submittingId === id ? "Saving…" : "Approve"}
                        </SecondaryButton>
                        <SecondaryButton
                          size="sm"
                          tone="danger"
                          onClick={() => void decide(request, "rejected")}
                          disabled={Boolean(submittingId) || !notes[id]?.trim()}
                        >
                          {submittingId === id ? "Saving…" : "Reject"}
                        </SecondaryButton>
                      </div>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : null}
        {result && result.totalPages > 1 ? (
          <nav aria-label="Extra-hours request pages" className="flex items-center justify-between gap-4 border-t border-hairline pt-4">
            <p className="text-sm text-muted">
              Page {result.page} of {result.totalPages} · {result.totalItems} requests
            </p>
            <div className="flex gap-2">
              <SecondaryButton size="sm" disabled={page <= 1 || loading} onClick={() => { setLoading(true); setPage((value) => value - 1); }}>Previous</SecondaryButton>
              <SecondaryButton size="sm" disabled={page >= result.totalPages || loading} onClick={() => { setLoading(true); setPage((value) => value + 1); }}>Next</SecondaryButton>
            </div>
          </nav>
        ) : null}
      </div>
    </PageShell>
  );
}
