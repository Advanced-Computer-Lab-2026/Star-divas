import type { Metadata } from "next";
import StudentScheduleScreen from "@/components/student-schedule/studentScheduleScreen";

export const metadata: Metadata = { title: "Student schedule | GUC Advising" };

export default async function StudentSchedulePage({ params, searchParams }: {
  params: Promise<{ studentId: string }>;
  searchParams: Promise<{ term?: string | string[] }>;
}) {
  const [{ studentId }, { term }] = await Promise.all([params, searchParams]);
  return <StudentScheduleScreen studentId={studentId} term={Array.isArray(term) ? term[0] : term} />;
}
