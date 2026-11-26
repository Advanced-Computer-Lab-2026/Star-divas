"use client";

/**
 * File overview: Requirement 116 card, shown on the student's own profile page. Connects
 * Google Calendar through OAuth and syncs the processed schedule.
 */
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Alert, { type AlertTone } from "@/components/ui/alert";
import SecondaryButton, { secondaryButtonClasses } from "@/components/ui/secondaryButton";
import SectionHeading from "@/components/shared/sectionHeading";
import type { CalendarStatusDTO, CalendarSyncResult } from "@/types/calendar.types";
import { formatCairoDateTime } from "@/utils/format.utils";

const CONNECT_URL = "/api/calendar/google/connect";

const CONNECT_OUTCOMES: Record<string, { tone: AlertTone; text: string }> = {
  connected: { tone: "success", text: "Google Calendar is connected. Choose Sync now to add your classes." },
  denied: { tone: "error", text: "Google Calendar wasn't connected because calendar access wasn't allowed." },
  invalid_state: { tone: "error", text: "That Google sign-in expired or didn't match. Connect again." },
  not_configured: { tone: "info", text: "Calendar sync isn't set up on this server yet." },
  forbidden: { tone: "error", text: "Only students can sync their own schedule to a calendar." },
  failed: { tone: "error", text: "We couldn't connect Google Calendar. Please try again." },
};

interface Feedback {
  tone: AlertTone;
  text: string;
  reconnect?: boolean;
}

interface CalendarSyncCardProps {
  termId: string;
  scheduleStatus: string;
  scheduleVersion: number;
}

async function readJson(response: Response) {
  return response.json().catch(() => null) as Promise<{ data?: unknown; error?: string; code?: string } | null>;
}

export default function CalendarSyncCard({ termId, scheduleStatus, scheduleVersion }: CalendarSyncCardProps) {
  const searchParams = useSearchParams();
  // Read once: the URL is cleaned below so a refresh doesn't repeat the message.
  const [connectOutcome] = useState(() => CONNECT_OUTCOMES[searchParams?.get("calendar") ?? ""] ?? null);
  const [status, setStatus] = useState<CalendarStatusDTO | null>(null);
  const [loadError, setLoadError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [busy, setBusy] = useState<"sync" | "disconnect" | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [confirmingDisconnect, setConfirmingDisconnect] = useState(false);
  const isProcessed = scheduleStatus === "processed";

  useEffect(() => {
    if (!connectOutcome) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("calendar");
    window.history.replaceState(window.history.state, "", url);
  }, [connectOutcome]);

  useEffect(() => {
    let active = true;
    fetch("/api/calendar/google", { cache: "no-store", credentials: "same-origin" })
      .then(async (response) => {
        const body = await readJson(response);
        if (!response.ok) throw new Error(body?.error || "We couldn't check your calendar connection.");
        return body?.data as CalendarStatusDTO;
      })
      .then((data) => {
        if (!active) return;
        setStatus(data);
        setLoadError("");
      })
      .catch((error: unknown) => {
        if (active) setLoadError(error instanceof Error ? error.message : "We couldn't check your calendar connection.");
      });
    return () => { active = false; };
  }, [reloadKey]);

  async function syncNow() {
    setBusy("sync");
    setFeedback(null);
    try {
      const response = await fetch("/api/calendar/google/sync", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ termId }),
      });
      const body = await readJson(response);
      if (!response.ok) {
        if (body?.code === "not_connected") setStatus((current) => current && { ...current, connected: false });
        setFeedback({
          tone: "error",
          text: body?.error || "We couldn't sync your schedule. Please try again.",
          reconnect: body?.code === "reconnect_required",
        });
        return;
      }
      const result = body?.data as CalendarSyncResult;
      setStatus((current) => current && {
        ...current,
        connected: true,
        lastSyncedAt: result.lastSyncedAt,
        syncedEventCount: result.syncedEventCount,
        syncedTermId: result.termId,
        syncedScheduleVersion: result.scheduleVersion,
      });
      setFeedback({
        tone: "success",
        text: `Added ${result.syncedEventCount} weekly ${result.syncedEventCount === 1 ? "class" : "classes"} for ${result.termLabel} to Google Calendar.`,
      });
    } catch {
      setFeedback({ tone: "error", text: "We couldn't reach the server. Check your connection and try again." });
    } finally {
      setBusy(null);
    }
  }

  async function disconnect() {
    setBusy("disconnect");
    setFeedback(null);
    try {
      const response = await fetch("/api/calendar/google", { method: "DELETE", credentials: "same-origin" });
      const body = await readJson(response);
      if (!response.ok) {
        setFeedback({ tone: "error", text: body?.error || "We couldn't disconnect Google Calendar. Please try again." });
        return;
      }
      const removed = (body?.data as { removedEventCount?: number } | undefined)?.removedEventCount ?? 0;
      setStatus((current) => current && {
        ...current, connected: false, lastSyncedAt: null, syncedEventCount: 0, syncedTermId: null, syncedScheduleVersion: null,
      });
      setFeedback({
        tone: "success",
        text: removed > 0
          ? `Google Calendar disconnected and ${removed} synced ${removed === 1 ? "event" : "events"} removed.`
          : "Google Calendar disconnected.",
      });
    } catch {
      setFeedback({ tone: "error", text: "We couldn't reach the server. Check your connection and try again." });
    } finally {
      setBusy(null);
      setConfirmingDisconnect(false);
    }
  }

  const isOutdated = Boolean(
    status?.lastSyncedAt && status.syncedTermId === termId && status.syncedScheduleVersion !== scheduleVersion,
  );

  return (
    <section aria-labelledby="calendar-sync-title" className="space-y-4">
      <SectionHeading
        id="calendar-sync-title"
        title="Calendar sync"
        description="Add your processed schedule to Google Calendar as weekly events for the teaching period, in Cairo time. GUC Advising never asks for or stores your Google password."
      />
      <div className="space-y-4 rounded-md border border-hairline bg-canvas p-6">
        {connectOutcome ? <Alert tone={connectOutcome.tone}>{connectOutcome.text}</Alert> : null}

        {loadError ? (
          <Alert tone="error">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <p>{loadError}</p>
              <SecondaryButton size="sm" onClick={() => setReloadKey((key) => key + 1)}>Retry</SecondaryButton>
            </div>
          </Alert>
        ) : !status ? (
          <p className="text-body">Checking your calendar connection…</p>
        ) : !status.configured ? (
          <Alert tone="info">Calendar sync isn&apos;t set up on this server yet.</Alert>
        ) : !status.connected ? (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-body">Google Calendar isn&apos;t connected.</p>
            <a href={CONNECT_URL} className={secondaryButtonClasses({ size: "md" })}>Connect Google Calendar</a>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-1">
              <p className="text-ink">Connected to Google Calendar</p>
              <p className="text-sm text-muted">
                {status.lastSyncedAt
                  ? `Last synced ${formatCairoDateTime(status.lastSyncedAt)} · ${status.syncedEventCount} weekly ${status.syncedEventCount === 1 ? "event" : "events"}`
                  : "Not synced yet."}
              </p>
            </div>
            {isOutdated ? (
              <Alert tone="info">Your schedule changed since the last sync. Sync again to update your calendar.</Alert>
            ) : null}
            {!isProcessed ? (
              <p className="text-body">You can sync once your schedule for this term is processed.</p>
            ) : null}
            {confirmingDisconnect ? (
              <div className="flex flex-wrap items-center gap-2">
                <p className="w-full text-body">Disconnecting removes the synced classes from your Google Calendar.</p>
                <SecondaryButton size="sm" tone="danger" onClick={disconnect} disabled={busy !== null}>
                  {busy === "disconnect" ? "Disconnecting…" : "Confirm disconnect"}
                </SecondaryButton>
                <SecondaryButton size="sm" onClick={() => setConfirmingDisconnect(false)} disabled={busy !== null}>
                  Cancel
                </SecondaryButton>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <SecondaryButton size="sm" onClick={syncNow} disabled={!isProcessed || busy !== null}>
                  {busy === "sync" ? "Syncing…" : status.lastSyncedAt ? "Sync again" : "Sync now"}
                </SecondaryButton>
                <SecondaryButton size="sm" tone="danger" onClick={() => setConfirmingDisconnect(true)} disabled={busy !== null}>
                  Disconnect
                </SecondaryButton>
              </div>
            )}
          </div>
        )}

        {feedback ? (
          <Alert tone={feedback.tone}>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <p>{feedback.text}</p>
              {feedback.reconnect ? (
                <a href={CONNECT_URL} className={secondaryButtonClasses({ size: "sm" })}>Connect again</a>
              ) : null}
            </div>
          </Alert>
        ) : null}
      </div>
    </section>
  );
}
