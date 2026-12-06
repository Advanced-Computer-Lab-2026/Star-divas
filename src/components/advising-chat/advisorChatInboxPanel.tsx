"use client";

/**
 * File overview: Live advising chat inbox embedded on /advisor/office-hours.
 * Polls every 8 seconds (and on window focus) for active student threads,
 * highlights conversations awaiting an Advisor reply, and opens the selected
 * AdvisingChatPanel inline.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import Alert from "@/components/ui/alert";
import EmptyState from "@/components/ui/emptyState";
import StatusBadge from "@/components/ui/statusBadge";
import SectionHeading from "@/components/shared/sectionHeading";
import AdvisingChatPanel from "@/components/advising-chat/advisingChatPanel";
import type {
  AdvisorChatInboxResponse,
  AdvisorChatInboxThread,
} from "@/app/api/advising/messages/inbox/route";
import { cx } from "@/utils/classNames";
import { formatCairoDateTime } from "@/utils/format.utils";

const INBOX_REFRESH_MS = 8_000;

export default function AdvisorChatInboxPanel() {
  const [data, setData] = useState<AdvisorChatInboxResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    const loadInbox = async () => {
      try {
        const response = await fetch("/api/advising/messages/inbox", {
          credentials: "same-origin",
          cache: "no-store",
          signal: controller.signal,
        });
        if (response.status === 401) {
          window.location.replace("/api/auth/logout");
          return;
        }
        const json = (await response.json().catch(() => null)) as {
          success?: boolean;
          data?: AdvisorChatInboxResponse;
          error?: string;
        } | null;
        if (controller.signal.aborted) return;
        if (!response.ok || !json?.data) {
          throw new Error(json?.error ?? "Unable to load live student chats.");
        }
        setData(json.data);
        setError("");
      } catch (caught: unknown) {
        if (controller.signal.aborted) return;
        setError(
          caught instanceof Error ? caught.message : "Unable to load live student chats.",
        );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    const poll = () => {
      if (document.visibilityState === "visible") {
        void loadInbox();
      }
    };

    void loadInbox();
    const intervalId = window.setInterval(poll, INBOX_REFRESH_MS);
    window.addEventListener("focus", poll);
    document.addEventListener("visibilitychange", poll);
    return () => {
      controller.abort();
      window.clearInterval(intervalId);
      window.removeEventListener("focus", poll);
      document.removeEventListener("visibilitychange", poll);
    };
  }, []);

  const threads = data?.threads ?? [];
  const activeThread: AdvisorChatInboxThread | null =
    threads.find((t) => `${t.studentId}:${t.termId}` === selectedKey) ??
    threads[0] ??
    null;

  return (
    <section
      aria-labelledby="advisor-live-chats-heading"
      className="space-y-4 rounded-md border border-hairline bg-canvas p-4 md:p-6"
    >
      <SectionHeading
        id="advisor-live-chats-heading"
        title="Live advising chats"
        description="Conversations with your assigned advising students refresh automatically every 8 seconds."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone="success" dot>
              Live
            </StatusBadge>
            {data && data.awaitingReplyCount > 0 ? (
              <StatusBadge tone="info">
                {data.awaitingReplyCount} awaiting reply
              </StatusBadge>
            ) : null}
            {activeThread ? (
              <Link
                href={`/advising/students/${encodeURIComponent(activeThread.studentId)}/chat?termId=${encodeURIComponent(activeThread.termId)}`}
                className="text-sm font-medium text-[var(--link)] underline-offset-4 hover:underline"
              >
                Open full page
              </Link>
            ) : null}
          </div>
        }
      />

      {error ? (
        <Alert tone="error" title="Could not refresh live chats">
          {error}
        </Alert>
      ) : null}

      {loading ? (
        <div className="space-y-3" aria-hidden="true">
          <div className="flex gap-2">
            <div className="skeleton-shimmer h-14 w-56 rounded-md" />
            <div className="skeleton-shimmer h-14 w-56 rounded-md" />
          </div>
          <div className="skeleton-shimmer h-64 rounded-md" />
        </div>
      ) : threads.length === 0 ? (
        <EmptyState title="No active student chats yet">
          When an assigned advising student sends you a message from Meet your advisor, their conversation will appear here live.
        </EmptyState>
      ) : (
        <div className="space-y-4">
          <ul
            aria-label="Student chat threads"
            className="flex flex-wrap gap-2.5"
          >
            {threads.map((thread) => {
              const key = `${thread.studentId}:${thread.termId}`;
              const isSelected =
                activeThread !== null &&
                `${activeThread.studentId}:${activeThread.termId}` === key;

              return (
                <li key={key} className="min-w-[15rem] flex-1 sm:max-w-xs">
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedKey(key)}
                    className={cx(
                      "w-full rounded-md border px-3.5 py-2.5 text-left transition-colors",
                      "focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus-ring",
                      isSelected
                        ? "border-[var(--primary)] bg-surface-soft"
                        : "border-hairline bg-canvas hover:bg-surface-hover",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-semibold text-ink">
                        {thread.studentName}
                      </span>
                      {thread.awaitingReply ? (
                        <StatusBadge tone="info" size="sm" dot>
                          New
                        </StatusBadge>
                      ) : (
                        <StatusBadge tone="neutral" size="sm">
                          Replied
                        </StatusBadge>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-caption text-muted">
                      {thread.studentId} · {thread.termLabel} · {formatCairoDateTime(thread.lastMessageAt)}
                    </p>
                    <p className="mt-1 truncate text-caption text-body">
                      {thread.lastSenderRole === "advisor" ? "You: " : ""}
                      {thread.lastMessageText}
                    </p>
                  </button>
                </li>
              );
            })}
          </ul>

          {activeThread ? (
            <AdvisingChatPanel
              studentId={activeThread.studentId}
              initialTermId={activeThread.termId}
            />
          ) : null}
        </div>
      )}
    </section>
  );
}
