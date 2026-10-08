/**
 * File overview: Provides a development-only route that exercises the protected
 * weekly schedule API with the stable preview student and term identifiers.
 */
import { notFound } from "next/navigation";
import StudentScheduleScreen from "@/components/student-schedule/studentScheduleScreen";

export const dynamic = "force-dynamic";

const PREVIEW_STUDENT_ID = "00-00001";
const PREVIEW_TERM_ID = "68df00000000000000000002";

export default function SchedulePreviewPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <StudentScheduleScreen studentId={PREVIEW_STUDENT_ID} term={PREVIEW_TERM_ID} />;
}
