import { AdvisingStudentDetailsView } from "@/components/advisors/advisingStudentDetails";
export default async function AdvisingStudentPage({ params }: { params: Promise<{ studentId: string }> }) {
  return <AdvisingStudentDetailsView studentId={(await params).studentId} />;
}
