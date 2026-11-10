"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import PageShell from "@/components/shared/pageShell";
import PageHeader from "@/components/shared/pageHeader";
import Alert from "@/components/ui/alert";
import DropDown from "@/components/ui/dropDown";
import EmptyState from "@/components/ui/emptyState";
import { TextField } from "@/components/ui/textField";
import SecondaryButton, { secondaryButtonClasses } from "@/components/ui/secondaryButton";
import StatusBadge from "@/components/ui/statusBadge";
import { GRADUATION_PLAN_LABELS } from "@/constants/graduation";
import type { GraduationPage, GraduationPlan } from "@/types/graduation.types";
import { formatCairoDateTime } from "@/utils/format.utils";
import { graduationDetail, graduationRequest, type GraduationMode } from "./graduationClient";

export default function GraduationPlanList({ mode, initialStudent = "" }: { mode: GraduationMode; initialStudent?: string }) {
  const [filters, setFilters] = useState({ search: "", status: "", advisorId: "", fromDate: "", toDate: "" });
  const [query, setQuery] = useState(initialStudent ? `studentId=${encodeURIComponent(initialStudent)}` : "");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<GraduationPage<GraduationPlan> | null>(null);
  const [advisors, setAdvisors] = useState<{ _id: string; fullName: string; email: string }[]>([]);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    if (mode !== "coordinator") return;
    const controller = new AbortController();
    graduationRequest<{ advisors: typeof advisors }>("/api/advisors", { signal: controller.signal })
      .then(result => setAdvisors(result.advisors)).catch(() => { /* Historic advisors remain searchable by name or email. */ });
    return () => controller.abort();
  }, [mode]);
  useEffect(() => {
    const controller = new AbortController();
    graduationRequest<GraduationPage<GraduationPlan>>(`/api/graduation-plans?${query}&page=${page}`, { signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) { setData(result); setError(""); } })
      .catch(reason => { if (!controller.signal.aborted) setError(reason.message); });
    return () => controller.abort();
  }, [query, page, refresh]);
  function apply(event: FormEvent) {
    event.preventDefault();
    setQuery(new URLSearchParams(Object.entries(filters).filter(([, value]) => value.trim())).toString());
    setPage(1); setData(null); setError(""); setRefresh(value => value + 1);
  }
  return <PageShell>
    <PageHeader kicker="Graduation" title={mode === "student" ? "My graduation plans" : "Graduation plans"}
      description={mode === "advisor" ? "Create a private roadmap, then submit it for Coordinator review." : mode === "coordinator" ? "Review submitted plans. Rejected plans return to their Advisor as private drafts." : "Your plans appear here after Coordinator acceptance."}
      actions={<>
        <Link className={secondaryButtonClasses({ size: "sm" })} href={mode === "student" ? "/student/exit-exams" : `/${mode}/exit-exams`}>Exit-exam requests</Link>
        {mode === "advisor" && <Link className={secondaryButtonClasses({ size: "sm" })} href={`/advisor/graduation-plans/new${initialStudent ? `?studentId=${encodeURIComponent(initialStudent)}` : ""}`}>Create graduation plan</Link>}
      </>} />
    <div className="space-y-section py-section">
      {mode !== "student" && <form onSubmit={apply} className="space-y-4 rounded-md border border-hairline bg-surface-soft p-4" aria-label="Filter graduation plans">
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <TextField label="Search student ID, Advisor name or GUC email" value={filters.search} maxLength={100} onChange={event => setFilters({ ...filters, search: event.target.value })} />
          <DropDown label="Plan status" value={filters.status} onChange={event => setFilters({ ...filters, status: event.target.value })} options={[
            { value: "", label: "All visible statuses" }, ...(mode === "advisor" ? [{ value: "privateDraft", label: "Private drafts" }] : []),
            { value: "submitted", label: "Awaiting decision" }, { value: "accepted", label: "Accepted" },
          ]} />
          {mode === "coordinator" && <DropDown label="Advisor" searchable value={filters.advisorId} onChange={event => setFilters({ ...filters, advisorId: event.target.value })}
            options={[{ value: "", label: "All advisors" }, ...advisors.map(advisor => ({ value: advisor._id, label: `${advisor.fullName} · ${advisor.email}` }))]} />}
          <TextField type="date" label="Submitted from (Cairo)" value={filters.fromDate} onChange={event => setFilters({ ...filters, fromDate: event.target.value })} />
          <TextField type="date" label="Submitted through (Cairo)" value={filters.toDate} onChange={event => setFilters({ ...filters, toDate: event.target.value })} />
        </div>
        <div className="flex flex-wrap gap-2"><SecondaryButton type="submit" size="sm">Apply filters</SecondaryButton><SecondaryButton size="sm" onClick={() => {
          setFilters({ search: "", status: "", advisorId: "", fromDate: "", toDate: "" }); setQuery(""); setPage(1); setData(null); setRefresh(value => value + 1);
        }}>Clear filters</SecondaryButton></div>
      </form>}
      {error && <Alert tone="error"><p>{error}</p><SecondaryButton size="sm" className="mt-3" onClick={() => setRefresh(value => value + 1)}>Retry</SecondaryButton></Alert>}
      {!data && !error && <Alert>Loading graduation plans…</Alert>}
      {data && <section className="space-y-4" aria-label="Graduation plan results">
        <p className="text-sm text-muted" role="status">{data.total} {data.total === 1 ? "plan" : "plans"}</p>
        {!data.entries.length ? <EmptyState title="No graduation plans">{mode === "student" ? "An accepted plan will appear here after your Coordinator approves it." : "No plans match the current filters."}</EmptyState> :
          <ul className="space-y-4">{data.entries.map(plan => <li key={plan.id} className="space-y-3 rounded-md border border-hairline bg-canvas p-4">
            <div className="flex flex-wrap items-start justify-between gap-4"><div><h2 className="text-title-md font-normal">{plan.studentName} · {plan.studentId}</h2>
              <p className="mt-1 break-words text-sm text-muted">Advisor: {plan.advisorName} · {plan.advisorEmail}</p></div>
              <StatusBadge tone={plan.status === "accepted" ? "success" : "neutral"}>{GRADUATION_PLAN_LABELS[plan.status]}</StatusBadge></div>
            <p className="text-sm text-muted">{plan.submittedAt ? `Submitted ${formatCairoDateTime(plan.submittedAt)}` : "Not submitted"}{plan.status === "privateDraft" && plan.coordinatorNote ? " · Returned for correction" : ""}</p>
            <Link className={secondaryButtonClasses({ size: "sm" })} href={graduationDetail(mode, plan.id)}>Open plan</Link>
          </li>)}</ul>}
        {data.totalPages > 1 && <nav className="flex flex-wrap items-center justify-between gap-4 border-t border-hairline pt-4" aria-label="Graduation plan pages">
          <SecondaryButton size="sm" disabled={page <= 1} onClick={() => { setPage(page - 1); setData(null); }}>Previous</SecondaryButton>
          <span className="text-sm text-muted">Page {page} of {data.totalPages}</span><SecondaryButton size="sm" disabled={page >= data.totalPages} onClick={() => { setPage(page + 1); setData(null); }}>Next</SecondaryButton>
        </nav>}
      </section>}
    </div>
  </PageShell>;
}
