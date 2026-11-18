import type { TermSeason } from "@/constants";

export interface AdvisingScheduleBuilderCourse {
  code: string;
  title: string;
  creditHours: number;
}

export interface AdvisingScheduleBuilderExtraCourse extends AdvisingScheduleBuilderCourse {
  isRepeat: boolean;
}

export interface AdvisingScheduleBuilderSnapshot {
  student: {
    studentId: string;
    fullName: string;
    major: string;
    currentSemester: number;
    academicStanding: string | null;
  };
  term: {
    id: string;
    academicYear: string;
    season: TermSeason;
    advisingDeadline: string;
  };
  schedule: {
    id: string;
    status: string;
    version: number;
    selectedCourses: string[];
    selectedCourseDetails: AdvisingScheduleBuilderCourse[];
    assignedSlots: Array<{
      courseCode: string;
      slotId: string;
    }>;
  } | null;
  eligibleCourses: AdvisingScheduleBuilderCourse[];
  extraHoursCourses: AdvisingScheduleBuilderExtraCourse[];
  mandatoryCourseCodes: string[];
  hours: {
    selected: number;
    allowed: number;
    extra: number;
    remaining: number;
    probation: boolean;
    graduatingWithinOneYear: boolean;
    maximumTotal: number;
  };
}

export interface AdvisingScheduleBuilderInput {
  studentId: string;
  termId: string;
}
