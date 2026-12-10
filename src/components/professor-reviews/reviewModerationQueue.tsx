"use client";

import { useState, type FormEvent } from "react";
import PageHeader from "@/components/shared/pageHeader";
import Alert from "@/components/ui/alert";
import EmptyState from "@/components/ui/emptyState";
import SecondaryButton from "@/components/ui/secondaryButton";
import { TextField } from "@/components/ui/textField";
import type { ModerationItem } from "@/types/professorReview.types";
import {
  ReviewFeedback, ReviewLoading, ReviewPagination, REVIEW_FIELD, REVIEW_PANEL,
  reviewHref, reviewMutation, reviewRequest, useReviewResource,
} from "./reviewUi";

function ModerationCard({ item, onSaved }: { item: ModerationItem; onSaved: (message: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function moderate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const action = data.get("action");
    setBusy(true);
    setError("");
    try {
      await reviewRequest(`/moderation/${item.review.id}`, reviewMutation("PATCH", { action, reason: data.get("reason") }));
      onSaved(action === "hide" ? "Review hidden." : action === "restore" ? "Review restored." : "Reports dismissed.");
    } catch (error) {
      setBusy(false);
      setError(error instanceof Error ? error.message : "Couldn’t update the review.");
    }
  }
  return (
    <li className={`${REVIEW_PANEL} space-y-4`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-title-md font-medium text-ink">{item.professorName}</h2>
        <p className="text-sm font-medium text-muted">{item.status === "hidden" ? "Hidden" : "Published"}</p>
      </div>
      <ReviewFeedback review={item.review} />
      {item.reports.length ? <p className="text-sm text-body">{item.reports.length} open {item.reports.length === 1 ? "report" : "reports"} · {Array.from(new Set(item.reports.map((report) => report.reason))).join(" · ")}</p> : null}
      {item.reason ? <p className="break-words text-sm text-muted">Last decision: {item.reason}</p> : null}
      <form onSubmit={moderate} className="border-t border-hairline pt-4">
        <fieldset disabled={busy} className="flex flex-wrap items-end gap-4">
          <legend className="sr-only">Moderation decision</legend>
          <label className="space-y-2 text-sm font-medium text-ink">
            <span className="block">Action</span>
            <select className={REVIEW_FIELD} name="action">
              {item.status === "hidden" ? <option value="restore">Restore review</option> : <option value="hide">Hide review</option>}
              {item.reports.length ? <option value="dismiss">Dismiss reports</option> : null}
            </select>
          </label>
          <div className="min-w-0 flex-1">
            <TextField label="Decision reason" name="reason" required minLength={3} maxLength={300} />
          </div>
          <SecondaryButton type="submit">{busy ? "Saving…" : "Save decision"}</SecondaryButton>
        </fieldset>
        {error ? <Alert className="mt-3" tone="error">{error}</Alert> : null}
      </form>
    </li>
  );
}

export default function ReviewModerationQueue({ page }: { page: number }) {
  const { data, error, reload } = useReviewResource<{ items: ModerationItem[]; pageCount: number }>(reviewHref("/moderation", { page }));
  const [notice, setNotice] = useState("");
  return (
    <div className="space-y-6">
      <PageHeader title="Review moderation" back={{ href: "/professors", label: "Lecture reviews" }}
        description="Review reports and manage hidden feedback. Students’ identities are private." />
      {notice ? <Alert tone="success">{notice}</Alert> : null}
      {!data ? <ReviewLoading error={error} retry={reload} /> : <>
        {data.items.length ? <ul className="space-y-4">
          {data.items.map((item) => <ModerationCard key={item.review.id} item={item} onSaved={(message) => {
            setNotice(message);
            reload();
          }} />)}
        </ul> : <EmptyState title="The queue is clear">Reported and hidden reviews will appear here.</EmptyState>}
        <ReviewPagination page={page} pageCount={data.pageCount} href={(target) => reviewHref("/professors/moderation", { page: target })} />
      </>}
    </div>
  );
}
