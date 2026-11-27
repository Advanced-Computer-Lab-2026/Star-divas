import type { Metadata } from "next";
import { cookies } from "next/headers";
import AdvisingStudentsOnly from "@/components/academic-history/advisingStudentsOnly";
import TranscriptView from "@/components/academic-history/transcriptView";
import SignInRequired from "@/components/shared/signInRequired";
import {
  getActorFromSessionToken,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";

export const metadata: Metadata = {
  title: "Transcript",
};

export default async function StudentTranscriptPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const actor = token ? await getActorFromSessionToken(token) : null;

  if (
    (actor?.role === "advisingStudent" || actor?.role === "normalStudent") &&
    actor.studentId
  ) {
    return <TranscriptView studentId={actor.studentId} />;
  }

  if (actor) {
    return (
      <AdvisingStudentsOnly
        title="Transcript"
        message="The transcript is available to students."
        showScheduleLink={false}
      />
    );
  }

  return (
    <SignInRequired
      kicker="My academics"
      title="Transcript"
      message="Sign in with a student account to view your transcript."
    />
  );
}
