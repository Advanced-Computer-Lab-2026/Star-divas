"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import SectionHeading from "@/components/shared/sectionHeading";
import PageShell from "@/components/shared/pageShell";
import PageHeader from "@/components/shared/pageHeader";
import Alert from "@/components/ui/alert";
import DropDown from "@/components/ui/dropDown";
import EmptyState from "@/components/ui/emptyState";
import FilterChip, { ChipGroup } from "@/components/ui/filterChip";
import SecondaryButton, { secondaryButtonClasses } from "@/components/ui/secondaryButton";
import { LOGIN_PATH, NOTIFICATION_CATEGORIES, NOTIFICATION_CATEGORY_LABELS, NOTIFICATION_REFRESH_INTERVAL_MS } from "@/constants";
import type {
  NotificationFeed, NotificationItem, NotificationReadResult, NotificationStatusFilter,
} from "@/types/notification.types";
import NotificationList from "./notificationList";

type LoadState =
  | { status: "loading" }
  | { status: "ready"; key: string; feed: NotificationFeed }
  | { status: "error"; key: string; message: string; signedOut: boolean };

type Filters = { status: NotificationStatusFilter; category: string; cursors: (string | null)[] };
const defaultFilters: Filters = { status: "all", category: "", cursors: [null] };
const statusOptions: { value: NotificationStatusFilter; label: string }[] = [
  { value: "all", label: "All" }, { value: "unread", label: "Unread" }, { value: "read", label: "Read" },
];

export default function NotificationsView() {
  const [filters, setFilters] = useState<Filters>(defaultFilters);
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [revision, setRevision] = useState(0);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const mutation = useRef<AbortController | null>(null);
  const readRevision = useRef(0);
  const params = new URLSearchParams({ status: filters.status, limit: "20" });
  if (filters.category) params.set("category", filters.category);
  const cursor = filters.cursors.at(-1);
  if (cursor) params.set("cursor", cursor);
  const query = params.toString();
  const key = query + ":" + revision;
  const current = state.status !== "loading" && state.key === key ? state : null;
  const feed = current?.status === "ready" ? current.feed : null;
  const busy = pendingId !== null;

  useEffect(() => {
    let controller: AbortController | null = null;
    let disposed = false;
    let hasLoaded = false;
    async function load(background = false) {
      if (disposed || controller || mutation.current || (background && document.visibilityState === "hidden")) return;
      const request = new AbortController();
      const startedAtRevision = readRevision.current;
      controller = request;
      function failed(message: string, signedOut = false) {
        if (background && hasLoaded && !signedOut) setSyncError(message);
        else setState({ status: "error", key, signedOut, message });
      }
      try {
        const response = await fetch("/api/notifications?" + query, {
          credentials: "same-origin", cache: "no-store", signal: request.signal,
        });
        const result = await response.json() as { data?: NotificationFeed; error?: string };
        // A response started before Mark as read must never restore its old unread state.
        if (request.signal.aborted || startedAtRevision !== readRevision.current) return;
        if (response.ok && result.data) {
          hasLoaded = true;
          setSyncError(null);
          setState({ status: "ready", key, feed: result.data });
        } else failed(result.error ?? "Unable to load your notifications. Please try again.", response.status === 401);
      } catch {
        if (!request.signal.aborted && startedAtRevision === readRevision.current) {
          failed("Unable to update your notifications. Check your connection or select Refresh to try again.");
        }
      } finally {
        controller = null;
      }
    }
    void load();
    const refreshVisible = () => { void load(true); };
    const interval = window.setInterval(refreshVisible, NOTIFICATION_REFRESH_INTERVAL_MS);
    window.addEventListener("focus", refreshVisible);
    window.addEventListener("online", refreshVisible);
    document.addEventListener("visibilitychange", refreshVisible);
    return () => {
      disposed = true;
      controller?.abort();
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshVisible);
      window.removeEventListener("online", refreshVisible);
      document.removeEventListener("visibilitychange", refreshVisible);
    };
  }, [query, key]);

  useEffect(() => () => mutation.current?.abort(), []);

  function changeFilters(next: Partial<Pick<Filters, "category" | "status">>) {
    setFilters(value => ({ ...value, ...next, cursors: [null] }));
    setActionError(null);
    setSyncError(null);
    setAnnouncement("");
  }

  function refresh() {
    setFilters(value => ({ ...value, cursors: [null] }));
    setRevision(value => value + 1);
    setActionError(null);
    setSyncError(null);
    setAnnouncement("");
  }

  async function markRead(item: NotificationItem) {
    if (mutation.current || item.isRead) return;
    const controller = new AbortController();
    readRevision.current++;
    mutation.current = controller;
    setPendingId(item.id);
    setActionError(null);
    setAnnouncement("");
    try {
      const response = await fetch(`/api/notifications/${item.id}/read`, {
        method: "PATCH", credentials: "same-origin", signal: controller.signal,
      });
      const result = await response.json() as { data?: NotificationReadResult; error?: string };
      if (controller.signal.aborted) return;
      if (response.status === 401) {
        setState({ status: "error", key, signedOut: true, message: "Sign in to view your notifications." });
      } else if (!response.ok || !result.data) {
        setActionError(result.error ?? "Couldn't mark this notification as read. Please try again.");
      } else {
        const updated = result.data;
        setState(previous => {
          if (previous.status !== "ready" || previous.key !== key) return previous;
          return { ...previous, feed: {
            ...previous.feed, unreadCount: updated.unreadCount,
            items: previous.feed.items.map(row => row.id === item.id ? updated.item : row)
              .filter(row => filters.status !== "unread" || !row.isRead),
          } };
        });
        setAnnouncement("Notification marked as read.");
      }
    } catch {
      if (!controller.signal.aborted) setActionError("Couldn't save the read status. Check your connection and try again.");
    } finally {
      mutation.current = null;
      if (!controller.signal.aborted) setPendingId(null);
    }
  }

  return <PageShell>
    <PageHeader kicker="My account" title="Notifications"
      description="Your university updates, all in one place."
      actions={<SecondaryButton size="sm" disabled={busy || !current} onClick={refresh}>Refresh</SecondaryButton>} />
    <div className="grid items-start gap-6 py-section lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <section aria-labelledby="notification-feed-heading" className="min-w-0 space-y-4">
        <SectionHeading id="notification-feed-heading" title="Your updates" />
        <div className="grid gap-4 rounded-md border border-hairline bg-surface-soft p-4 sm:grid-cols-[max-content_minmax(0,1fr)] sm:items-end">
          <ChipGroup framed={false} aria-label="Filter by read status">
            {statusOptions.map(option => <FilterChip key={option.value} selected={filters.status === option.value}
              aria-pressed={filters.status === option.value} disabled={busy}
              onClick={() => changeFilters({ status: option.value })}>{option.label}</FilterChip>)}
          </ChipGroup>
          <DropDown label="Category" value={filters.category} disabled={busy}
            onChange={event => changeFilters({ category: event.target.value })}
            options={[
              { value: "", label: "All categories" },
              ...[...NOTIFICATION_CATEGORIES].sort((a, b) =>
                NOTIFICATION_CATEGORY_LABELS[a].localeCompare(NOTIFICATION_CATEGORY_LABELS[b]))
                .map(value => ({ value, label: NOTIFICATION_CATEGORY_LABELS[value] })),
            ]} />
        </div>
        <p role="status" className="sr-only">{announcement}</p>
        {actionError && <Alert tone="error">{actionError}</Alert>}
        {syncError && <Alert tone="error">{syncError}</Alert>}
        <div aria-busy={!current}>
          {!current && <Alert>Loading your notifications…</Alert>}
          {current?.status === "error" && <div className="space-y-4">
            <Alert tone="error">{current.message}</Alert>
            {current.signedOut
              ? <Link href={LOGIN_PATH} className={secondaryButtonClasses({ size: "sm" })}>Sign in</Link>
              : <SecondaryButton size="sm" onClick={refresh}>Retry</SecondaryButton>}
          </div>}
          {feed && (feed.items.length > 0
            ? <NotificationList items={feed.items} pendingId={pendingId} onMarkRead={item => void markRead(item)} />
            : <EmptyState title="No notifications here">
              {filters.status === "all" && !filters.category && filters.cursors.length === 1
                ? "Your university updates will appear here when they arrive."
                : "There are no updates on this page for these filters. Try another filter or refresh."}
            </EmptyState>)}
        </div>
        {feed && (filters.cursors.length > 1 || feed.nextCursor) && <nav
          aria-label="Notification pages" className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-4">
          <SecondaryButton size="sm" disabled={busy || filters.cursors.length === 1}
            onClick={() => setFilters(value => ({ ...value, cursors: value.cursors.slice(0, -1) }))}>Previous</SecondaryButton>
          <span className="text-sm text-muted">Page {filters.cursors.length}</span>
          <SecondaryButton size="sm" disabled={busy || !feed.nextCursor}
            onClick={() => setFilters(value => ({ ...value, cursors: [...value.cursors, feed.nextCursor] }))}>Next</SecondaryButton>
        </nav>}
      </section>
      <aside aria-label="Notification summary" className="grid min-w-0 gap-6 sm:grid-cols-2 lg:grid-cols-1">
        <section aria-labelledby="unread-heading" className="space-y-4 rounded-md border border-signature-coral bg-signature-coral p-6 text-on-primary">
          <h2 id="unread-heading" className="text-title-md font-normal">Still to read</h2>
          <p className="text-display-md font-normal" aria-live="polite">{feed ? feed.unreadCount : "—"}</p>
          <p className="text-sm">Unread updates across all categories.</p>
          <SecondaryButton size="sm" disabled={busy} onClick={() => changeFilters({ status: "unread", category: "" })}>
            View unread
          </SecondaryButton>
        </section>
        <section aria-labelledby="notification-account-heading" className="space-y-4 rounded-md border border-signature-cream bg-signature-cream p-6 text-ink">
          <h2 id="notification-account-heading" className="text-title-md font-normal">Your university account</h2>
          <p className="text-sm text-body">Keep your account details and university updates close at hand.</p>
          <Link href="/profile" className={secondaryButtonClasses({ size: "sm" })}>My profile</Link>
        </section>
      </aside>
    </div>
  </PageShell>;
}
