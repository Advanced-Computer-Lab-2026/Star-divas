"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import PageShell from "@/components/shared/pageShell";
import PageHeader from "@/components/shared/pageHeader";
import Alert from "@/components/ui/alert";
import EmptyState from "@/components/ui/emptyState";
import { DropDown } from "@/components/ui/dropDown";
import FilterMenu from "@/components/ui/filterMenu";
import SecondaryButton, { secondaryButtonClasses } from "@/components/ui/secondaryButton";
import { FINANCIAL_RECORD_STATUSES, SETTLEMENT_OPTIONS } from "@/constants";
import type { StudentPaymentsPage } from "@/types/studentPayments.types";
import { formatCairoDateTime, humanizeLabel } from "@/utils/format.utils";
import { formatWalletAmount } from "@/utils/wallet.utils";

export default function StudentPaymentsView() {
  const [method, setMethod] = useState(""), [status, setStatus] = useState("");
  const [cursors, setCursors] = useState<(string | null)[]>([null]), [revision, setRevision] = useState(0);
  const [state, setState] = useState<{ key: string; data?: StudentPaymentsPage; error?: string; status?: number } | null>(null);
  const cursor = cursors.at(-1), query = new URLSearchParams({ limit: "10", ...(method ? { method } : {}), ...(status ? { status } : {}), ...(cursor ? { cursor } : {}) }).toString();
  const key = query + ":" + revision, current = state?.key === key ? state : null;
  function refresh() { setCursors([null]); setRevision(value => value + 1); }
  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch(`/api/extra-hours/payments/me?${query}`, { cache: "no-store", signal: controller.signal });
        const result = await response.json();
        if (!controller.signal.aborted) setState(response.ok && result.data ? { key, data: result.data } : { key, error: result.error ?? "Unable to load payment history.", status: response.status });
      } catch { if (!controller.signal.aborted) setState({ key, error: "Unable to load payment history. Check your connection and retry." }); }
    })();
    return () => controller.abort();
  }, [query, key]);
  return <PageShell>
    <PageHeader kicker="My account" title="Payment and charge history" description="Your extra-hours financial records, newest first. Each record retains its settlement option and status."
      actions={<><Link href="/student/wallet" className={secondaryButtonClasses({ size: "sm" })}>My wallet</Link><SecondaryButton size="sm" onClick={refresh} disabled={!current}>Refresh</SecondaryButton></>} />
    <section aria-label="Payment history filters" className="flex justify-end py-section">
      <FilterMenu activeCount={Number(Boolean(method)) + Number(Boolean(status))} onClear={() => { setMethod(""); setStatus(""); setCursors([null]); }}>
      <DropDown label="Settlement option" value={method} options={[{ label: "All settlement options", value: "" }, ...SETTLEMENT_OPTIONS.map(value => ({ value, label: humanizeLabel(value) }))]}
        onChange={event => { setMethod(event.target.value); setCursors([null]); }} />
      <DropDown label="Record status" value={status} options={[{ label: "All statuses", value: "" }, ...FINANCIAL_RECORD_STATUSES.map(value => ({ value, label: humanizeLabel(value) }))]}
        onChange={event => { setStatus(event.target.value); setCursors([null]); }} />
      </FilterMenu>
    </section>
    <section aria-label="Extra-hours payment and charge records" aria-busy={!current} className="space-y-4 pb-section">
      <p className="text-sm text-muted">Records marked Deferred are unpaid. Failed or cancelled records are not successful payments. General wallet credits and debits are available in My wallet.</p>
      {!current && <Alert>Loading payment and charge history…</Alert>}
      {current?.error && <><Alert tone="error">{current.error}</Alert>
        {current.status === 401 ? <Link href="/login" className={secondaryButtonClasses({ size: "sm" })}>Sign in</Link> : current.status === 403 ?
          <Link href="/" className={secondaryButtonClasses({ size: "sm" })}>Back to workspace</Link> : <SecondaryButton size="sm" onClick={refresh}>Retry</SecondaryButton>}</>}
      {current?.data && <>
        {current.data.items.length ? current.data.items.map(record => <article key={record.id} className="min-w-0 space-y-4 rounded-md border border-hairline bg-canvas p-6">
          <h2 className="text-title-md font-semibold text-ink">{humanizeLabel(record.recordType)} · {humanizeLabel(record.status)}</h2>
          <dl className="grid gap-4 text-sm text-body sm:grid-cols-2">
            <div><dt className="text-muted">Amount</dt><dd>{formatWalletAmount(record.amount)}</dd></div>
            <div><dt className="text-muted">Settlement option</dt><dd>{humanizeLabel(record.method)}</dd></div>
            <div><dt className="text-muted">Status</dt><dd>{humanizeLabel(record.status)}</dd></div>
            <div><dt className="text-muted">Recorded date</dt><dd>{formatCairoDateTime(record.createdAt)}</dd></div>
            <div><dt className="text-muted">Transaction / charge reference</dt><dd className="break-all">{record.reference}</dd></div>
            <div><dt className="text-muted">Related request</dt><dd className="break-all">{record.requestId}</dd></div>
            {record.installment && <div><dt className="text-muted">Related installment</dt><dd className="break-words">{record.installment}</dd></div>}
            {record.confirmedAt && <div><dt className="text-muted">Confirmation date</dt><dd>{formatCairoDateTime(record.confirmedAt)}</dd></div>}
            {record.reversedAt && <div><dt className="text-muted">Reversal date</dt><dd>{formatCairoDateTime(record.reversedAt)}</dd></div>}
          </dl>
          {record.recordType === "deferredCharge" && <p className="text-sm text-body">Deferred charge · {record.status === "cancelled" ? "Cancelled; this is not a payment." : record.status === "deferred" ? "Unpaid / outstanding; this is not a paid receipt." : "This record was created as a deferred charge. Its current status is shown above."}</p>}
          {record.status === "refunded" && record.recordType === "payment" && <p className="text-sm text-body">This historical payment is marked refunded. Any separate refund record is shown independently.</p>}
          {record.recordType === "refund" && <p className="text-sm text-body">Refund record; this is not a new payment charge.</p>}
          {record.reversalReason && <p className="whitespace-pre-wrap break-words text-sm text-body">Reversal reason: {record.reversalReason}</p>}
        </article>) : <EmptyState title="No matching payment or charge records">No extra-hours financial records match your selection. Choose All settlement options and All statuses to see your complete history.</EmptyState>}
        {(cursors.length > 1 || current.data.nextCursor) && <nav aria-label="Payment and charge history pages" className="flex flex-wrap items-center gap-4">
          <SecondaryButton size="sm" disabled={cursors.length === 1} onClick={() => setCursors(value => value.slice(0, -1))}>Previous</SecondaryButton>
          <span className="text-sm text-muted">Page {cursors.length}</span>
          <SecondaryButton size="sm" disabled={!current.data.nextCursor} onClick={() => setCursors(value => [...value, current.data!.nextCursor])}>Next</SecondaryButton>
        </nav>}
      </>}
    </section>
  </PageShell>;
}
