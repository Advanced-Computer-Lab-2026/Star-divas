import type { Metadata } from "next";
import { cookies } from "next/headers";
import { getActorFromSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";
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
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const actor = token ? await getActorFromSessionToken(token) : null;
  const base = actor?.role === "coordinator" ? "/coordinator/students" : "/advisor/students";
  return <AcademicHistoryView studentId={studentId} staffView backHref={`${base}/${encodeURIComponent(studentId)}`} />;
}
