import type {
  AcademicHistoryResponse,
  PreferencesResponse,
  TranscriptResponse,
} from "@/types/academicHistory.types";

export const DEMO_STUDENT_ID = "64-12345";
export const DEMO_TERM_ID = "6701a2b3c4d5e6f7a8b9c0d1";
export const DEMO_STUDENT_EMAIL = "mariam.hassan@student.guc.edu.eg";
export const DEMO_ADVISOR_EMAIL = "salma.elsherif@guc.edu.eg";

export const MOCK_ACADEMIC_HISTORY: AcademicHistoryResponse = {
  student: {
    studentId: DEMO_STUDENT_ID,
    fullName: "Mariam Hassan",
    major: "CS",
    gpa: 2.74,
    completedHours: 112,
    currentSemester: 7,
    advisor: {
      fullName: "Dr. Salma El Sherif",
      email: "salma.elsherif@guc.edu.eg",
    },
  },
  completed: [
    { code: "CSEN 603", title: "Software Engineering", creditHours: 4, grade: "B+", academicYear: "2025/2026", season: "Spring" },
    { code: "CSEN 602", title: "Operating Systems", creditHours: 4, grade: "A-", academicYear: "2025/2026", season: "Spring" },
    { code: "CSEN 701", title: "Embedded System Architecture", creditHours: 4, grade: "B", academicYear: "2025/2026", season: "Winter" },
    { code: "CSEN 601", title: "Computer System Architecture", creditHours: 4, grade: "F", academicYear: "2025/2026", season: "firstMakeup" },
    { code: "CSEN 501", title: "Data Base I", creditHours: 4, grade: "C+", academicYear: "2024/2025", season: "Summer" },
    { code: "MATH 501", title: "Mathematics V (Discrete Math)", creditHours: 4, grade: "F", academicYear: "2024/2025", season: "secondMakeup" },
  ],
  current: [
    { code: "CSEN 704", title: "Advanced Computer Lab", creditHours: 4 },
    { code: "CSEN 703", title: "Analysis and Design of Algorithms", creditHours: 4 },
  ],
  remaining: [
    { code: "CSEN 702", title: "Microprocessors", creditHours: 4, prerequisites: ["CSEN 601"], offeringSeasons: ["Spring"] },
    { code: "CSEN 901", title: "Artificial Intelligence", creditHours: 4, prerequisites: ["CSEN 301"], offeringSeasons: ["Winter", "Spring"] },
    { code: "HUMA 1001", title: "Project Management", creditHours: 2, prerequisites: [], offeringSeasons: ["Winter", "Spring"] },
  ],
  mandatoryCandidates: [
    { code: "CSEN 601", title: "Computer System Architecture", creditHours: 4, prerequisites: ["CSIS 402"], offeringSeasons: ["Winter", "Spring"], reasons: ["failed"] },
    { code: "MATH 501", title: "Mathematics V (Discrete Math)", creditHours: 4, prerequisites: [], offeringSeasons: ["Spring"], reasons: ["unattended"] },
  ],
};

const emptySeasons = () => ({
  Winter: [],
  Spring: [],
  Summer: [],
  firstMakeup: [],
  secondMakeup: [],
});

export const MOCK_TRANSCRIPTS: Record<string, TranscriptResponse> = {
  "2025/2026": {
    student: { studentId: DEMO_STUDENT_ID, fullName: "Mariam Hassan", major: "CS" },
    academicYear: "2025/2026",
    attendedYears: ["2025/2026", "2024/2025"],
    seasons: {
      ...emptySeasons(),
      Winter: [{ code: "CSEN 701", title: "Embedded System Architecture", creditHours: 4, grade: "B", academicYear: "2025/2026", season: "Winter" }],
      Spring: [
        { code: "CSEN 603", title: "Software Engineering", creditHours: 4, grade: "B+", academicYear: "2025/2026", season: "Spring" },
        { code: "CSEN 602", title: "Operating Systems", creditHours: 4, grade: "A-", academicYear: "2025/2026", season: "Spring" },
      ],
      firstMakeup: [{ code: "CSEN 601", title: "Computer System Architecture", creditHours: 4, grade: "F", academicYear: "2025/2026", season: "firstMakeup" }],
    },
  },
  "2024/2025": {
    student: { studentId: DEMO_STUDENT_ID, fullName: "Mariam Hassan", major: "CS" },
    academicYear: "2024/2025",
    attendedYears: ["2025/2026", "2024/2025"],
    seasons: {
      ...emptySeasons(),
      Summer: [{ code: "CSEN 501", title: "Data Base I", creditHours: 4, grade: "C+", academicYear: "2024/2025", season: "Summer" }],
      secondMakeup: [{ code: "MATH 501", title: "Mathematics V (Discrete Math)", creditHours: 4, grade: "F", academicYear: "2024/2025", season: "secondMakeup" }],
    },
  },
};

export const MOCK_PREFERENCES: PreferencesResponse = {
  studentId: DEMO_STUDENT_ID,
  term: DEMO_TERM_ID,
  ranked: [
    { kind: "dayOff", value: "Thursday", priority: 1 },
    { kind: "preferTimeRange", value: { startTime: "08:15", endTime: "13:30" }, priority: 2 },
    { kind: "avoidDay", value: "Saturday", priority: 3 },
    { kind: "preferGroup", value: { courseCode: "CSEN 704", groupNumber: 2 }, priority: 4 },
  ],
  note: "Please keep one afternoon free for my part-time internship.",
  updatedAt: "2026-10-05T13:40:00.000Z",
  advisingDeadline: "2026-10-15T21:59:00.000Z",
  deadlinePassed: false,
};
