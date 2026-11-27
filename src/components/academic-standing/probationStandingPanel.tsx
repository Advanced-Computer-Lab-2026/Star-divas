"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { AcademicStanding, ProbationWarningEmailStatus } from "@/constants";
import type { StandingOverview } from "@/types/academicStanding.types";
import SectionHeading from "@/components/shared/sectionHeading";
import Alert from "@/components/ui/alert";
import { CreateSomethingButton } from "@/components/ui/createSomethingButton";
import DropDown from "@/components/ui/dropDown";
import EmptyState from "@/components/ui/emptyState";
import SecondaryButton from "@/components/ui/secondaryButton";
import StatusBadge, { type StatusBadgeTone } from "@/components/ui/statusBadge";
import { advisorRequest, isRetryableRequestError } from "@/components/advisors/advisorUi";
import { formatCairoDateTime } from "@/utils/format.utils";

const EMAIL_STATUS: Record<ProbationWarningEmailStatus, [string, StatusBadgeTone]> = {
  pending: ["Email waiting to send", "neutral"],
  sending: ["Email sending", "neutral"],
  sent: ["Email sent", "success"],
  failed: ["Email failed", "error"],
  notConfigured: ["Email not set up", "error"],
};

/**
 * Requirement 118: semester-by-semester standing. A second consecutive probation semester
 * sends the student one warning email and one in-app notice.
 */
export default function ProbationStandingPanel({ studentId, onSaved }: { studentId: string; onSaved?: () => void }) {
  const endpoint = `/api/advising-students/${encodeURIComponent(studentId)}/academic-standing`;
  const [data, setData] = useState<StandingOverview | null>(null);
  const [termId, setTermId] = useState("");
  const [standing, setStanding] = useState<AcademicStanding | "">("");
  const [error, setError] = useState("");
  const [canRetry, setCanRetry] = useState(true);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    advisorRequest<StandingOverview>(endpoint, { signal: controller.signal })
      .then((next) => { if (!controller.signal.aborted) { setData(next); setError(""); } })
      .catch((reason) => {
        if (controller.signal.aborted) return;
        setError(reason.message); setCanRetry(isRetryableRequestError(reason));
      });
    return () => controller.abort();
  }, [endpoint, refresh]);

  async function save(body: { termId: string; standing: AcademicStanding }, retryEmail = false) {
    setBusy(true); setError(""); setMessage("");
    try {
      const before = new Set(data?.records.filter((record) => record.warning).map((record) => record.id));
      const next = await advisorRequest<StandingOverview>(endpoint, { method: "POST", body: JSON.stringify(body) });
      setData(next);
      const warned = next.records.find((record) => record.warning && !before.has(record.id));
      const retried = next.records.find((record) => record.termId === body.termId)?.warning?.emailStatus;
      setMessage(retryEmail
        ? (retried === "sent" ? "Warning email sent." : retried === "notConfigured" ? "Email is still not set up on the server (SMTP_USER and SMTP_PASS)." : "The warning email still could not be sent. Try again later.")
        : warned
          ? `Standing saved. This is the second consecutive probation semester, so the student was warned in the app${warned.warning?.emailStatus === "sent" ? " and by email" : ""}.`
          : "Standing saved.");
      onSaved?.();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Saving the standing failed.");
      setCanRetry(false);
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (termId && standing) void save({ termId, standing });
  }

  const recorded = data?.records.find((record) => record.termId === termId);

  return <section className="space-y-4" aria-labelledby="academic-standing-heading">
    <SectionHeading id="academic-standing-heading" title="Academic standing by semester"
      description="If a student is on probation for two semesters in a row, they get one warning by email and in the app." />
    {error && <Alert tone="error"><div className="flex flex-wrap items-center justify-between gap-4"><span>{error}</span>{canRetry && <SecondaryButton size="sm" onClick={() => setRefresh((value) => value + 1)}>Retry</SecondaryButton>}</div></Alert>}
    {message && <Alert tone="success">{message}</Alert>}
    {!data && !error && <Alert>Loading academic standing…</Alert>}
    {data && <>
      {data.canRecord && <form onSubmit={submit} className="rounded-md border border-hairline bg-surface-soft p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <DropDown label="Semester" value={termId} disabled={busy} onChange={(event) => { setTermId(event.target.value); setMessage(""); }}
            pinnedValues={["", ...data.terms.map((term) => term.id)]}>
            <option value="">Choose a semester</option>
            {data.terms.map((term) => <option key={term.id} value={term.id}>{term.label}</option>)}
          </DropDown>
          <DropDown label="Standing" value={standing} disabled={busy} onChange={(event) => { setStanding(event.target.value as AcademicStanding); setMessage(""); }}>
            <option value="">Choose a standing</option>
            <option value="good">Good standing</option>
            <option value="probation">Probation</option>
          </DropDown>
        </div>
        {recorded && <p className="mt-3 text-sm text-muted">Already recorded as {recorded.standing === "probation" ? "Probation" : "Good standing"}. Saving replaces it.</p>}
        <div className="mt-4 flex justify-end">
          <CreateSomethingButton label={busy ? "Saving…" : "Save standing"} showIcon={false} type="submit" isLoading={busy}
            disabled={!termId || !standing || recorded?.standing === standing} />
        </div>
      </form>}
      {!data.records.length ? <EmptyState>No semester standing recorded yet.</EmptyState> :
        <ol className="divide-y divide-hairline rounded-md border border-hairline bg-canvas px-6">
          {data.records.map((record) => <li key={record.id} className="py-4 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-medium text-ink">{record.termLabel}</p>
              <StatusBadge tone={record.standing === "probation" ? "error" : "success"}>{record.standing === "probation" ? "Probation" : "Good standing"}</StatusBadge>
            </div>
            <p className="mt-1 text-muted">Recorded by {record.recordedByName} · {formatCairoDateTime(record.recordedAt)}</p>
            {record.warning && <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="text-body">Warned after {record.warning.previousTermLabel} and {record.termLabel}:</span>
              <StatusBadge tone="info">In-app notice sent</StatusBadge>
              <StatusBadge tone={EMAIL_STATUS[record.warning.emailStatus][1]}>
                {EMAIL_STATUS[record.warning.emailStatus][0]}{record.warning.emailSentAt ? ` · ${formatCairoDateTime(record.warning.emailSentAt)}` : ""}
              </StatusBadge>
              {data.canRecord && (record.warning.emailStatus === "failed" || record.warning.emailStatus === "notConfigured") &&
                <SecondaryButton size="sm" disabled={busy} onClick={() => void save({ termId: record.termId, standing: record.standing }, true)}>Retry email</SecondaryButton>}
            </div>}
          </li>)}
        </ol>}
    </>}
  </section>;
}
