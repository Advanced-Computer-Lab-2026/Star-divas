import type { Metadata } from "next";
import { cookies } from "next/headers";
import AcademicPlannerView from "@/components/academic-planner/academicPlannerView";
import SignInRequired from "@/components/shared/signInRequired";
import { getActorFromSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";

export const metadata: Metadata = { title: "Academic roadmap & GPA lab" };

export default async function StudentAcademicPlannerPage() {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const actor = token ? await getActorFromSessionToken(token) : null;
  if ((actor?.role === "normalStudent" || actor?.role === "advisingStudent") && actor.studentId) {
    return <AcademicPlannerView studentId={actor.studentId} />;
  }
  return <SignInRequired title="Academic roadmap & GPA lab" message="Sign in with a student account to explore course paths and GPA scenarios." />;
}

