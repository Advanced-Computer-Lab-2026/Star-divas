"use client";
import { useId, useState } from "react";
import Link from "next/link";
import Alert from "@/components/ui/alert";
import SecondaryButton, { secondaryButtonClasses } from "@/components/ui/secondaryButton";
import type { ExtraHoursPaymentChoice } from "@/constants";
import type { ApprovedExtraHours } from "@/types/studentExtraHours.types";
import ExtraHoursPaymentActions from "./extraHoursPaymentActions";
import ExtraHoursInstallment from "./extraHoursInstallment";

export default function ExtraHoursPaymentChoiceForm({ request }: { request: ApprovedExtraHours }) {
  const group = useId();
  const [choice, setChoice] = useState<ExtraHoursPaymentChoice | null>(request.paymentChoice);
  const [saved, setSaved] = useState({ choice: request.paymentChoice, version: request.paymentChoiceVersion });
  const [busy, setBusy] = useState(false);
  const [paymentLocked, setPaymentLocked] = useState(Boolean(request.gatewayPending));
  const [feedback, setFeedback] = useState<{ error: boolean; message: string; status?: number } | null>(null);
  if (request.settlementStatus !== "awaitingPaymentChoice" || request.settlementOption !== null || request.paymentReconciliationRequired) return null;
  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!choice || busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      const response = await fetch(`/api/extra-hours/${request.id}/choice`, { method: "PATCH", credentials: "same-origin",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ choice, expectedVersion: saved.version }) });
      const result = await response.json() as { data?: { choice: ExtraHoursPaymentChoice; version: number }; error?: string };
      if (!response.ok || !result.data) {
        setFeedback({ error: true, message: result.error ?? "Unable to save your payment choice.", status: response.status });
      } else {
        setSaved(result.data);
        setFeedback({ error: false, message: "Your choice is saved. No payment or installment charge has been made." });
      }
    } catch {
      setFeedback({ error: true, message: "Unable to save your choice. Check your connection and refresh the requests before retrying." });
    } finally { setBusy(false); }
  }
  return <div className="space-y-4"><form onSubmit={save} className="space-y-4 border-t border-hairline pt-4" aria-busy={busy}>
    <fieldset disabled={busy || paymentLocked || feedback?.status === 409 || feedback?.status === 401 || feedback?.status === 403} className="space-y-3">
      <legend className="text-base font-medium text-ink">How would you like to settle this request?</legend>
      <p id={group + "-help"} className="text-sm text-muted">Choose an option first. Your request stays awaiting payment choice until payment or installment confirmation is completed.</p>
      {([
        ["payNow", "Pay now", "Use your wallet or Paymob to pay the approved amount."],
        ["nextInstallment", "Next university installment", "Add the approved amount to your next installment after confirmation."],
      ] as const).map(([value, label, description]) => <label key={value} className="flex min-h-11 cursor-pointer items-start gap-3 rounded-md border border-hairline p-4 text-sm text-body">
        <input type="radio" name={group} value={value} checked={choice === value} aria-describedby={group + "-help"}
          onChange={() => { setChoice(value); setFeedback(null); }} className="mt-1 accent-primary focus-visible:outline-2 focus-visible:outline-info-border" />
        <span><span className="block font-medium text-ink">{label}</span><span className="block">{description}</span></span>
      </label>)}
      <SecondaryButton type="submit" size="sm" disabled={!choice || choice === saved.choice}>{busy ? "Saving…" : "Save payment choice"}</SecondaryButton>
    </fieldset>
    {saved.choice && <p className="text-sm text-body">Saved choice: {saved.choice === "payNow" ? "Pay now" : "Next university installment"}. No charge confirmed.</p>}
    {feedback && <Alert tone={feedback.error ? "error" : "success"}>{feedback.message}</Alert>}
    {feedback?.status === 401 && <Link href="/login" className={secondaryButtonClasses({ size: "sm" })}>Sign in</Link>}
  </form>
    <ExtraHoursPaymentActions key={saved.version} request={{ ...request, paymentChoice: saved.choice, paymentChoiceVersion: saved.version }} onLockChange={setPaymentLocked} />
    <ExtraHoursInstallment key={`installment:${saved.version}`} request={{ ...request, paymentChoice: saved.choice, paymentChoiceVersion: saved.version }} onLockChange={setPaymentLocked} />
  </div>;
}
