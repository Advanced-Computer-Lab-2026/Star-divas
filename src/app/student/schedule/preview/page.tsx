/**
 * File overview: Supplies a development-only visual preview with fictional data
 * so the Student Schedule UI can be reviewed without authentication or MongoDB.
 */
import Link from "next/link";
import { notFound } from "next/navigation";
import { SPACING } from "@/constants";
import StudentScheduleView from "@/components/student-schedule/studentScheduleView";
import type { WeeklySchedule } from "@/types/schedule.types";
import { getDaysOff } from "@/utils/schedule.utils";

export default function SchedulePreviewPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  const schedule: WeeklySchedule = {
    id: "sample-only", student: { studentId: "00-00000", fullName: "Sample student", role: "normalStudent" },
    term: { id: "sample-term", season: "Winter", academicYear: "2026/2027" },
    studyGroup: 1, status: "processed", version: 1, isStaffView: false, daysOff: [],
    registeredCourses: [
      { courseCode: "CSEN 701", courseName: "Embedded System Architecture", creditHours: 4 },
      { courseCode: "CSEN 703", courseName: "Analysis and Design of Algorithms", creditHours: 4 },
      { courseCode: "CSEN 704", courseName: "Advanced Computer Lab", creditHours: 4 },
    ],
    totalRegisteredCreditHours: 12,
    slots: [
      { courseCode: "CSEN 701", courseName: "Embedded System Architecture", slotId: "sample-1", type: "lecture", day: "Saturday", startTime: "08:15", endTime: "09:45", room: "H12" },
      { courseCode: "CSEN 704", courseName: "Advanced Computer Lab", slotId: "sample-2", type: "lab", day: "Sunday", startTime: "10:00", endTime: "11:30", room: "C3.201" },
      { courseCode: "CSEN 703", courseName: "Analysis and Design of Algorithms", slotId: "sample-3", type: "lecture", day: "Monday", startTime: "08:15", endTime: "09:45", room: "H10" },
      { courseCode: "CSEN 701", courseName: "Embedded System Architecture", slotId: "sample-4", type: "tutorial", day: "Monday", startTime: "11:45", endTime: "13:15", room: "D4.102" },
      { courseCode: "CSEN 704", courseName: "Advanced Computer Lab", slotId: "sample-5", type: "lab", day: "Wednesday", startTime: "10:00", endTime: "11:30", room: "C3.201" },
      { courseCode: "CSEN 703", courseName: "Analysis and Design of Algorithms", slotId: "sample-6", type: "tutorial", day: "Wednesday", startTime: "13:45", endTime: "15:15", room: "D4.102" },
    ],
  };
  schedule.daysOff = getDaysOff(schedule.slots);
  return (
    <main className="min-h-screen w-full min-w-0 bg-canvas px-md py-lg font-sans text-body md:px-lg">
      <div className="mx-auto w-full min-w-0 space-y-lg" style={{ maxWidth: `calc(${SPACING.xl} * 40)` }}>
        <aside className="rounded-md bg-signature-cream p-md text-sm text-ink">
          Development preview · Fictional sample data.
          <Link href="/student/schedule" className="ml-sm text-link underline">Open my schedule</Link>
        </aside>
        <StudentScheduleView schedule={schedule} />
      </div>
    </main>
  );
}
