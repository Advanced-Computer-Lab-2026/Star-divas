/**
 * File overview: Composes requirements 31 through 34: the weekly timetable,
 * registered courses, selectable slot details, and destination group previews.
 */
"use client";

import { useState, type ReactNode } from "react";
import { SLOT_TYPES } from "@/constants";
import SlotTypeBadge from "@/components/shared/slotTypeBadge";
import type { WeeklySchedule as WeeklyScheduleData } from "@/types/schedule.types";
import CalendarSyncCard from "./calendarSyncCard";
import CourseSlotDetails from "./courseSlotDetails";
import EligibleSwapGroupsCard from "./eligibleSwapGroupsCard";
import RegisteredCoursesCard from "./registeredCoursesCard";
import ScheduleHeader from "./scheduleHeader";
import WeeklySchedule from "./weeklySchedule";
import ScheduleSwapsPanel from "./scheduleSwapsPanel";
import SlotChangeRequestForm from "./slotChangeRequestForm";

interface StudentScheduleViewProps {
  schedule: WeeklyScheduleData;
  title?: string;
  headerAction?: ReactNode;
}

export default function StudentScheduleView({ schedule, title, headerAction }: StudentScheduleViewProps) {
  const [selectedCourseCode, setSelectedCourseCode] = useState<string | null>(null);
  const selectedCourse = schedule.registeredCourses?.find(
    (course) => course.courseCode === selectedCourseCode,
  );

  return (
    <div className="space-y-section">
      <ScheduleHeader schedule={schedule} title={title} action={headerAction} />
      <div className="space-y-4">
        <ul aria-label="Meeting types" className="flex flex-wrap gap-2">
          {SLOT_TYPES.map((type) => (
            <li key={type}><SlotTypeBadge type={type} /></li>
          ))}
        </ul>
        <WeeklySchedule
          slots={schedule.slots}
          title={schedule.isStaffView ? "Weekly timetable" : undefined}
        />
      </div>
      {!schedule.isStaffView && schedule.registeredCourses && schedule.totalRegisteredCreditHours !== undefined ? (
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
      ) : null}
      {!schedule.isStaffView && schedule.student.role === "normalStudent" && schedule.eligibleSwapGroups ? (
        <>
          <EligibleSwapGroupsCard groups={schedule.eligibleSwapGroups} />
          <ScheduleSwapsPanel key={schedule.term.id} schedule={schedule} />
        </>
      ) : null}
      {!schedule.isStaffView && schedule.student.role === "advisingStudent" ? <SlotChangeRequestForm key={schedule.term.id} schedule={schedule} /> : null}
      {!schedule.isStaffView ? (
        <CalendarSyncCard termId={schedule.term.id} scheduleStatus={schedule.status} scheduleVersion={schedule.version} />
      ) : null}
    </div>
  );
}
