/**
 * File overview: Composes the schedule header, weekly timetable, registered
 * courses, and interactive assigned-slot details for requirements 31–33.
 */
"use client";

import { useState } from "react";
import type { WeeklySchedule as WeeklyScheduleData } from "@/types/schedule.types";
import { SLOT_TYPES } from "@/constants";
import ScheduleHeader from "./scheduleHeader";
import RegisteredCoursesCard from "./registeredCoursesCard";
import CourseSlotDetails from "./courseSlotDetails";
import WeeklySchedule from "./weeklySchedule";

const legendStyles = { lecture: "bg-signature-peach", tutorial: "bg-signature-yellow", lab: "bg-signature-mint" };

export default function StudentScheduleView({ schedule }: { schedule: WeeklyScheduleData }) {
  const [selectedCourseCode, setSelectedCourseCode] = useState<string | null>(null);
  const selectedCourse = schedule.registeredCourses?.find(
    (course) => course.courseCode === selectedCourseCode,
  );

  return (
    <div className="space-y-lg">
      <ScheduleHeader schedule={schedule} />
      <ul aria-label="Meeting types" className="flex flex-wrap gap-md">
        {SLOT_TYPES.map((type) => (
          <li key={type} className="flex items-center gap-xs text-sm capitalize text-body">
            <span aria-hidden="true" className={`h-3 w-3 rounded-xs ${legendStyles[type]}`} />{type}
          </li>
        ))}
      </ul>
      <WeeklySchedule slots={schedule.slots} />
      {!schedule.isStaffView && schedule.registeredCourses && schedule.totalRegisteredCreditHours !== undefined ? (
        <div className="grid items-start gap-lg lg:grid-cols-5">
          <div
            className={
              schedule.registeredCourses.length > 0
                ? "min-w-0 lg:col-span-2"
                : "min-w-0 lg:col-span-5"
            }
          >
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
    </div>
  );
}
