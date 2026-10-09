import type { Metadata } from "next";
import AcademicHistoryView from "@/components/academic-history/academicHistoryView";

export const metadata: Metadata = {
  title: "Student academic history",
};

export default async function AdvisingStudentAcademicHistoryPage({
  params,
}: {
  params: Promise<{ studentId: string }>;
}) {
  const { studentId } = await params;
  return <AcademicHistoryView studentId={studentId} staffView />;
}
