"use client";

import { useEffect, useState } from "react";
import PageHeader from "@/components/shared/pageHeader";
import PageShell from "@/components/shared/pageShell";
import SectionHeading from "@/components/shared/sectionHeading";
import Alert from "@/components/ui/alert";
import { CreateSomethingButton } from "@/components/ui/createSomethingButton";
import DropDown from "@/components/ui/dropDown";
import EmptyState from "@/components/ui/emptyState";
import SecondaryButton from "@/components/ui/secondaryButton";
import StatusBadge, { type StatusBadgeTone } from "@/components/ui/statusBadge";
import TextField from "@/components/ui/textField";
import SearchField from "@/components/ui/searchField";
import FilterMenu from "@/components/ui/filterMenu";
import type { RemovalRequestRow } from "@/types/advisingRules.types";
import { cx } from "@/utils/classNames";
import { formatCairoDateTime, humanizeLabel } from "@/utils/format.utils";

function removalStatusTone(status: string): StatusBadgeTone {
  if (status === "approved") return "success";
  if (status === "rejected") return "error";
  if (status === "pending") return "info";
  return "neutral";
}

interface RemovalList {
  rows: RemovalRequestRow[];
  advisors: Array<{ id: string; fullName: string; email: string }>;
}

async function readJson<T>(response: Response): Promise<T> {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || "Request failed");
  return body.data as T;
}

export default function RemovalRequestsScreen() {
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [advisorId, setAdvisorId] = useState("");
  const [status, setStatus] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [list, setList] = useState<RemovalList | null>(null);
  const [selected, setSelected] = useState<RemovalRequestRow | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const query = new URLSearchParams();
  if (appliedSearch) query.set("search", appliedSearch);
  if (advisorId) query.set("advisorId", advisorId);
  if (status) query.set("status", status);
  if (fromDate) query.set("fromDate", fromDate);
  if (toDate) query.set("toDate", toDate);
  const queryString = query.toString();

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/mandatory-course-removals${queryString ? `?${queryString}` : ""}`, {
      cache: "no-store",
      credentials: "same-origin",
      signal: controller.signal,
    })
      .then((response) => readJson<RemovalList>(response))
      .then((data) => {
        if (!controller.signal.aborted) {
          setError("");
          setList(data);
        }
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Unable to load requests");
      });
    return () => controller.abort();
  }, [queryString]);

  async function decide(nextStatus: "approved" | "rejected") {
    if (!selected) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/mandatory-course-removals/${selected.id}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus, note }),
      });
      const data = await readJson<RemovalRequestRow>(response);
      setSelected(data);
      setMessage(nextStatus === "approved" ? "Request approved. The course was removed from open drafts." : "Request rejected. The course stays mandatory.");
      setList((current) => current ? { ...current, rows: current.rows.map((row) => row.id === data.id ? data : row) } : current);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Decision failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <PageShell>
      <PageHeader
        kicker="Coordinator"
        title="Mandatory-course removal requests"
      />
      <div className="space-y-section pb-section pt-6">
        {error ? <Alert tone="error">{error}</Alert> : null}
        {message ? <Alert tone="success">{message}</Alert> : null}
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setAppliedSearch(search.trim());
            setSelected(null);
          }}
        >
          <SearchField label="Search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Student ID, course code, or advisor"
            action={<>
              <FilterMenu
                activeCount={[advisorId, status, fromDate, toDate].filter(Boolean).length}
                onClear={() => { setAdvisorId(""); setStatus(""); setFromDate(""); setToDate(""); setSelected(null); }}
              >
                <DropDown label="Advisor" value={advisorId} onChange={(event) => setAdvisorId(event.target.value)}>
                  <option value="">All advisors</option>
                  {list?.advisors.map((advisor) => <option key={advisor.id} value={advisor.id}>{`${advisor.fullName} · ${advisor.email}`}</option>)}
                </DropDown>
                <DropDown label="Status" value={status} onChange={(event) => setStatus(event.target.value)}>
                  <option value="">All statuses</option>
                  <option value="pending">Pending</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                </DropDown>
                <TextField label="Submitted from" type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} />
                <TextField label="Submitted to" type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} />
              </FilterMenu>
              <SecondaryButton type="submit">Search</SecondaryButton>
            </>}
          />
        </form>

        {!list && !error ? <Alert>Loading removal requests…</Alert> : null}
        {list && list.rows.length === 0 ? <EmptyState>No removal requests match this search.</EmptyState> : null}
        {list && list.rows.length > 0 ? (
          <div className="overflow-x-auto rounded-xl border border-hairline bg-canvas shadow-[var(--shadow-card)]">
            <table className="w-full border-collapse text-left text-sm">
              <caption className="sr-only">Mandatory-course removal requests</caption>
              <thead className="bg-surface-soft text-caption uppercase tracking-[0.04em] text-muted">
                <tr>{["Student", "Course", "Advisor", "Status", "Submitted", ""].map((label) => <th key={label || "action"} scope="col" className="px-4 py-3 font-medium">{label}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {list.rows.map((row) => {
                  const isSelected = selected?.id === row.id;
                  return (
                    <tr
                      key={row.id}
                      className={cx(
                        "transition-colors duration-[var(--motion-fast)]",
                        isSelected ? "bg-primary-container/35" : "hover:bg-surface-hover/60"
                      )}
                    >
                      <td className="px-4 py-3 font-medium text-ink">{row.studentName}<span className="block text-caption font-normal tabular-nums text-muted">{row.studentId}</span></td>
                      <td className="px-4 py-3 font-medium text-ink">{row.courseCode}<span className="block text-caption font-normal text-muted">{row.courseTitle}</span></td>
                      <td className="px-4 py-3 text-body">{row.advisorName}<span className="block text-caption text-muted">{row.advisorEmail}</span></td>
                      <td className="px-4 py-3"><StatusBadge dot tone={removalStatusTone(row.status)}>{humanizeLabel(row.status)}</StatusBadge></td>
                      <td className="px-4 py-3 tabular-nums text-body">{formatCairoDateTime(row.submittedAt)}</td>
                      <td className="px-4 py-3 text-right">
                        <SecondaryButton size="sm" onClick={() => { setSelected(row); setNote(row.coordinatorNote ?? ""); setMessage(""); }}>
                          {isSelected ? "Viewing" : "View details"}
                        </SecondaryButton>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : null}

        {selected ? (
          <section className="space-y-4 rounded-xl border border-hairline bg-canvas p-6 shadow-[var(--shadow-card)]" aria-labelledby="removal-details-heading">
            <SectionHeading
              id="removal-details-heading"
              title={`${selected.courseCode} · ${selected.studentName}`}
              description={`${selected.termLabel} · ${selected.advisorName} · ${selected.advisorEmail}`}
              actions={
                <SecondaryButton size="sm" onClick={() => setSelected(null)}>
                  Close
                </SecondaryButton>
              }
            />
            <dl className="grid gap-4 rounded-lg border border-hairline bg-surface-soft p-4 sm:grid-cols-2">
              <div><dt className="text-caption text-muted">Reason</dt><dd className="mt-1 text-sm font-medium text-ink">{humanizeLabel(selected.reason)}</dd></div>
              <div>
                <dt className="text-caption text-muted">Status</dt>
                <dd className="mt-1">
                  <StatusBadge dot tone={removalStatusTone(selected.status)}>{humanizeLabel(selected.status)}</StatusBadge>
                </dd>
              </div>
              <div className="sm:col-span-2"><dt className="text-caption text-muted">Advisor explanation</dt><dd className="mt-1 text-sm text-ink">{selected.explanation}</dd></div>
            </dl>
            {selected.status === "pending" ? (
              <>
                <label className="block text-sm font-medium text-ink">
                  Response note
                  <textarea
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    placeholder="Provide a response note for the Advisor (at least 3 characters)…"
                    className="mt-2 min-h-24 w-full rounded-lg border border-hairline bg-canvas px-4 py-3 text-sm font-normal text-ink placeholder:text-muted focus-visible:border-primary focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus-ring"
                  />
                </label>
                <div className="flex flex-wrap justify-end gap-2">
                  <SecondaryButton disabled={busy || note.trim().length < 3} onClick={() => void decide("rejected")}>Reject</SecondaryButton>
                  <CreateSomethingButton
                    showIcon={false}
                    label={busy ? "Saving…" : "Approve"}
                    disabled={busy || note.trim().length < 3}
                    onClick={() => void decide("approved")}
                  />
                </div>
              </>
            ) : selected.coordinatorNote ? <Alert tone="info">Response note: {selected.coordinatorNote}</Alert> : null}
          </section>
        ) : null}
      </div>
    </PageShell>
  );
}
