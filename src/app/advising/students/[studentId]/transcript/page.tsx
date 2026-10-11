import type { Metadata } from "next";
import { cookies } from "next/headers";
import { getActorFromSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";
import TranscriptView from "@/components/academic-history/transcriptView";

export const metadata: Metadata = {
  title: "Student Transcript",
};

export default async function AdvisingStudentTranscriptPage({
  params,
}: {
  params: Promise<{ studentId: string }>;
}) {
  const { studentId } = await params;
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const actor = token ? await getActorFromSessionToken(token) : null;
  const base = actor?.role === "coordinator" ? "/coordinator/students" : "/advisor/students";
  return <TranscriptView studentId={studentId} staffView backHref={`${base}/${encodeURIComponent(studentId)}`} />;
}
