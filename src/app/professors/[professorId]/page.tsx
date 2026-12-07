import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ProfessorProfile from "@/components/professor-reviews/professorProfile";
import { getReviewPageActor } from "@/lib/professorReviewPage";
import { professorIdSchema, professorProfileSchema } from "@/validators/professorReview.validator";

export const metadata: Metadata = { title: "Professor reviews" };

export default async function ProfessorPage({ params, searchParams }: {
  params: Promise<{ professorId: string }>;
  searchParams: Promise<Record<string, unknown>>;
}) {
  const actor = await getReviewPageActor();
  const id = professorIdSchema.safeParse((await params).professorId);
  if (!id.success) notFound();
  const query = professorProfileSchema.catch({ page: 1 }).parse(await searchParams);
  return <ProfessorProfile key={`${id.data}:${JSON.stringify(query)}`} id={id.data} query={query}
    student={actor.role === "normalStudent" || actor.role === "advisingStudent"} />;
}
