import type { Metadata } from "next";
import StudentScheduleScreen from "@/components/student-schedule/studentScheduleScreen";
import StaffCourseSlotsPanel from "@/components/course-offerings/staffCourseSlotsPanel";
import SectionHeading from "@/components/shared/sectionHeading";

export const metadata: Metadata = { title: "Student schedule | GUC Advising" };

export default async function AdminStudentSchedulePage({
  params,
  searchParams,
}: PageProps<"/admin/students/[studentId]/schedule">) {
  const [{ studentId }, query] = await Promise.all([params, searchParams]);
  const termId = typeof query.term === "string" ? query.term : undefined;

  return (
    <StudentScheduleScreen
      studentId={studentId}
      term={termId}
      backHref={`/admin/students/${encodeURIComponent(studentId)}${termId ? `?term=${encodeURIComponent(termId)}` : ""}`}
    >
      <section aria-labelledby="course-slots-heading" className="space-y-4">
        <SectionHeading
          id="course-slots-heading"
          title="Course slots & remaining capacities"
          description="Select a chosen course to inspect its available lecture, tutorial, and lab slots with real-time seat capacities."
        />
        <StaffCourseSlotsPanel termId={termId} />
      </section>
    </StudentScheduleScreen>
  );
}
