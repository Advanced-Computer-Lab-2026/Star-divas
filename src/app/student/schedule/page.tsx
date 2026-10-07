import type { Metadata } from "next";
import StudentScheduleScreen from "@/components/student-schedule/studentScheduleScreen";

export const metadata: Metadata = { title: "My schedule | GUC Advising" };

export default async function StudentSchedulePage({ searchParams }: {
  searchParams: Promise<{ term?: string | string[] }>;
}) {
  const { term } = await searchParams;
  return <StudentScheduleScreen term={Array.isArray(term) ? term[0] : term} />;
}
