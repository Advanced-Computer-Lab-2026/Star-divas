"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import PageHeader from "@/components/shared/pageHeader";
import SectionHeading from "@/components/shared/sectionHeading";
import Alert from "@/components/ui/alert";
import CreateSomethingButton from "@/components/ui/createSomethingButton";
import EmptyState from "@/components/ui/emptyState";
import SecondaryButton from "@/components/ui/secondaryButton";
import {
  ASSESSMENT_TAGS, ATTENDANCE_OPTIONS, TEACHING_TAGS,
  type Attendance, type OwnReview, type ReviewOption, type ReviewWorkspace,
} from "@/types/professorReview.types";
import {
  ReviewFeedback, ReviewLoading, REVIEW_FIELD, REVIEW_LINK, REVIEW_PANEL,
  reviewHref, reviewMutation, reviewRequest, useReviewResource,
} from "./reviewUi";

function optionKey(option: ReviewOption) {
  return `${option.course.id}:${option.term.id}`;
}

function fieldsetTags(name: string, title: string, tags: readonly string[], selected: readonly string[]) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium text-ink">{title}</legend>
      <div className="flex flex-wrap gap-2">
        {tags.map((tag) => (
          <label key={tag} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-hairline px-3 text-sm text-body">
            <input type="checkbox" name={name} value={tag} defaultChecked={selected.includes(tag)} className="accent-primary" />
            {tag}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function ReviewForm({ option, existing, onSaved, onCancel }: {
  option: ReviewOption;
  existing?: OwnReview;
  onSaved: (notice: string) => void;
  onCancel: () => void;
}) {
  const [attendance, setAttendance] = useState<Attendance | "">(existing?.attendance ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const canRate = attendance === "regularly" || attendance === "occasionally";

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const score = form.get("lectureScore");
    setSaving(true);
    setError("");
    try {
      await reviewRequest(existing ? `/reviews/${existing.id}` : "/reviews", reviewMutation(existing ? "PATCH" : "POST", {
        professorId: option.professorId,
        courseId: option.course.id,
        termId: option.term.id,
        attendance,
        lectureScore: canRate && score ? Number(score) : null,
        teachingTags: form.getAll("teachingTags"),
        assessmentTags: form.getAll("assessmentTags"),
        comment: form.get("comment"),
      }));
      onSaved(existing ? "Your review was updated." : "Your anonymous review was published.");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Couldn’t save the review.");
      setSaving(false);
    }
  }
  return (
    <form onSubmit={save} className="space-y-4 border-t border-hairline pt-4">
      <fieldset disabled={saving} className="space-y-4">
        <legend className="text-title-md font-medium text-ink">{existing ? "Edit your review" : "Your feedback"}</legend>
        {existing?.status === "hidden" ? <Alert tone="info">A moderator hid this review. Your changes will stay hidden until a moderator restores it.</Alert> : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-2 text-sm font-medium text-ink">
            <span className="block">How often did you attend this professor’s lectures?</span>
            <select className={REVIEW_FIELD} value={attendance} required onChange={(event) => setAttendance(event.target.value as Attendance | "")}>
              <option value="">Choose frequency</option>
              {Object.entries(ATTENDANCE_OPTIONS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          {canRate ? (
            <label className="space-y-2 text-sm font-medium text-ink">
              <span className="block">How useful were the live lectures? (optional)</span>
              <select className={REVIEW_FIELD} name="lectureScore" defaultValue={existing?.lectureScore ?? ""}>
                <option value="">Skip rating</option>
                <option value="5">5 — Extremely useful</option>
                <option value="4">4 — Very useful</option>
                <option value="3">3 — Moderately useful</option>
                <option value="2">2 — Slightly useful</option>
                <option value="1">1 — Not useful</option>
              </select>
            </label>
          ) : null}
        </div>
        {fieldsetTags("teachingTags", "Teaching style (optional)", TEACHING_TAGS, existing?.teachingTags ?? [])}
        {fieldsetTags("assessmentTags", "Quizzes and exams (optional)", ASSESSMENT_TAGS, existing?.assessmentTags ?? [])}
        <label className="block space-y-2 text-sm font-medium text-ink">
          <span className="block">What helped you learn or prepare? (optional)</span>
          <textarea className={REVIEW_FIELD} name="comment" rows={4} maxLength={1000} defaultValue={existing?.comment}
            aria-describedby="anonymous-review-hint" />
        </label>
        <p id="anonymous-review-hint" className="text-sm text-muted">
          Your feedback appears as Anonymous GUC Student. Leave out names of students, section details, and exact quiz or exam questions.
        </p>
      </fieldset>
      {error ? <Alert tone="error">{error}</Alert> : null}
      <div className="flex flex-wrap gap-2">
        <CreateSomethingButton type="submit" isLoading={saving} showIcon={false}>{existing ? "Save changes" : "Publish anonymously"}</CreateSomethingButton>
        {existing ? <SecondaryButton onClick={onCancel} disabled={saving}>Cancel edit</SecondaryButton> : null}
      </div>
    </form>
  );
}

function OwnReviewCard({ review, onEdit, onRemoved }: {
  review: OwnReview; onEdit: () => void; onRemoved: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function remove() {
    setBusy(true);
    setError("");
    try {
      await reviewRequest(`/reviews/${review.id}`, reviewMutation("DELETE"));
      onRemoved();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Couldn’t delete the review.");
      setBusy(false);
    }
  }
  return (
    <li className={`${REVIEW_PANEL} space-y-3`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link className={`-ml-3 ${REVIEW_LINK}`} href={reviewHref(`/professors/${review.professorId}`, { course: review.course.code })}>
          {review.professorName}
        </Link>
        <span className="text-sm font-medium text-muted">{review.status === "hidden" ? "Hidden by a moderator" : "Published anonymously"}</span>
      </div>
      <ReviewFeedback review={review} />
      {error ? <Alert tone="error">{error}</Alert> : null}
      {confirm ? (
        <div className="space-y-2">
          <p className="text-sm text-body">Delete your review? Its feedback and rating will disappear.</p>
          <div className="flex flex-wrap gap-2">
            <SecondaryButton onClick={remove} disabled={busy} tone="danger">Confirm deletion</SecondaryButton>
            <SecondaryButton onClick={() => setConfirm(false)} disabled={busy}>Keep review</SecondaryButton>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <SecondaryButton onClick={onEdit}>Edit</SecondaryButton>
          <SecondaryButton onClick={() => setConfirm(true)}>Delete</SecondaryButton>
        </div>
      )}
    </li>
  );
}

export default function StudentReviewWorkspace({ initial }: {
  initial: { professor?: string; course?: string; edit?: string };
}) {
  const { data, error, reload } = useReviewResource<ReviewWorkspace>("/reviews");
  const [prefill, setPrefill] = useState(initial);
  const [selection, setSelection] = useState<{ offering: string; professor: string }>();
  const [notice, setNotice] = useState("");
  const requestedReview = data?.reviews.find((review) => review.id === prefill.edit);
  const matchingOptions = (prefill.course || prefill.professor) ? data?.options.filter((option) =>
    (!prefill.professor || option.professorId === prefill.professor) && (!prefill.course || option.course.code === prefill.course)) : undefined;
  const suggested = matchingOptions?.find((option) => option.isOpen) ?? matchingOptions?.[0];
  const offering = selection?.offering ?? (requestedReview ? `${requestedReview.course.id}:${requestedReview.term.id}` : suggested ? optionKey(suggested) : "");
  const professors = data?.options.filter((option) => optionKey(option) === offering) ?? [];
  const professor = selection?.professor ?? requestedReview?.professorId ?? suggested?.professorId ?? "";
  const selected = professors.find((option) => option.professorId === professor);
  const existing = data?.reviews.find((review) => review.professorId === professor && review.course.id === selected?.course.id);
  const offerings = new Map(data?.options.map((option) => [optionKey(option), option]));

  function reset() {
    setPrefill({});
    setSelection({ offering: "", professor: "" });
  }

  function complete(message: string) {
    setNotice(message);
    reset();
    reload();
  }

  function edit(review: OwnReview) {
    setPrefill({ edit: review.id });
    setSelection(undefined);
    setNotice("");
    document.getElementById("review-editor")?.focus();
  }

  return (
    <div className="space-y-section">
      <PageHeader title="My lecture reviews" back={{ href: "/professors", label: "Lecture reviews" }}
        description="Choose a course and the professor whose lectures you attended. Reviews open after the term’s last teaching day." />
      {notice ? <Alert tone="success">{notice}</Alert> : null}
      {!data ? <ReviewLoading error={error} retry={reload} /> : <>
        <section className={`${REVIEW_PANEL} space-y-4`} id="review-editor" tabIndex={-1} aria-labelledby="review-editor-title">
          <SectionHeading id="review-editor-title" title="Review a course" />
          {offerings.size ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="space-y-2 text-sm font-medium text-ink">
                <span className="block">Course and term</span>
                <select className={REVIEW_FIELD} value={offering} onChange={(event) => {
                  const next = event.target.value;
                  const choices = data.options.filter((option) => optionKey(option) === next);
                  setPrefill({});
                  setSelection({ offering: next, professor: choices.length === 1 ? choices[0].professorId : "" });
                }}>
                  <option value="">Choose a course you took</option>
                  {[...offerings].map(([key, item]) => <option key={key} value={key}>{item.course.code} · {item.course.title} · {item.term.label}</option>)}
                </select>
              </label>
              <label className="space-y-2 text-sm font-medium text-ink">
                <span className="block">Professor whose lectures you attended</span>
                <select className={REVIEW_FIELD} value={professor} disabled={!offering} onChange={(event) => {
                  setPrefill({});
                  setSelection({ offering, professor: event.target.value });
                }}>
                  <option value="">Choose an instructor</option>
                  {professors.map((item) => <option key={item.professorId} value={item.professorId}>{item.professorName}</option>)}
                </select>
              </label>
            </div>
          ) : <EmptyState title="No reviewable courses found">Courses need a verified enrollment and a published offering with a listed instructor.</EmptyState>}
          {requestedReview && !selected ? <Alert tone="info">This offering is no longer available for editing. You can still delete the review below.</Alert> : null}
          {selected && !selected.isOpen ? (
            <Alert tone="info">{selected.opensOn
              ? `Reviews for this offering open on ${new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "UTC" }).format(new Date(selected.opensOn))} (Cairo time).`
              : "Reviews are unavailable until a teaching end date is set."}</Alert>
          ) : null}
          {selected?.isOpen ? (
            <ReviewForm key={`${optionKey(selected)}:${professor}:${existing?.id ?? "new"}`}
              option={selected} existing={existing} onSaved={complete} onCancel={reset} />
          ) : null}
        </section>
        <section className="space-y-4" aria-labelledby="own-reviews-title">
          <SectionHeading id="own-reviews-title" title="Your reviews" />
          {data.reviews.length ? <ul className="space-y-3">
            {data.reviews.map((review) => <OwnReviewCard key={review.id} review={review}
              onEdit={() => edit(review)} onRemoved={() => complete("Your review was deleted.")} />)}
          </ul> : <EmptyState title="You haven’t submitted a review yet" />}
        </section>
      </>}
    </div>
  );
}
