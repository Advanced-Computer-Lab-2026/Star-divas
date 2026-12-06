import type { Metadata } from "next";
import { cookies } from "next/headers";
import AcademicPlannerView from "@/components/academic-planner/academicPlannerView";
import { getActorFromSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";

export const metadata: Metadata = { title: "Student academic roadmap & GPA lab" };

export default async function StaffAcademicPlannerPage({ params }: { params: Promise<{ studentId: string }> }) {
  const { studentId } = await params;
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const actor = token ? await getActorFromSessionToken(token) : null;
  const base = actor?.role === "coordinator" ? "/coordinator/students" : "/advisor/students";
  return <AcademicPlannerView studentId={studentId} staffView backHref={`${base}/${encodeURIComponent(studentId)}`} />;
}

