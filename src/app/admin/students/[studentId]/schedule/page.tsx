import type { Metadata } from "next";
import StudentScheduleScreen from "@/components/student-schedule/studentScheduleScreen";

export const metadata: Metadata = { title: "Student schedule | GUC Advising" };

export default async function AdminStudentSchedulePage({
  params,
  searchParams,
}: PageProps<"/admin/students/[studentId]/schedule">) {
  const [{ studentId }, query] = await Promise.all([params, searchParams]);
  return (
    <StudentScheduleScreen
      studentId={studentId}
      term={typeof query.term === "string" ? query.term : undefined}
    />
  );
}
