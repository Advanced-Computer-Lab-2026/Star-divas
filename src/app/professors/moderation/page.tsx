import type { Metadata } from "next";
import { redirect } from "next/navigation";
import ReviewModerationQueue from "@/components/professor-reviews/reviewModerationQueue";
import { getReviewPageActor } from "@/lib/professorReviewPage";
import { professorProfileSchema } from "@/validators/professorReview.validator";

export const metadata: Metadata = { title: "Lecture review moderation" };

export default async function ModerationPage({ searchParams }: { searchParams: Promise<Record<string, unknown>> }) {
  const actor = await getReviewPageActor();
  if (actor.role !== "coordinator" && actor.role !== "administrator") redirect("/professors");
  const { page } = professorProfileSchema.catch({ page: 1 }).parse(await searchParams);
  return <ReviewModerationQueue key={page} page={page} />;
}
