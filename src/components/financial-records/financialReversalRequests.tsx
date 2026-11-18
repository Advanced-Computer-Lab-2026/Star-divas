"use client";

import { useEffect, useState } from "react";
import Alert from "@/components/ui/alert";
import DropDown from "@/components/ui/dropDown";
import EmptyState from "@/components/ui/emptyState";
import SecondaryButton from "@/components/ui/secondaryButton";
import TextField from "@/components/ui/textField";
import PageHeader from "@/components/shared/pageHeader";
import PageShell from "@/components/shared/pageShell";
import { FINANCIAL_REVERSAL_REQUEST_STATUSES } from "@/constants/financialReversals";
import type { FinancialReversalWorkspace } from "@/types/financialReversalRequest.types";
import { formatCairoDateTime, humanizeLabel } from "@/utils/format.utils";
import { formatWalletAmount } from "@/utils/wallet.utils";

export default function FinancialReversalRequests({ initialStudentId = "" }: { initialStudentId?: string }) {
  const [studentInput, setStudentInput] = useState(initialStudentId);
  const [studentId, setStudentId] = useState(initialStudentId);
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [chargePage, setChargePage] = useState(1);
  const [data, setData] = useState<FinancialReversalWorkspace | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(false);
  const [selectedCharge, setSelectedCharge] = useState("");
  const [reason, setReason] = useState("");
  const [reviewing, setReviewing] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({ page: String(page), chargePage: String(chargePage) });
    if (studentId) params.set("studentId", studentId);
    if (status) params.set("status", status);
    fetch(`/api/financial-reversal-requests?${params}`, { cache: "no-store" })
      .then(async response => {
        if (response.status === 401) window.location.replace("/api/auth/logout");
        const result = await response.json().catch(() => null);
        if (!response.ok || !result?.data) throw new Error(result?.error ?? "Unable to load refund and cancellation requests.");
        return result.data as FinancialReversalWorkspace;
      })
      .then(result => { if (!cancelled) { setData(result); setError(""); } })
      .catch(caught => { if (!cancelled) setError(caught instanceof Error ? caught.message : "Unable to load requests."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [studentId, status, page, chargePage, reload]);

  function refresh() { setLoading(true); setReload(value => value + 1); }
  async function mutate(url: string, body: object, message: string, method: "POST" | "PATCH") {
    setBusy(true); setError(""); setSuccess("");
    try {
      const response = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (response.status === 401) window.location.replace("/api/auth/logout");
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.success) {
        if (response.status === 409) refresh();
        throw new Error(result?.error ?? "The request could not be saved.");
      }
      setSuccess(message); setSelectedCharge(""); setReason(""); setReviewing(""); setNote(""); refresh();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "The request could not be saved."); }
    finally { setBusy(false); }
  }

  return <PageShell>
    <PageHeader title="Refund and cancellation requests" description="Request a refund to the student's wallet or cancellation of an unpaid deferred charge. Coordinator approval executes the reversal immediately."
      actions={<SecondaryButton onClick={refresh} disabled={busy || loading}>Refresh requests</SecondaryButton>} />
    <div className="mt-8 space-y-section">
      <form className="grid gap-4 rounded-md border border-hairline bg-canvas p-4 md:grid-cols-3" onSubmit={event => {
        event.preventDefault(); setStudentId(studentInput.trim()); setPage(1); setChargePage(1); setReviewing(""); refresh();
      }}>
        {data?.canFilterStudents ? <TextField label="Student ID" value={studentInput} onChange={event => setStudentInput(event.target.value)} disabled={busy || loading} /> : null}
        <DropDown label="Request status" value={status} onChange={event => { setStatus(event.target.value); setPage(1); setReviewing(""); refresh(); }}
          disabled={busy || loading} options={[{ label: "All statuses", value: "" }, ...FINANCIAL_REVERSAL_REQUEST_STATUSES.map(value => ({ label: humanizeLabel(value), value }))]} />
        {data?.canFilterStudents ? <div className="flex items-end"><SecondaryButton type="submit" disabled={busy || loading}>Apply student filter</SecondaryButton></div> : null}
      </form>
      {loading ? <Alert>Loading refund and cancellation requests...</Alert> : null}
      {error ? <Alert tone="error"><div className="flex flex-wrap items-center justify-between gap-3"><span>{error}</span><SecondaryButton onClick={refresh} disabled={busy}>Retry</SecondaryButton></div></Alert> : null}
      {success ? <Alert tone="success">{success}</Alert> : null}
      {data?.canSubmit ? <section className="space-y-4" aria-labelledby="eligible-reversal-charges">
        <h2 id="eligible-reversal-charges" className="text-title-lg font-normal text-ink">Payments and deferred charges</h2>
        {!loading && data.charges.length === 0 ? <EmptyState title="No eligible charges">Paid extra-hours payments and unpaid deferred charges appear here.</EmptyState> : null}
        <ul className="space-y-4">{data.charges.map(charge => <li key={charge.id} className="space-y-3 rounded-md border border-hairline bg-canvas p-4">
          <p className="break-all text-sm text-ink">{charge.studentId} - {charge.referenceNumber}</p>
          <p className="text-sm text-body">{charge.action === "refund" ? "Refund to wallet" : "Cancel deferred charge"} - EGP {formatWalletAmount(charge.amount)} - {humanizeLabel(charge.settlementOption)}</p>
          {selectedCharge === charge.id ? <form className="space-y-3" onSubmit={event => {
            event.preventDefault(); void mutate("/api/financial-reversal-requests", { financialRecordId: charge.id, reason }, "Request submitted. Coordinators have been notified.", "POST");
          }}>
            <TextField label="Request reason" value={reason} onChange={event => setReason(event.target.value)} maxLength={1000} required disabled={busy} />
            <div className="flex flex-wrap gap-2"><SecondaryButton type="submit" disabled={busy || loading || !reason.trim()}>Submit request</SecondaryButton><SecondaryButton onClick={() => setSelectedCharge("")} disabled={busy}>Cancel</SecondaryButton></div>
          </form> : <SecondaryButton onClick={() => { setSelectedCharge(charge.id); setReason(""); }} disabled={busy || loading || Boolean(charge.pendingRequestId)}>
            {charge.pendingRequestId ? "Request pending" : "Request refund or cancellation"}
          </SecondaryButton>}
        </li>)}</ul>
        <div className="flex flex-wrap items-center gap-3"><span className="text-sm text-muted">Charges page {data.chargePage} of {data.chargeTotalPages}</span>
          <SecondaryButton disabled={busy || loading || chargePage <= 1} onClick={() => { setChargePage(value => value - 1); refresh(); }}>Previous charges</SecondaryButton>
          <SecondaryButton disabled={busy || loading || chargePage >= data.chargeTotalPages} onClick={() => { setChargePage(value => value + 1); refresh(); }}>Next charges</SecondaryButton>
        </div>
      </section> : null}
      <section className="space-y-4" aria-labelledby="reversal-history">
        <h2 id="reversal-history" className="text-title-lg font-normal text-ink">Request history</h2>
        {!loading && data?.requests.length === 0 ? <EmptyState title="No reversal requests">Requests matching your access and filters appear here.</EmptyState> : null}
        <ul className="space-y-4">{data?.requests.map(request => <li key={request.id} className="space-y-3 rounded-md border border-hairline bg-canvas p-4">
          <h3 className="break-all text-base font-medium text-ink">{request.studentId} - {request.referenceNumber}</h3>
          <p className="text-sm text-body">{humanizeLabel(request.status)} - {request.action === "refund" ? "Refund" : "Cancellation"} - EGP {formatWalletAmount(request.amount)}</p>
          <p className="text-sm text-muted">Requested by {request.requestedByName} ({humanizeLabel(request.requestedByRole)}) - {formatCairoDateTime(request.submittedAt)}</p>
          <p className="whitespace-pre-wrap break-words text-sm text-body">Reason: {request.reason}</p>
          {request.responseNote ? <p className="whitespace-pre-wrap break-words text-sm text-body">Response: {request.responseNote}</p> : null}
          {request.resolvedAt ? <p className="text-sm text-muted">Resolved by {request.resolvedByName ?? "Staff"} - {formatCairoDateTime(request.resolvedAt)}</p> : null}
          {data.canReview && request.status === "pending" ? reviewing === request.id ? <form className="space-y-3" onSubmit={event => event.preventDefault()}>
            <TextField label="Coordinator response note" required maxLength={1000} value={note} onChange={event => setNote(event.target.value)} disabled={busy} />
            <Alert>Approval immediately executes this {request.action === "refund" ? "refund to wallet" : "deferred-charge cancellation"}.</Alert>
            <div className="flex flex-wrap gap-2">
              <SecondaryButton disabled={busy || loading || !note.trim()} onClick={() => void mutate(`/api/financial-reversal-requests/${request.id}/decision`, { decision: "approved", note }, "Request approved and reversal completed.", "PATCH")}>Approve and execute</SecondaryButton>
              <SecondaryButton disabled={busy || loading || !note.trim()} tone="danger" onClick={() => void mutate(`/api/financial-reversal-requests/${request.id}/decision`, { decision: "rejected", note }, "Request rejected.", "PATCH")}>Reject request</SecondaryButton>
              <SecondaryButton disabled={busy} onClick={() => setReviewing("")}>Close review</SecondaryButton>
            </div>
          </form> : <SecondaryButton onClick={() => { setReviewing(request.id); setNote(""); }} disabled={busy || loading}>Review reversal request</SecondaryButton> : null}
        </li>)}</ul>
        {data ? <div className="flex flex-wrap items-center gap-3"><span className="text-sm text-muted">Requests page {data.page} of {data.totalPages}</span>
          <SecondaryButton disabled={busy || loading || page <= 1} onClick={() => { setPage(value => value - 1); setReviewing(""); refresh(); }}>Previous requests</SecondaryButton>
          <SecondaryButton disabled={busy || loading || page >= data.totalPages} onClick={() => { setPage(value => value + 1); setReviewing(""); refresh(); }}>Next requests</SecondaryButton>
        </div> : null}
      </section>
    </div>
  </PageShell>;
}
