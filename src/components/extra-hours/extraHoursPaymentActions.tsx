"use client";
import { useState } from "react";
import Alert from "@/components/ui/alert";
import SecondaryButton from "@/components/ui/secondaryButton";
import { TextField } from "@/components/ui/textField";
import type { ApprovedExtraHours } from "@/types/studentExtraHours.types";
import { formatWalletAmount } from "@/utils/wallet.utils";

export default function ExtraHoursPaymentActions({ request, onLockChange }: { request: ApprovedExtraHours; onLockChange: (locked: boolean) => void }) {
  const [method, setMethod] = useState<"wallet" | "gateway" | null>(null);
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);
  if (request.gatewayPending || request.paymentReconciliationRequired) return <Alert tone="info">Awaiting Paymob confirmation. Refresh to check the result. Do not start a second payment; contact university administration if it remains pending.</Alert>;
  if (request.paymentChoice !== "payNow" || request.settlementStatus !== "awaitingPaymentChoice") return null;
  async function pay(event: React.FormEvent) {
    event.preventDefault();
    if (!method || busy || blocked) return;
    setBusy(true); onLockChange(true); setError(null);
    try {
      const response = await fetch(`/api/extra-hours/${request.id}/pay`, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ method, expectedVersion: request.paymentChoiceVersion, ...(method === "gateway" ? { phone } : {}) }) });
      const result = await response.json() as { data?: { status?: string; checkoutUrl?: string }; error?: string };
      if (!response.ok || !result.data) {
        setError(result.error ?? "Payment could not be confirmed. Refresh before retrying.");
        if ([401, 403, 409, 503].includes(response.status)) setBlocked(true);
        else onLockChange(false);
      } else if (result.data.status === "paid") window.location.reload();
      else if (result.data.checkoutUrl && new URL(result.data.checkoutUrl).origin === "https://accept.paymob.com") window.location.assign(result.data.checkoutUrl);
      else throw new Error("Unconfirmed payment response.");
    } catch {
      setError("Payment outcome is not confirmed. Refresh to check its status before trying again.");
      setBlocked(true); // A lost response is not proof of a failed payment.
    } finally { setBusy(false); }
  }
  return <form onSubmit={pay} className="space-y-4 border-t border-hairline pt-4" aria-busy={busy}>
    <p className="text-base font-medium text-ink">Pay the full approved amount: {formatWalletAmount(request.totalCost)}</p>
    <fieldset disabled={busy || blocked} className="space-y-4">
      <legend className="text-sm text-muted">Choose a payment method</legend>
      <div className="flex flex-wrap gap-2">
        <SecondaryButton size="sm" aria-pressed={method === "wallet"} onClick={() => setMethod("wallet")}>Wallet</SecondaryButton>
        <SecondaryButton size="sm" aria-pressed={method === "gateway"} onClick={() => setMethod("gateway")}>Paymob sandbox</SecondaryButton>
      </div>
      {method === "wallet" && <p className="text-sm text-body">Confirming will deduct {formatWalletAmount(request.totalCost)} from your wallet. Your balance must cover the full amount.</p>}
      {method === "gateway" && <>
        <p className="text-sm text-body">You will enter payment details on Paymob’s secure sandbox page. Your approved hours become active after Paymob confirms payment.</p>
        <TextField label="Billing phone number" type="tel" autoComplete="tel" required value={phone} pattern="\+?[0-9]{10,15}"
          onChange={event => setPhone(event.target.value)} helperText="Used by Paymob for this checkout; it is not added to your profile." />
      </>}
      {method && <SecondaryButton type="submit" size="sm" disabled={busy}>{busy ? "Confirming…" : method === "wallet" ? "Confirm wallet payment" : "Continue to Paymob"}</SecondaryButton>}
    </fieldset>
    {error && <Alert tone="error">{error}</Alert>}
  </form>;
}
