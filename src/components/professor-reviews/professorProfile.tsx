"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import PageHeader from "@/components/shared/pageHeader";
import SectionHeading from "@/components/shared/sectionHeading";
import Alert from "@/components/ui/alert";
import EmptyState from "@/components/ui/emptyState";
import SecondaryButton from "@/components/ui/secondaryButton";
import { REPORT_REASONS, type PublishedReview, type ReviewPage } from "@/types/professorReview.types";
import {
  LectureScore, ReviewFeedback, ReviewLoading, ReviewPagination, REVIEW_FIELD, REVIEW_LINK, REVIEW_PANEL,
  reviewHref, reviewMutation, reviewRequest, useReviewResource,
} from "./reviewUi";

function ReportReview({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<"ready" | "sending" | "sent">("ready");
  const [error, setError] = useState("");
  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const reason = new FormData(event.currentTarget).get("reason");
    setStatus("sending");
    setError("");
    try {
      await reviewRequest(`/reviews/${id}/report`, reviewMutation("POST", { reason }));
      setStatus("sent");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Couldn’t send the report.");
      setStatus("ready");
    }
  }
  if (status === "sent") return <p role="status" className="text-sm text-success">Report sent to the moderators.</p>;
  return (
    <div>
      <SecondaryButton size="sm" aria-expanded={open} aria-controls={`report-${id}`} onClick={() => setOpen(!open)}>Report review</SecondaryButton>
      <form hidden={!open} id={`report-${id}`} onSubmit={send} className="mt-3 space-y-3">
        <label className="block space-y-2 text-sm font-medium text-ink">
          <span className="block">Report reason</span>
          <select className={REVIEW_FIELD} name="reason" required defaultValue="">
            <option value="" disabled>Choose a reason</option>
            {REPORT_REASONS.map((reason) => <option key={reason}>{reason}</option>)}
          </select>
        </label>
        {error ? <Alert tone="error">{error}</Alert> : null}
        <SecondaryButton type="submit" disabled={status === "sending"}>Send report</SecondaryButton>
      </form>
    </div>
  );
}

function ReviewCard({ review }: { review: PublishedReview }) {
  return (
    <li className={`${REVIEW_PANEL} space-y-4`}>
      <p className="text-sm font-medium text-primary">Anonymous GUC Student {review.mine ? <span className="text-muted">· Your review</span> : null}</p>
      <ReviewFeedback review={review} />
      {review.mine ? <Link href={reviewHref("/professors/my-reviews", { edit: review.id })} className={REVIEW_LINK}>Edit your review</Link> : <ReportReview id={review.id} />}
    </li>
  );
}

export default function ProfessorProfile({ id, query, student }: {
  id: string;
  query: { course?: string; term?: string; page: number };
  student: boolean;
}) {
  const router = useRouter();
  const path = `/professors/${id}`;
  const { data, error, reload } = useReviewResource<ReviewPage>(reviewHref(`/${id}`, query));
  function filter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const course = String(values.get("course"));
    const term = course === (query.course ?? "") ? String(values.get("term")) : "";
    router.push(reviewHref(path, { course, term }));
  }

  if (!data) return <>
    <PageHeader title="Professor reviews" back={{ href: "/professors", label: "Lecture reviews" }} />
    <div className="mt-6"><ReviewLoading error={error} retry={reload} /></div>
  </>;
  return (
    <div className="space-y-section">
      <PageHeader title={data.professor.name}
        back={{ href: "/professors", label: "Lecture reviews" }}
        description={data.course ? `${data.course.code} · ${data.course.title}` : "Student feedback by course and term."}
        actions={student ? <Link className={REVIEW_LINK}
          href={reviewHref("/professors/my-reviews", { professor: id, course: query.course })}>Write or edit a review</Link> : undefined}
      />
      <div className="grid items-start gap-4 lg:grid-cols-3">
        <section aria-label="Lecture rating summary" className={`${REVIEW_PANEL} bg-primary-container lg:col-span-1`}>
          <LectureScore summary={data.summary} prominent />
        </section>
        <form onSubmit={filter} className={`${REVIEW_PANEL} grid gap-4 sm:grid-cols-2 lg:col-span-2`}>
          <label className="space-y-2 text-sm font-medium text-ink">
            <span className="block">Course</span>
            <select name="course" defaultValue={query.course ?? ""} className={REVIEW_FIELD}>
              <option value="">All courses</option>
              {data.professor.courses.map((course) => <option key={course.id} value={course.code}>{course.code} · {course.title}</option>)}
            </select>
          </label>
          <label className="space-y-2 text-sm font-medium text-ink">
            <span className="block">Term</span>
            <select name="term" defaultValue={query.term ?? ""} className={REVIEW_FIELD}>
              <option value="">All terms</option>
              {data.terms.map((term) => <option key={term.id} value={term.id}>{term.label}</option>)}
            </select>
          </label>
          <div className="sm:col-span-2"><SecondaryButton type="submit">Apply filters</SecondaryButton></div>
        </form>
      </div>
      <section className="space-y-4" aria-labelledby="student-feedback">
        <SectionHeading id="student-feedback" title="Student feedback"
          description="Students describe their own lectures and the assessments used in their course and term." />
        {data.reviews.length ? (
          <ul className="space-y-3">
            {data.reviews.map((review) => <ReviewCard key={review.id} review={review} />)}
          </ul>
        ) : <EmptyState title="No published reviews for this selection">You can submit feedback after the last teaching day if you took the course.</EmptyState>}
        <ReviewPagination page={query.page} pageCount={data.pageCount} href={(page) => reviewHref(path, { ...query, page })} />
      </section>
    </div>
  );
}
