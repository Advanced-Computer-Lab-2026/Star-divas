/**
 * File overview: Composes requirements 31 through 34: the weekly timetable,
 * registered courses, selectable slot details, and destination group previews.
 */
"use client";

import { useState, type ReactNode } from "react";
import { SLOT_TYPES } from "@/constants";
import SlotTypeBadge from "@/components/shared/slotTypeBadge";
import type { WeeklySchedule as WeeklyScheduleData } from "@/types/schedule.types";
import CourseSlotDetails from "./courseSlotDetails";
import EligibleSwapGroupsCard from "./eligibleSwapGroupsCard";
import RegisteredCoursesCard from "./registeredCoursesCard";
import ScheduleHeader from "./scheduleHeader";
import WeeklySchedule from "./weeklySchedule";
import ScheduleSwapsPanel from "./scheduleSwapsPanel";
import SlotChangeRequestForm from "./slotChangeRequestForm";
import SectionHeading from "@/components/shared/sectionHeading";

interface StudentScheduleViewProps {
  schedule: WeeklyScheduleData;
  title?: string;
  headerAction?: ReactNode;
  backHref?: string;
}

export default function StudentScheduleView({ schedule, title, headerAction, backHref }: StudentScheduleViewProps) {
  const [selectedCourseCode, setSelectedCourseCode] = useState<string | null>(
    schedule.registeredCourses?.[0]?.courseCode ?? null,
  );
  const selectedCourse = schedule.registeredCourses?.find(
    (course) => course.courseCode === selectedCourseCode,
  ) ?? schedule.registeredCourses?.[0];

  return (
    <div className="space-y-section">
      <ScheduleHeader schedule={schedule} title={title} action={headerAction} backHref={backHref} />
      {schedule.isStaffView ? (
        <WeeklySchedule
          slots={schedule.slots}
          title="Weekly timetable"
          actions={(
            <ul aria-label="Meeting types" className="flex flex-wrap gap-2">
              {SLOT_TYPES.map((type) => (
                <li key={type}><SlotTypeBadge type={type} /></li>
              ))}
            </ul>
          )}
        />
      ) : (
        <WeeklySchedule
          slots={schedule.slots}
          lectureReviewTermId={schedule.term.id}
          title={null}
        />
      )}
      {!schedule.isStaffView && schedule.registeredCourses && schedule.totalRegisteredCreditHours !== undefined ? (
        <section aria-labelledby="course-workspace-title" className="space-y-4">
          <SectionHeading
            id="course-workspace-title"
            title="Courses and assigned meetings"
            description="Choose a course to see exactly when and where each lecture, tutorial, and lab meets."
          />
          <div className="grid items-start gap-6 lg:grid-cols-5">
            <div className={schedule.registeredCourses.length > 0 ? "min-w-0 lg:col-span-2" : "min-w-0 lg:col-span-5"}>
              <RegisteredCoursesCard
                courses={schedule.registeredCourses}
                totalCreditHours={schedule.totalRegisteredCreditHours}
                selectedCourseCode={selectedCourse?.courseCode ?? null}
                onSelectCourse={setSelectedCourseCode}
              />
            </div>
            {schedule.registeredCourses.length > 0 ? (
              <div className="min-w-0 lg:col-span-3">
                <CourseSlotDetails course={selectedCourse} />
              </div>
            ) : null}
          </div>
        </section>
      ) : null}
      {!schedule.isStaffView && schedule.student.role === "normalStudent" && schedule.eligibleSwapGroups ? (
        <section aria-labelledby="schedule-changes-title" className="space-y-8 rounded-md border border-hairline bg-surface-soft p-4 md:p-6">
          <SectionHeading
            id="schedule-changes-title"
            title="Change your schedule"
            description="Compare compatible groups first, then request or complete a whole-schedule swap."
          />
          <EligibleSwapGroupsCard groups={schedule.eligibleSwapGroups} />
          <ScheduleSwapsPanel key={schedule.term.id} schedule={schedule} />
        </section>
      ) : null}
      {!schedule.isStaffView && schedule.student.role === "advisingStudent" ? (
        <section aria-labelledby="schedule-changes-title" className="space-y-6 rounded-md border border-hairline bg-surface-soft p-4 md:p-6">
          <SectionHeading
            id="schedule-changes-title"
            title="Change your schedule"
            description="Ask staff to review one assigned meeting, then track the response."
          />
          <SlotChangeRequestForm key={schedule.term.id} schedule={schedule} />
        </section>
      ) : null}
    </div>
  );
}
