import { CoordinatorStudentDetails } from "@/components/students/coordinatorStudentDetails";

export default async function CoordinatorStudentDetailsPage({
  params,
  searchParams,
}: {
  params: Promise<{ studentId: string }>;
  searchParams: Promise<{ term?: string | string[] }>;
}) {
  const { studentId } = await params;
  const query = await searchParams;
  return <CoordinatorStudentDetails studentId={studentId} termId={typeof query.term === "string" ? query.term : undefined} />;
}
