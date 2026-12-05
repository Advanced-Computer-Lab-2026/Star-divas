"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import SectionHeading from "@/components/shared/sectionHeading";
import Alert from "@/components/ui/alert";
import CreateSomethingButton from "@/components/ui/createSomethingButton";
import DropDown from "@/components/ui/dropDown";
import EmptyState from "@/components/ui/emptyState";
import FilledTextField from "@/components/ui/filledTextField";
import SecondaryButton from "@/components/ui/secondaryButton";
import { ADVISING_CHAT_MAX_LENGTH, type ChatMessage, type ChatTermOption, type ChatThread } from "@/types/advisingChat.types";
import { formatCairoDateTime } from "@/utils/format.utils";

const REFRESH_MS = 8_000;

class ChatRequestError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { credentials: "same-origin", cache: "no-store", ...init });
  const result = await res.json().catch(() => null) as { data?: T; error?: string } | null;
  if (!res.ok || !result?.data) {
    throw new ChatRequestError(res.status, result?.error ?? "Chat is temporarily unavailable. Please try again.");
  }
  return result.data;
}

function isAccessFailure(error: unknown) {
  return error instanceof ChatRequestError && [401, 403, 404].includes(error.status);
}

function errorText(error: unknown) {
  return error instanceof ChatRequestError ? error.message : "Chat is temporarily unavailable. Please try again.";
}

function mergeMessages(existing: ChatMessage[], incoming: ChatMessage[]) {
  if (!incoming.length) return existing;
  const messages = new Map([...existing, ...incoming].map((message) => [message.id, message]));
  return [...messages.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
}

const notices: Record<Exclude<ChatThread["writeState"], "open">, string> = {
  audit: "Read-only audit view. Coordinators can read the complete conversation but cannot send messages.",
  noTerm: "No academic terms are configured yet.",
  noAdvisor: "No active advisor is assigned. You can still read your earlier messages.",
};

function MessageList({ messages }: { messages: ChatMessage[] }) {
  return (
    <ol className="space-y-4" aria-label="Messages">
      {messages.map((message) => (
        <li key={message.id} className={`flex ${message.isOwn ? "justify-end" : "justify-start"}`}>
          <div className={`min-w-0 max-w-[90%] rounded-xl px-4 py-3 sm:max-w-[75%] ${message.isOwn
            ? "bg-primary-container text-on-primary-container" : "bg-surface-container-high text-ink"}`}>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="break-words text-sm font-medium">{message.isOwn ? "You" : message.senderName}</span>
              <span className="text-sm">{!message.isOwn && (message.senderRole === "advisor" ? "Advisor" : "Student")}</span>
              <time className="text-sm tabular-nums" dateTime={message.createdAt}>{formatCairoDateTime(message.createdAt)}</time>
            </div>
            <p className="mt-1 whitespace-pre-wrap [overflow-wrap:anywhere]">{message.text}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

function ChatConversation({ studentId, termId, knownTerms, onTerms, onSelect }: {
  studentId: string;
  termId: string;
  knownTerms: ChatTermOption[];
  onTerms: (terms: ChatTermOption[]) => void;
  onSelect: (termId: string) => void;
}) {
  const heading = useId();
  const [thread, setThread] = useState<ChatThread | null>(null);
  const [readError, setReadError] = useState("");
  const [olderError, setOlderError] = useState("");
  const [sendError, setSendError] = useState("");
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState("");
  const [draftContext, setDraftContext] = useState<string | null>(null);
  const current = useRef<ChatThread | null>(null);
  const generation = useRef(0);
  const lifecycle = useRef<AbortSignal | null>(null);
  const refresh = useRef<((fresh?: boolean) => Promise<void>) | null>(null);
  const timeline = useRef<HTMLDivElement>(null);
  const stickToEnd = useRef(true);
  const endpoint = `/api/advising/students/${encodeURIComponent(studentId)}/messages`;

  function commit(value: ChatThread | null) {
    if (!value) generation.current += 1;
    current.current = value;
    setThread(value);
  }

  useEffect(() => {
    const controller = new AbortController();
    lifecycle.current = controller.signal;
    let activeRead: Promise<void> | null = null;
    const read = async () => {
      try {
        for (let index = 0; index < 3; index += 1) {
          const previous = current.current;
          const last = previous?.messages.at(-1)?.id;
          let started = generation.current;
          const query = new URLSearchParams();
          if (termId || previous?.termId) query.set("termId", termId || previous!.termId!);
          if (last) query.set("after", last);
          const get = () => request<ChatThread>(`${endpoint}?${query}`, { signal: controller.signal });
          let next: ChatThread;
          try {
            next = await get();
          } catch (error) {
            if (!last || !(error instanceof ChatRequestError) || error.status !== 409) throw error;
            // A cursor from a revoked segment is no longer valid. Never retain its messages.
            if (controller.signal.aborted || generation.current !== started) return;
            commit(null);
            started = generation.current;
            query.delete("after");
            next = await get();
          }
          if (controller.signal.aborted || generation.current !== started) return;
          const active = current.current;
          const isDelta = query.has("after") && active?.termId === next.termId;
          commit(isDelta && active ? {
            ...next,
            messages: mergeMessages(active.messages, next.messages),
            olderCursor: active.olderCursor,
          } : next);
          onTerms(next.terms);
          setReadError("");
          if (!next.hasNewer) break;
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        if (isAccessFailure(error)) {
          commit(null);
          onTerms([]);
        }
        setReadError(errorText(error));
      }
    };
    const poll = (fresh = false): Promise<void> => {
      if (controller.signal.aborted || document.visibilityState !== "visible") return Promise.resolve();
      if (fresh && activeRead) return activeRead.then(() => poll());
      activeRead ??= read().finally(() => { activeRead = null; });
      return activeRead;
    };
    refresh.current = poll;
    void poll();
    const intervalId = window.setInterval(() => { void poll(); }, REFRESH_MS);
    const onVisible = () => { void poll(); };
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      controller.abort();
      window.clearInterval(intervalId);
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
      refresh.current = null;
    };
  }, [endpoint, onTerms, termId]);

  useLayoutEffect(() => {
    const list = timeline.current;
    if (list && stickToEnd.current) list.scrollTop = list.scrollHeight;
  }, [thread?.messages]);

  async function loadOlder() {
    const active = current.current;
    const signal = lifecycle.current;
    if (!active?.olderCursor || !active.termId || !signal || loadingOlder) return;
    const started = generation.current;
    setLoadingOlder(true);
    setOlderError("");
    try {
      const query = new URLSearchParams({ termId: active.termId, before: active.olderCursor });
      const previous = await request<ChatThread>(`${endpoint}?${query}`, { signal });
      if (signal.aborted || generation.current !== started) return;
      const latest = current.current;
      if (latest?.termId !== previous.termId || latest?.olderCursor !== active.olderCursor) return;
      stickToEnd.current = false;
      commit({ ...latest, messages: mergeMessages(latest.messages, previous.messages), olderCursor: previous.olderCursor });
    } catch (error) {
      if (signal.aborted || generation.current !== started) return;
      if (isAccessFailure(error) || (error instanceof ChatRequestError && error.status === 409)) {
        commit(null);
        await refresh.current?.(true);
      } else {
        setOlderError(errorText(error));
      }
    } finally {
      if (!signal.aborted) setLoadingOlder(false);
    }
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const active = current.current;
    const signal = lifecycle.current;
    if (!draft.trim() || !active?.termId || !active.assignmentToken
      || draftContext !== active.assignmentToken || !signal || sending) return;
    setSendError("");
    setSending(true);
    try {
      await request<ChatMessage>(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ termId: active.termId, text: draft, assignmentToken: draftContext }),
        signal,
      });
      if (signal.aborted) return;
      setDraft("");
      setDraftContext(null);
      stickToEnd.current = true;
      // Read from the last seen cursor rather than jumping ahead to the just-sent row.
      // Messages that arrived between the last poll and this send must still be shown.
      await refresh.current?.(true);
    } catch (error) {
      if (signal.aborted) return;
      setSendError(errorText(error));
      if (isAccessFailure(error)) commit(null);
      await refresh.current?.(true);
    } finally {
      if (!signal.aborted) setSending(false);
    }
  }

  const terms = thread?.terms ?? knownTerms;
  const staleDraft = !!draft && draftContext !== thread?.assignmentToken;
  return (
    <section aria-labelledby={heading} className="min-w-0 space-y-4 rounded-lg border border-hairline bg-canvas p-4 md:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <SectionHeading id={heading} title="Advising chat" />
          {thread?.role === "advisingStudent" && thread.advisorName ? (
            <p className="mt-1 text-sm text-muted">Assigned advisor: {thread.advisorName}</p>
          ) : null}
          {thread?.role === "advisor" ? <p className="mt-1 text-sm text-muted">Messages from your current assignment.</p> : null}
        </div>
        {terms.length > 0 ? (
          <div className="sm:w-56">
            <DropDown label="Academic term" placeholder="Selecting term…" pinnedValues={terms.map(({ id }) => id)}
              options={terms.map(({ id, season, academicYear, state }) => ({
                value: id, label: `${season} ${academicYear}${state === "current" ? " (current)" : ""}`,
              }))}
              value={thread?.termId ?? termId} disabled={sending} onChange={(event) => onSelect(event.target.value)} />
          </div>
        ) : null}
      </div>
      {readError ? <Alert tone="error">
        {readError}
        <div className="mt-2 flex flex-wrap gap-2">
          <SecondaryButton onClick={() => { void refresh.current?.(); }}>Retry</SecondaryButton>
          {!thread && termId ? <SecondaryButton onClick={() => onSelect("")}>Open default term</SecondaryButton> : null}
        </div>
      </Alert> : null}
      {!thread && !readError ? <Alert>Loading conversation…</Alert> : null}
      {thread ? <>
        {thread.writeState !== "open" ? <Alert tone="info">{notices[thread.writeState]}</Alert> : null}
        {thread.termId && !thread.messages.length ? (
          <EmptyState title="No messages yet">
            {thread.writeState === "open" ? "Send a message to start the conversation for this term." : "There are no messages in this term’s conversation."}
          </EmptyState>
        ) : null}
        {thread.messages.length ? (
          <div className="max-h-96 space-y-4 overflow-y-auto rounded-lg p-2" ref={timeline} role="region" aria-label="Conversation history"
            tabIndex={0} onScroll={(event) => {
              const { scrollHeight, scrollTop, clientHeight } = event.currentTarget;
              stickToEnd.current = scrollHeight - scrollTop - clientHeight < 48;
            }}>
            {thread.olderCursor ? (
              <div className="flex justify-center">
                <SecondaryButton disabled={loadingOlder} onClick={() => { void loadOlder(); }}>
                  {loadingOlder ? "Loading…" : "Load older messages"}
                </SecondaryButton>
              </div>
            ) : null}
            {olderError ? <Alert tone="error">{olderError}</Alert> : null}
            <div role="log" aria-label="Advising messages" aria-relevant="additions">
              <MessageList messages={thread.messages} />
            </div>
          </div>
        ) : null}
        {thread.writeState === "open" ? (
          <form onSubmit={send} className="space-y-3 border-t border-hairline pt-4">
            {sendError ? <Alert tone="error">{sendError}</Alert> : null}
            {staleDraft ? <Alert tone="info">
              The recipient changed while you were writing. Review your draft before sending it to the current recipient.
              <div className="mt-2">
                <SecondaryButton onClick={() => { setDraftContext(thread.assignmentToken); setSendError(""); }}>
                  Keep draft for current recipient
                </SecondaryButton>
              </div>
            </Alert> : null}
            <FilledTextField multiline label="Message" value={draft} maxLength={ADVISING_CHAT_MAX_LENGTH}
              disabled={sending} onChange={(event) => {
                if (!draft) setDraftContext(thread.assignmentToken);
                setDraft(event.target.value);
              }} />
            <div className="flex justify-end">
              <CreateSomethingButton type="submit" showIcon={false} isLoading={sending}
                disabled={!draft.trim() || staleDraft}>Send message</CreateSomethingButton>
            </div>
          </form>
        ) : null}
      </> : null}
    </section>
  );
}

function AdvisingChatPanelForStudent({ studentId, initialTermId = "" }: { studentId: string; initialTermId?: string }) {
  const [termId, setTermId] = useState(initialTermId);
  const [terms, setTerms] = useState<ChatTermOption[]>([]);
  return <ChatConversation key={termId} studentId={studentId} termId={termId} knownTerms={terms}
    onTerms={setTerms} onSelect={setTermId} />;
}

export default function AdvisingChatPanel({ studentId, initialTermId }: { studentId: string; initialTermId?: string }) {
  return <AdvisingChatPanelForStudent key={`${studentId}:${initialTermId ?? ""}`} studentId={studentId} initialTermId={initialTermId} />;
}
