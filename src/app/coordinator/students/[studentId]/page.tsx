import { CoordinatorStudentDetails } from "@/components/students/coordinatorStudentDetails";

export default async function CoordinatorStudentDetailsPage({
  params,
}: {
  params: Promise<{ studentId: string }>;
}) {
  const { studentId } = await params;
  return <CoordinatorStudentDetails studentId={studentId} />;
}