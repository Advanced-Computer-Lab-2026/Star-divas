import type { Metadata } from "next";
import { redirect } from "next/navigation";
import StudentReviewWorkspace from "@/components/professor-reviews/studentReviewWorkspace";
import { getReviewPageActor } from "@/lib/professorReviewPage";

export const metadata: Metadata = { title: "My lecture reviews" };

export default async function MyReviewsPage({ searchParams }: {
  searchParams: Promise<{ professor?: string; course?: string; edit?: string }>;
}) {
  const actor = await getReviewPageActor();
  if (actor.role !== "normalStudent" && actor.role !== "advisingStudent") redirect("/professors");
  const initial = await searchParams;
  return <StudentReviewWorkspace key={JSON.stringify(initial)} initial={initial} />;
}
