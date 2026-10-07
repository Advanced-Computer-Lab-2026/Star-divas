import type { Metadata } from "next";
import { cookies } from "next/headers";
import AcademicHistoryView from "@/components/academic-history/academicHistoryView";
import SignInRequired from "@/components/shared/signInRequired";
import { DEMO_STUDENT_ID } from "@/data/mockAcademicHistory";
import {
  getActorFromSessionToken,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";

export const metadata: Metadata = {
  title: "Academic History",
};

export default async function StudentAcademicHistoryPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const actor = token ? await getActorFromSessionToken(token) : null;
  const studentId =
    actor?.role === "advisingStudent" && actor.studentId
      ? actor.studentId
      : process.env.NODE_ENV === "development"
        ? DEMO_STUDENT_ID
        : null;

  if (!studentId) {
    return (
      <SignInRequired
        kicker="My academics"
        title="Academic history"
        message="Sign in with an advising-student account to view academic history."
      />
    );
  }

  return <AcademicHistoryView studentId={studentId} />;
}
