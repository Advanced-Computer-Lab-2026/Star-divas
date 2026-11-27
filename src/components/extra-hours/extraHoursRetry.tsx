"use client";
import { useState } from "react";
import Alert from "@/components/ui/alert";
import SecondaryButton from "@/components/ui/secondaryButton";
import { TextField } from "@/components/ui/textField";
import type { ApprovedExtraHours } from "@/types/studentExtraHours.types";
import { formatWalletAmount } from "@/utils/wallet.utils";

export default function ExtraHoursRetry({ request }: { request: ApprovedExtraHours }) {
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false), [blocked, setBlocked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!["failed", "cancelled"].includes(request.settlementStatus) || request.paymentChoice !== "payNow" ||
      request.settlementOption !== null || !request.gatewayAttemptId || request.paymentReconciliationRequired) return null;
  async function retry(event: React.FormEvent) {
    event.preventDefault(); if (busy || blocked) return;
    setBusy(true); setError(null);
    try {
      const response = await fetch(`/api/extra-hours/${request.id}/retry`, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expectedVersion: request.paymentChoiceVersion, attemptId: request.gatewayAttemptId, phone }) });
      const result = await response.json() as { data?: { status?: string; checkoutUrl?: string }; error?: string };
      if (!response.ok || !result.data) { setError(result.error ?? "Retry could not be confirmed. Refresh before trying again."); setBlocked(response.status !== 400); }
      else if (result.data.status === "paid") window.location.reload();
      else if (result.data.checkoutUrl && new URL(result.data.checkoutUrl).origin === "https://accept.paymob.com") window.location.assign(result.data.checkoutUrl);
      else throw new Error("Unconfirmed retry response.");
    } catch { setError("Retry outcome is unknown. Refresh to check the request before trying again."); setBlocked(true); }
    finally { setBusy(false); }
  }
  return <form onSubmit={retry} aria-busy={busy} className="space-y-4 border-t border-hairline pt-4">
    <p className="text-base font-medium text-ink">Retry gateway payment</p>
    <p className="text-sm text-body">Your previous attempt {request.settlementStatus === "cancelled" ? "was cancelled" : "failed"}. Retry the full {formatWalletAmount(request.totalCost)} through Paymob. Previous attempts stay in your history; your wallet will not be debited.</p>
    <fieldset disabled={busy || blocked} className="space-y-4">
      <legend className="sr-only">Gateway retry details</legend>
      <TextField label="Billing phone number" type="tel" autoComplete="tel" required value={phone} pattern="\+?[0-9]{10,15}" onChange={event => setPhone(event.target.value)} />
      <SecondaryButton size="sm" type="submit">{busy ? "Preparing retry…" : "Retry Paymob payment"}</SecondaryButton>
    </fieldset>
    {error && <Alert tone="error">{error}</Alert>}
  </form>;
}
