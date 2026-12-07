"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import Alert from "@/components/ui/alert";
import SecondaryButton from "@/components/ui/secondaryButton";
import { ATTENDANCE_OPTIONS, type PublishedReview, type ReviewSummary } from "@/types/professorReview.types";

export const REVIEW_PANEL = "rounded-md border border-hairline bg-canvas p-4 shadow-[var(--shadow-card)] md:p-6";
export const REVIEW_FIELD = "min-h-11 w-full rounded-md border border-border-strong bg-canvas px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus-ring";
export const REVIEW_LINK = "inline-flex min-h-11 items-center rounded-md px-3 text-sm font-medium text-link underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus-ring";

export async function reviewRequest<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`/api/professors${path}`, { cache: "no-store", ...options });
  const payload = await response.json() as {
    data?: T;
    error?: string;
    details?: { formErrors: string[]; fieldErrors: Record<string, string[]> };
  };
  if (!response.ok) {
    const detail = payload.details?.formErrors[0] ?? Object.values(payload.details?.fieldErrors ?? {}).flat()[0];
    throw new Error(detail ?? payload.error ?? "The request couldn’t be completed.");
  }
  return payload.data as T;
}

export function reviewMutation(method: string, data?: unknown): RequestInit {
  return data === undefined ? { method } : {
    method,
    body: JSON.stringify(data),
    headers: { "Content-Type": "application/json" },
  };
}

export function useReviewResource<T>(path: string) {
  const [version, setVersion] = useState(0);
  const key = `${path}:${version}`;
  const [result, setResult] = useState<{ key: string; data?: T; error?: string }>();
  useEffect(() => {
    const controller = new AbortController();
    reviewRequest<T>(path, { signal: controller.signal }).then(
      (data) => { if (!controller.signal.aborted) setResult({ key, data }); },
      (error: unknown) => { if (!controller.signal.aborted) setResult({ key, error: error instanceof Error ? error.message : "Couldn’t load the page." }); },
    );
    return () => controller.abort();
  }, [path, key]);

  return {
    data: result?.key === key ? result.data : undefined,
    error: result?.key === key ? result.error : undefined,
    reload: () => setVersion((current) => current + 1),
  };
}

export function ReviewLoading({ error, retry }: { error?: string; retry: () => void }) {
  return error ? (
    <Alert tone="error">
      <p>{error}</p>
      <SecondaryButton className="mt-3" onClick={retry}>Try again</SecondaryButton>
    </Alert>
  ) : <Alert>Loading lecture reviews…</Alert>;
}

export function reviewHref(path: string, params: Record<string, string | number | undefined>) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value) query.set(key, String(value));
  });
  return query.size ? `${path}?${query}` : path;
}

export function ReviewPagination({ page, pageCount, href }: {
  page: number;
  pageCount: number;
  href: (page: number) => string;
}) {
  if (pageCount < 2 && page === 1) return null;
  return (
    <nav aria-label="Results pages" className="flex flex-wrap items-center gap-2">
      {page > 1 ? <Link className={REVIEW_LINK} href={href(Math.max(1, Math.min(page - 1, pageCount)))}>Previous</Link> : null}
      <span className="px-3 text-sm text-muted">Page {page} of {Math.max(1, pageCount)}</span>
      {page < pageCount ? <Link className={REVIEW_LINK} href={href(page + 1)}>Next</Link> : null}
    </nav>
  );
}

export function LectureScore({ summary, prominent = false }: { summary: ReviewSummary; prominent?: boolean }) {
  return (
    <div>
      {prominent ? <p className="text-sm font-medium text-primary">Live lecture usefulness</p> : null}
      <p className={prominent ? "mt-2 text-display-md font-medium text-ink tabular-nums" : "text-sm font-medium text-ink tabular-nums"}>
        {summary.average === null ? "No lecture ratings yet" : <>{summary.average.toFixed(1)} <span className="text-sm text-muted">/ 5</span></>}
      </p>
      <p className="mt-1 text-sm text-muted">
        {summary.scoreCount} lecture {summary.scoreCount === 1 ? "rating" : "ratings"} · {summary.reviewCount} {summary.reviewCount === 1 ? "review" : "reviews"}
      </p>
    </div>
  );
}

export function ReviewTags({ title, tags }: { title: string; tags: string[] }) {
  if (!tags.length) return null;
  return (
    <div>
      <p className="text-sm font-medium text-ink">{title}</p>
      <ul className="mt-2 flex flex-wrap gap-2">
        {tags.map((tag) => <li key={tag} className="rounded-full bg-surface-soft px-3 py-1 text-sm text-body">{tag}</li>)}
      </ul>
    </div>
  );
}

export function ReviewFeedback({ review }: { review: Omit<PublishedReview, "mine"> }) {
  return (
    <div className="space-y-3">
      <p className="text-sm font-medium text-ink">{review.course.code} <span className="font-normal text-muted">· {review.term.label}</span></p>
      <p className="text-sm text-muted">
        {review.lectureScore === null ? null : <><strong className="font-medium text-ink">{review.lectureScore}/5</strong> for live lectures · </>}
        Attendance: {ATTENDANCE_OPTIONS[review.attendance].toLowerCase()}
      </p>
      <ReviewTags title="Teaching style" tags={review.teachingTags} />
      <ReviewTags title="Quizzes and exams" tags={review.assessmentTags} />
      {review.comment ? <p className="whitespace-pre-wrap break-words text-sm text-body">{review.comment}</p> : null}
    </div>
  );
}
