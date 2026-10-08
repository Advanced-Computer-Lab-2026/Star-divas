"use client";

import { useEffect, useState } from "react";
import SectionHeading from "@/components/shared/sectionHeading";
import Alert from "@/components/ui/alert";
import EmptyState from "@/components/ui/emptyState";
import SecondaryButton from "@/components/ui/secondaryButton";
import { formatCairoDateTime } from "./advisorUi";

type MembershipNotification = { id: string; added: boolean; createdAt: string };

export default function MembershipNotifications() {
  const [events, setEvents] = useState<MembershipNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/advisors/membership-notifications", { cache: "no-store", signal: controller.signal })
      .then(async response => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Unable to load membership notifications");
        if (!controller.signal.aborted) { setEvents(result.data); setError(""); setLoading(false); }
      })
      .catch(reason => { if (!controller.signal.aborted) { setError(reason instanceof Error ? reason.message : "Unable to load membership notifications"); setLoading(false); } });
    return () => controller.abort();
  }, [reload]);
  return <section className="space-y-4" aria-labelledby="membership-notifications-heading">
    <SectionHeading id="membership-notifications-heading" title="Membership notifications" description="Updates about your membership in the advising system." />
    <div aria-live="polite" aria-busy={loading}>
      {loading ? <Alert>Loading membership notifications…</Alert> : error ? <Alert tone="error">
        <div className="flex flex-wrap items-center justify-between gap-4"><span>{error}</span><SecondaryButton size="sm" onClick={() => { setLoading(true); setReload(value => value + 1); }}>Retry</SecondaryButton></div>
      </Alert> : events.length === 0 ? <EmptyState>No membership notifications yet.</EmptyState> :
        <ul className="divide-y divide-hairline rounded-md border border-hairline bg-canvas">
          {events.map(event => <li key={event.id} className="p-4">
            <p className="text-sm text-ink">{event.added ? "You were added to the advising system." : "You were removed from the advising system."}</p>
            <p className="mt-1 text-sm text-muted"><time dateTime={event.createdAt}>{formatCairoDateTime(event.createdAt)}</time></p>
          </li>)}
        </ul>}
    </div>
  </section>;
}
