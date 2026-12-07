import type { Metadata } from "next";
import { redirect } from "next/navigation";
import ProfessorDirectory from "@/components/professor-reviews/professorDirectory";
import { getReviewPageActor } from "@/lib/professorReviewPage";
import { professorReviewService } from "@/services/professorReview.service";
import { professorDirectorySchema } from "@/validators/professorReview.validator";

export const metadata: Metadata = { title: "Lecture reviews" };

export default async function ProfessorsPage({ searchParams }: { searchParams: Promise<Record<string, unknown>> }) {
  const actor = await getReviewPageActor();
  const query = professorDirectorySchema.catch({ q: "", sort: "name", page: 1 }).parse(await searchParams);
  if (query.course && query.offeringTerm && query.page === 1) {
    const { entries } = await professorReviewService.directory(query, actor);
    if (entries.length === 1) redirect(`/professors/${entries[0].id}?course=${encodeURIComponent(query.course)}`);
  }
  return <ProfessorDirectory key={JSON.stringify(query)} query={query}
    student={actor.role === "normalStudent" || actor.role === "advisingStudent"}
    moderator={actor.role === "coordinator" || actor.role === "administrator"} />;
}
