import { AdvisingStudentDetailsView } from "@/components/advisors/advisingStudentDetails";
export default async function AdvisingStudentPage({ params, searchParams }: { params: Promise<{ studentId: string }>; searchParams: Promise<{ term?: string | string[] }> }) {
  const query = await searchParams;
  return <AdvisingStudentDetailsView studentId={(await params).studentId} termId={typeof query.term === "string" ? query.term : undefined} />;
}
