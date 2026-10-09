import type { Metadata } from "next";
import { CoordinatorStudentDetails } from "@/components/students/coordinatorStudentDetails";

export const metadata: Metadata = { title: "Student details | GUC Advising" };

export default async function AdminStudentDetailsPage({
  params,
  searchParams,
}: PageProps<"/admin/students/[studentId]">) {
  const [{ studentId }, query] = await Promise.all([params, searchParams]);
  return (
    <CoordinatorStudentDetails
      studentId={studentId}
      termId={typeof query.term === "string" ? query.term : undefined}
      workspace="administrator"
    />
  );
}
