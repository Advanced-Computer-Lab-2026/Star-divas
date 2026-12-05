"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import SectionHeading from "@/components/shared/sectionHeading";
import Alert from "@/components/ui/alert";
import CreateSomethingButton from "@/components/ui/createSomethingButton";
import EmptyState from "@/components/ui/emptyState";
import SecondaryButton from "@/components/ui/secondaryButton";
import SelectableTile from "@/components/ui/selectableTile";
import StatusBadge from "@/components/ui/statusBadge";
import { formatCairoDate, formatCairoDateTime, humanizeLabel } from "@/utils/format.utils";
import {
  OfficeHoursError,
  readAppointments,
  readAvailability,
  saveChange,
  type Appointment,
  type Change,
  type Slot,
} from "./officeHoursApi";
import OfficeHoursPublishForm from "./officeHoursPublishForm";

type OfficeHoursMode = "student" | "advisor";
type Remote<T> =
  | { state: "loading"; data?: T }
  | { state: "ready"; data: T; receivedAt: number }
  | { state: "error"; message: string; data?: T };
type MeetingTime = Pick<Slot, "startAt" | "endAt">;
type Feedback = { tone: "error" | "success"; message: string };
type Intent =
  | { kind: "book" | "withdraw"; slot: Slot }
  | { kind: "cancel" | "reschedule"; appointment: Appointment };

const cairoTime = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", timeStyle: "short" });
const successMessages: Record<Change["kind"], string> = {
  publish: "Availability published.",
  withdraw: "Availability withdrawn.",
  book: "Appointment booked.",
  cancel: "Appointment cancelled.",
  reschedule: "Appointment rescheduled.",
};
const actionLabels: Record<Intent["kind"], string> = {
  book: "Book appointment",
  cancel: "Cancel appointment",
  reschedule: "Reschedule appointment",
  withdraw: "Withdraw slot",
};

function slotLabel(slot: MeetingTime) {
  const end = formatCairoDate(slot.startAt) === formatCairoDate(slot.endAt)
    ? cairoTime.format(new Date(slot.endAt))
    : formatCairoDateTime(slot.endAt);
  return `${formatCairoDateTime(slot.startAt)} – ${end}`;
}

function errorText(error: unknown, fallback: string) {
  return error instanceof OfficeHoursError || (error instanceof Error && !(error instanceof TypeError))
    ? error.message
    : fallback;
}

function useRemote<T>(read: (signal: AbortSignal) => Promise<T>) {
  const [resource, setResource] = useState<Remote<T>>({ state: "loading" });
  const current = useRef<AbortController | null>(null);

  const reload = useCallback(async () => {
    current.current?.abort();
    const request = new AbortController();
    current.current = request;
    setResource((previous) => ({ state: "loading", data: previous.data }));
    try {
      const data = await read(request.signal);
      if (!request.signal.aborted) setResource({ state: "ready", data, receivedAt: Date.now() });
    } catch (error) {
      if (!request.signal.aborted) {
        setResource((previous) => ({
          state: "error",
          message: errorText(error, "Check your connection and try again."),
          data: previous.data,
        }));
      }
    }
  }, [read]);

  useEffect(() => {
    void reload();
    return () => current.current?.abort();
  }, [reload]);

  return { resource, reload };
}

function LoadProblem({
  resource,
  label,
  onRetry,
  busy,
}: {
  resource: Remote<unknown>;
  label: "availability" | "appointments";
  onRetry: () => void;
  busy: boolean;
}) {
  if (resource.state === "loading") return <Alert>Loading {label}…</Alert>;
  if (resource.state !== "error") return null;
  return (
    <div className="space-y-2">
      <Alert title={`Could not load ${label}`} tone="error">{resource.message}</Alert>
      <SecondaryButton size="sm" onClick={onRetry} disabled={busy}>Retry {label}</SecondaryButton>
    </div>
  );
}

export default function OfficeHoursPanel({ mode }: { mode: OfficeHoursMode }) {
  const student = mode === "student";
  const { resource: availabilityResource, reload: reloadAvailability } = useRemote(readAvailability);
  const { resource: appointmentResource, reload: reloadAppointments } = useRemote(readAppointments);
  const availability = availabilityResource.state === "ready" ? availabilityResource.data : undefined;
  const knownTerms = availabilityResource.data?.terms;
  const [pending, setPending] = useState<Change["kind"] | null>(null);
  const [feedback, setFeedback] = useState<Feedback>();
  const [intent, setIntent] = useState<Intent>();
  const [replacementId, setReplacementId] = useState("");
  const mutation = useRef(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const feedbackAnchor = useRef<HTMLDivElement>(null);
  const dialogTitle = useId();
  const dialogDescription = useId();
  const appointmentsHeading = useId();
  const availabilityHeading = useId();
  const replacementHeading = useId();
  const currentTime = Math.max(
    availabilityResource.state === "ready" ? availabilityResource.receivedAt : 0,
    appointmentResource.state === "ready" ? appointmentResource.receivedAt : 0,
  );
  const stillUpcoming = (slot: MeetingTime) => new Date(slot.startAt).getTime() > currentTime;
  const byStart = (a: MeetingTime, b: MeetingTime) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime();
  const openSlots = (availability?.slots ?? [])
    .filter((slot) => slot.status === "open" && stillUpcoming(slot))
    .sort(byStart);
  const upcoming = (appointment: Appointment) => appointment.status === "booked" && stillUpcoming(appointment);
  const appointments = appointmentResource.state === "ready"
    ? appointmentResource.data
      .filter((appointment) => student || upcoming(appointment))
      .sort((a, b) => {
        const activeA = upcoming(a);
        const activeB = upcoming(b);
        return activeA === activeB ? (activeA ? byStart(a, b) : byStart(b, a)) : activeA ? -1 : 1;
      })
    : [];
  const replacementSlots = intent?.kind === "reschedule"
    ? openSlots.filter((slot) => slot.termId === intent.appointment.termId && slot.id !== intent.appointment.slotId)
    : [];
  const selectedReplacement = replacementSlots.find((slot) => slot.id === replacementId);
  const advisor = availability?.advisor;
  const busy = pending !== null;

  useEffect(() => {
    if (intent && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [intent]);

  async function mutate(change: Change) {
    if (mutation.current) return false;
    mutation.current = true;
    setPending(change.kind);
    setFeedback(undefined);
    try {
      await saveChange(change);
      setFeedback({ tone: "success", message: successMessages[change.kind] });
      await Promise.all([reloadAvailability(), reloadAppointments()]);
      return true;
    } catch (error) {
      const needsRefresh = error instanceof OfficeHoursError && [403, 404, 409].includes(error.status);
      const unconfirmed = !(error instanceof OfficeHoursError) || error.status >= 500;
      setFeedback({
        tone: "error",
        message: unconfirmed
          ? "We couldn’t verify the change. Check the updated lists before trying again."
          : `${errorText(error, "The change could not be saved.")}${needsRefresh ? " Review the updated lists before trying again." : ""}`,
      });
      if (needsRefresh || unconfirmed) await Promise.all([reloadAvailability(), reloadAppointments()]);
      return false;
    } finally {
      mutation.current = false;
      setPending(null);
    }
  }

  function openDialog(next: Intent) {
    setIntent(next);
    setReplacementId("");
  }

  function confirm() {
    if (!intent || busy) return;
    let change: Change;
    if (intent.kind === "reschedule") {
      if (!selectedReplacement) return;
      change = { kind: "reschedule", appointment: intent.appointment, slot: selectedReplacement };
    } else if (intent.kind === "cancel") {
      change = { kind: "cancel", appointment: intent.appointment };
    } else if ("slot" in intent) {
      change = { kind: intent.kind, slot: intent.slot };
    } else {
      return;
    }
    dialog.current?.close();
    feedbackAnchor.current?.focus();
    void mutate(change);
  }

  const termLabel = (termId: string) => knownTerms?.find((term) => term.id === termId)?.label;
  const dialogSlot = intent && ("slot" in intent ? intent.slot : intent.appointment);

  return (
    <div className="space-y-section">
      <div ref={feedbackAnchor} tabIndex={-1} role="group" aria-label="Office hours updates" className="empty:mb-0">
        {feedback ? <Alert tone={feedback.tone}>{feedback.message}</Alert> : busy ? <Alert>Saving change…</Alert> : null}
      </div>

      <section aria-labelledby={appointmentsHeading} className="space-y-4">
        <SectionHeading
          id={appointmentsHeading}
          title={student ? "Your appointments" : "Upcoming bookings"}
          description="Times are shown in Cairo time."
        />
        {appointmentResource.state !== "ready" ? (
          <LoadProblem resource={appointmentResource} label="appointments" onRetry={reloadAppointments} busy={busy} />
        ) : appointments.length === 0 ? (
          <EmptyState title={student ? "No appointments yet" : "No upcoming bookings"}>
            {student ? "Choose an open office-hours slot below to book a meeting." : "Booked meetings will appear here."}
          </EmptyState>
        ) : (
          <ul className="divide-y divide-hairline rounded-lg border border-hairline bg-canvas">
            {appointments.map((appointment) => {
              const label = slotLabel(appointment);
              const term = termLabel(appointment.termId);
              const hasReplacement = openSlots.some((slot) =>
                slot.termId === appointment.termId && slot.id !== appointment.slotId,
              );
              const person = student ? appointment.advisorName ?? "Advisor" : appointment.studentName ?? "Student";
              return (
                <li key={appointment.id} className="flex flex-wrap items-center justify-between gap-4 p-4">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="break-words text-sm font-medium text-ink">{person}</p>
                      <StatusBadge tone={upcoming(appointment) ? "success" : "neutral"}>
                        {appointment.status === "booked" ? (upcoming(appointment) ? "Confirmed" : "Past appointment") : humanizeLabel(appointment.status)}
                      </StatusBadge>
                    </div>
                    <p className="text-sm text-body"><time dateTime={appointment.startAt}>{label}</time>{term ? ` · ${term}` : ""}</p>
                    {student && appointment.canReschedule && availability && !hasReplacement ? (
                      <p className="text-sm text-muted">No other open times in this term.</p>
                    ) : null}
                  </div>
                  {student && (appointment.canReschedule || appointment.canCancel) ? (
                    <div className="flex flex-wrap gap-2">
                      {appointment.canReschedule ? (
                        <SecondaryButton
                          size="sm"
                          aria-label={`Reschedule appointment with ${person} on ${label}`}
                          disabled={busy || !hasReplacement}
                          onClick={() => openDialog({ kind: "reschedule", appointment })}
                        >
                          Reschedule
                        </SecondaryButton>
                      ) : null}
                      {appointment.canCancel ? (
                        <SecondaryButton
                          size="sm"
                          tone="danger"
                          aria-label={`Cancel appointment with ${person} on ${label}`}
                          disabled={busy}
                          onClick={() => openDialog({ kind: "cancel", appointment })}
                        >
                          Cancel appointment
                        </SecondaryButton>
                      ) : null}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {!student && knownTerms ? (
        <OfficeHoursPublishForm
          terms={knownTerms}
          busy={busy || !availability}
          publishing={pending === "publish"}
          onPublish={(input) => mutate({ kind: "publish", input })}
        />
      ) : null}

      <section aria-labelledby={availabilityHeading} className="space-y-4">
        <SectionHeading
          id={availabilityHeading}
          title={student ? "Available office hours" : "Open slots"}
          description={student && advisor ? `${advisor.name}${advisor.room ? ` · Office: ${advisor.room}` : ""} · Cairo time` : undefined}
          actions={availabilityResource.data ? (
            <SecondaryButton size="sm" aria-disabled={busy || availabilityResource.state !== "ready"} onClick={() => {
              if (!busy && availabilityResource.state === "ready") void reloadAvailability();
            }}>Refresh availability</SecondaryButton>
          ) : undefined}
        />
        {availabilityResource.state !== "ready" ? (
          <LoadProblem resource={availabilityResource} label="availability" onRetry={reloadAvailability} busy={busy} />
        ) : student && !advisor ? (
          <EmptyState title="No advisor is available for booking">
            If you need a meeting, contact the advising office. Any existing appointments are shown above.
          </EmptyState>
        ) : openSlots.length === 0 ? (
          <EmptyState title="No open slots">
            {student ? "Your assigned advisor has no open office hours. Check back later for new times." : "Publish availability to let your assigned students book a meeting."}
          </EmptyState>
        ) : (
          <ul className="divide-y divide-hairline rounded-lg border border-hairline bg-canvas">
            {openSlots.map((slot) => {
              const label = slotLabel(slot);
              const term = termLabel(slot.termId);
              const kind = student ? "book" : "withdraw";
              return (
                <li key={slot.id} className="flex flex-wrap items-center justify-between gap-4 p-4">
                  <div className="min-w-0 space-y-1">
                    <time dateTime={slot.startAt} className="block text-sm font-medium text-ink">{label}</time>
                    {term ? <p className="text-sm text-muted">{term}</p> : null}
                  </div>
                  <SecondaryButton
                    size="sm"
                    tone={student ? "default" : "danger"}
                    aria-label={`${actionLabels[kind]} on ${label}`}
                    disabled={busy}
                    onClick={() => openDialog({ kind, slot })}
                  >
                    {student ? "Book appointment" : "Withdraw slot"}
                  </SecondaryButton>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <dialog
        ref={dialog}
        aria-labelledby={dialogTitle}
        aria-describedby={dialogDescription}
        className="fixed inset-0 m-auto max-h-[calc(100dvh-32px)] w-[calc(100%-32px)] max-w-lg overflow-y-auto rounded-xl border border-hairline bg-canvas p-6 text-ink backdrop:bg-overlay"
      >
        {intent && dialogSlot ? (
          <div className="space-y-4">
            <h2 id={dialogTitle} className="text-title-lg font-semibold">{actionLabels[intent.kind]}</h2>
            <p id={dialogDescription} className="text-sm text-body">
              {intent.kind === "reschedule" ? "Choose a new time for your appointment on " : null}
              {slotLabel(dialogSlot)} (Cairo time)
              {"appointment" in intent && intent.appointment.advisorName ? ` · ${intent.appointment.advisorName}` : ""}
              {intent.kind === "book" && advisor ? ` · ${advisor.name}` : ""}
            </p>
            {intent.kind === "reschedule" ? (
              <div role="group" aria-labelledby={replacementHeading} className="space-y-2">
                <p id={replacementHeading} className="text-sm font-medium">New time (Cairo)</p>
                {advisor ? <p className="text-sm text-body">Your new appointment will be with {advisor.name}.</p> : null}
                <div className="grid max-h-60 gap-2 overflow-auto p-1">
                  {replacementSlots.map((slot) => (
                    <SelectableTile key={slot.id} selected={slot.id === replacementId} onClick={() => setReplacementId(slot.id)}>
                      <span>{slotLabel(slot)}</span>
                    </SelectableTile>
                  ))}
                </div>
              </div>
            ) : null}
            <div className="flex flex-wrap justify-end gap-2">
              <SecondaryButton onClick={() => dialog.current?.close()}>Go back</SecondaryButton>
              {intent.kind === "cancel" || intent.kind === "withdraw" ? (
                <SecondaryButton onClick={confirm} tone="danger" disabled={busy}>
                  {intent.kind === "cancel" ? "Confirm cancellation" : "Confirm withdrawal"}
                </SecondaryButton>
              ) : (
                <CreateSomethingButton
                  showIcon={false}
                  label={intent.kind === "book" ? "Confirm booking" : "Confirm reschedule"}
                  disabled={busy || (intent.kind === "reschedule" && !selectedReplacement)}
                  onClick={confirm}
                />
              )}
            </div>
          </div>
        ) : null}
      </dialog>
    </div>
  );
}
