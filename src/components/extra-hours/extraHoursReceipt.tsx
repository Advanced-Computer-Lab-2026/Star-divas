"use client";
import { useState } from "react";
import SecondaryButton from "@/components/ui/secondaryButton";
import Alert from "@/components/ui/alert";
import type { ExtraHoursReceipt } from "@/types/extraHoursReceipt.types";
import type { ApprovedExtraHours } from "@/types/studentExtraHours.types";
import { formatCairoDateTime } from "@/utils/format.utils";
import { formatWalletAmount } from "@/utils/wallet.utils";

export default function ExtraHoursReceiptView({ request }: { request: ApprovedExtraHours }) {
  const [receipt, setReceipt] = useState<ExtraHoursReceipt | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  if (!["paid", "deferredToNextInstallment"].includes(request.settlementStatus) || request.paymentReconciliationRequired) return null;
  const label = request.settlementStatus === "paid" ? "payment receipt" : "deferred-payment confirmation";
  async function load(download: boolean) {
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/extra-hours/${request.id}/receipt?format=${download ? "pdf" : "json"}`, { cache: "no-store" });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.error ?? "Your document is unavailable. Try again.");
      }
      if (download) {
        const url = URL.createObjectURL(await response.blob());
        const anchor = document.createElement("a"); anchor.href = url;
        anchor.download = `extra-hours-${request.settlementStatus === "paid" ? "receipt" : "confirmation"}-${request.id}.pdf`;
        document.body.append(anchor); anchor.click(); anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      } else { setReceipt((await response.json()).data); }
    } catch (failure) { setReceipt(null); setError(failure instanceof Error ? failure.message : "Unable to load document."); }
    finally { setBusy(false); }
  }
  return <section aria-label={label} className="space-y-4 border-t border-hairline pt-4">
    <div className="flex flex-wrap gap-4">
      <SecondaryButton disabled={busy} onClick={() => load(false)}>View {label}</SecondaryButton>
      <SecondaryButton disabled={busy} onClick={() => load(true)}>Download {label} (PDF)</SecondaryButton>
    </div>
    {busy && <p role="status" className="text-sm text-muted">Preparing your document…</p>}
    {error && <Alert tone="error">{error}</Alert>}
    {receipt && <div className="space-y-4 text-sm text-body">
      <p className="font-medium text-ink">{receipt.kind === "paid" ? "Payment receipt · Paid" : "Deferred-payment confirmation · Unpaid / outstanding"}</p>
      <dl className="grid gap-4 sm:grid-cols-2">
        <div><dt>Student ID</dt><dd>{receipt.studentId}</dd></div>
        <div><dt>Transaction reference</dt><dd className="break-all">{receipt.reference}</dd></div>
        <div><dt>Payment method</dt><dd>{receipt.method === "gateway" ? "Paymob gateway" : receipt.method === "wallet" ? "Wallet" : "University installment"}</dd></div>
        <div><dt>{receipt.kind === "paid" ? "Amount paid" : "Amount due"}</dt><dd>{formatWalletAmount(receipt.amount)}</dd></div>
        <div><dt>Confirmation date</dt><dd>{formatCairoDateTime(receipt.confirmedAt)}</dd></div>
        {receipt.installment && <><div><dt>Related installment</dt><dd className="break-words">{receipt.installment.label}</dd></div>
          <div><dt>Due date</dt><dd>{formatCairoDateTime(receipt.installment.dueAt)}</dd></div></>}
      </dl>
      {receipt.kind === "deferred" && <p>This confirms an outstanding charge. It is not proof of payment.</p>}
    </div>}
  </section>;
}
