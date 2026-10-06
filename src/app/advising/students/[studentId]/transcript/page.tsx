import type { Metadata } from "next";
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
  return <TranscriptView studentId={studentId} staffView />;
}
