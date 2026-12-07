"use client";

import type { FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import EmptyState from "@/components/ui/emptyState";
import SecondaryButton from "@/components/ui/secondaryButton";
import { TextField } from "@/components/ui/textField";
import PageHeader from "@/components/shared/pageHeader";
import type { ProfessorEntry } from "@/types/professorReview.types";
import {
  LectureScore, ReviewLoading, ReviewPagination, REVIEW_FIELD, REVIEW_LINK, REVIEW_PANEL, reviewHref, useReviewResource,
} from "./reviewUi";

export default function ProfessorDirectory({ query, student, moderator }: {
  query: { q: string; course?: string; offeringTerm?: string; sort: string; page: number };
  student: boolean;
  moderator: boolean;
}) {
  const router = useRouter();
  const { data, error, reload } = useReviewResource<{ entries: ProfessorEntry[]; pageCount: number }>(reviewHref("", query));
  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    router.push(reviewHref("/professors", { ...query, q: String(form.get("q")).trim(), sort: String(form.get("sort")), page: 1 }));
  }

  const scoped = Boolean(query.course);
  return (
    <div className="space-y-6">
      <PageHeader title={scoped ? `Lecture reviews for ${query.course}` : "Lecture reviews"}
        description={query.offeringTerm
          ? "Choose an instructor from your course offering to read feedback from students who took the course."
          : "Find out what live lectures are like and how students prepared for quizzes and exams."}
        back={scoped ? { href: "/professors", label: "All professors" } : undefined}
        actions={<>
          {student ? <Link href="/professors/my-reviews" className={REVIEW_LINK}>My reviews</Link> : null}
          {moderator ? <Link href="/professors/moderation" className={REVIEW_LINK}>Moderate reviews</Link> : null}
        </>}
      />
      {!query.offeringTerm ? (
        <form onSubmit={search} className={`${REVIEW_PANEL} flex flex-wrap items-end gap-4`}>
          <div className="min-w-0 flex-1">
            <TextField label="Professor or course" type="search" name="q" defaultValue={query.q} maxLength={100} placeholder="Name, course code, or title" />
          </div>
          <label className="space-y-2 text-sm font-medium text-ink">
            <span className="block">Sort by</span>
            <select name="sort" defaultValue={query.sort} className={REVIEW_FIELD}>
              <option value="name">Professor name</option>
              <option value="rating">Lecture usefulness</option>
              <option value="reviews">Most reviewed</option>
            </select>
          </label>
          <SecondaryButton type="submit">Search</SecondaryButton>
        </form>
      ) : null}
      {!data ? <ReviewLoading error={error} retry={reload} /> : <>
        {data.entries.length === 0 ? (
          <EmptyState title={query.offeringTerm ? "No instructors listed for this offering" : "No professors found"}>
            {query.offeringTerm ? "Search the directory for past instructors and reviews for this course." : "Try another professor name or course code."}
            {query.offeringTerm ? <Link href={reviewHref("/professors", { q: query.course })} className={REVIEW_LINK}>Search past offerings</Link> : null}
          </EmptyState>
        ) : (
          <ul aria-label="Professors" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {data.entries.map((professor) => (
              <li key={professor.id} className={`${REVIEW_PANEL} flex min-w-0 flex-col items-start gap-3`}>
                <h2 className="break-words text-title-md font-medium text-ink">{professor.name}</h2>
                <p className="text-sm text-muted">{professor.courses.map((course) => course.code).join(" · ")}</p>
                <LectureScore summary={professor} />
                <Link
                  className={`mt-auto -ml-3 ${REVIEW_LINK}`}
                  href={reviewHref(`/professors/${professor.id}`, { course: query.course })}
                  aria-label={`Read reviews for ${professor.name}`}
                >Read reviews <span className="ml-2" aria-hidden="true">→</span></Link>
              </li>
            ))}
          </ul>
        )}
        <ReviewPagination page={query.page} pageCount={data.pageCount} href={(page) => reviewHref("/professors", { ...query, page })} />
      </>}
    </div>
  );
}
