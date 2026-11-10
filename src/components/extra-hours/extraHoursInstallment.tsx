"use client";
import { useEffect, useState } from "react";
import Alert from "@/components/ui/alert";
import SecondaryButton from "@/components/ui/secondaryButton";
import type { ApprovedExtraHours } from "@/types/studentExtraHours.types";
import type { InstallmentPreview } from "@/types/extraHoursPayment.types";
import { formatWalletAmount } from "@/utils/wallet.utils";
import { formatCairoDateTime } from "@/utils/format.utils";

type State = { key: string; data: InstallmentPreview } | { key: string; error: string };
export default function ExtraHoursInstallment({ request, onLockChange }: { request: ApprovedExtraHours; onLockChange?: (locked: boolean) => void }) {
  const active = request.settlementStatus === "deferredToNextInstallment" || (request.paymentChoice === "nextInstallment" && request.settlementStatus === "awaitingPaymentChoice" && !request.gatewayPending);
  const [state, setState] = useState<State | null>(null);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);
  const key = `${request.id}:${request.paymentChoiceVersion}:${request.settlementStatus}:${revision}`;
  const current = state?.key === key ? state : null;
  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(`/api/extra-hours/${request.id}/installment`, { credentials: "same-origin", cache: "no-store", signal: controller.signal });
        const result = await response.json() as { data?: InstallmentPreview; error?: string };
        if (!controller.signal.aborted) setState(response.ok && result.data ? { key, data: result.data } : { key, error: result.error ?? "Unable to load your next installment." });
      } catch { if (!controller.signal.aborted) setState({ key, error: "Unable to load installment details. Check your connection and retry." }); }
    }
    void load(); return () => controller.abort();
  }, [active, request.id, key]);
  if (!active) return null;
  async function confirm() {
    if (!current || !("data" in current) || current.data.state !== "available" || busy || blocked) return;
    setBusy(true); onLockChange?.(true); setError(null);
    try {
      const response = await fetch(`/api/extra-hours/${request.id}/installment`, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expectedVersion: request.paymentChoiceVersion, installmentId: current.data.installment.id, installmentVersion: current.data.installment.version }) });
      const result = await response.json() as { data?: { status: string }; error?: string };
      if (response.ok && result.data?.status === "deferredToNextInstallment") window.location.reload();
      else { setError(result.error ?? "Confirmation could not be completed. Refresh before retrying."); setBlocked(true); }
    } catch { setError("Confirmation outcome is unknown. Refresh to check the request before retrying."); setBlocked(true); }
    finally { setBusy(false); }
  }
  return <section aria-label="Next installment confirmation" aria-busy={busy || !current} className="space-y-4 border-t border-hairline pt-4">
    {!current && <Alert>Loading installment details…</Alert>}
    {current && "error" in current && <><Alert tone="error">{current.error}</Alert><SecondaryButton size="sm" onClick={() => setRevision(value => value + 1)}>Retry installment details</SecondaryButton></>}
    {current && "data" in current && current.data.state === "unavailable" && <Alert tone="info">{current.data.message}</Alert>}
    {current && "data" in current && current.data.state === "available" && <>
      <p className="text-base font-medium text-ink">Confirm your next university installment</p>
      <dl className="grid gap-4 text-sm text-body sm:grid-cols-2">
        <div><dt className="text-muted">Installment</dt><dd className="break-words">{current.data.installment.label}</dd></div>
        <div><dt className="text-muted">Due date (Cairo)</dt><dd>{formatCairoDateTime(current.data.installment.dueAt)}</dd></div>
        <div><dt className="text-muted">Amount to add</dt><dd>{formatWalletAmount(current.data.amount)}</dd></div>
      </dl>
      <p className="text-sm text-body">Confirmation creates an outstanding charge on this installment and activates your approved extra hours. Your wallet will not be debited. This amount remains unpaid.</p>
      <SecondaryButton size="sm" onClick={confirm} disabled={busy || blocked}>{busy ? "Confirming…" : "Confirm next installment"}</SecondaryButton>
    </>}
    {current && "data" in current && current.data.state === "confirmed" && <>
      <Alert tone="info">Deferred to next installment. This is an outstanding charge, not a paid receipt. Your approved extra hours are active.</Alert>
      <dl className="grid gap-4 text-sm text-body sm:grid-cols-2">
        <div><dt className="text-muted">Installment</dt><dd className="break-words">{current.data.confirmation.installment.label}</dd></div>
        <div><dt className="text-muted">Due date (Cairo)</dt><dd>{formatCairoDateTime(current.data.confirmation.installment.dueAt)}</dd></div>
        <div><dt className="text-muted">Amount due</dt><dd>{formatWalletAmount(current.data.confirmation.amount)}</dd></div>
        <div><dt className="text-muted">Confirmed</dt><dd>{formatCairoDateTime(current.data.confirmation.confirmedAt)}</dd></div>
        <div><dt className="text-muted">Confirmation reference</dt><dd className="break-all">{current.data.confirmation.reference}</dd></div>
      </dl>
    </>}
    {error && <Alert tone="error">{error}</Alert>}
  </section>;
}
