export const ATTENDANCE_OPTIONS = {
  regularly: "Regularly",
  occasionally: "Occasionally",
  rarely: "Rarely",
  never: "Never",
} as const;

export const TEACHING_TAGS = [
  "Worked examples", "Explains beyond the slides", "Follows the slides",
  "Theory-heavy", "Fast-paced", "Interactive",
] as const;

export const ASSESSMENT_TAGS = [
  "Direct recall", "Applied problems", "Time pressure", "Past papers helped",
  "Practice problems helped", "Lecture examples helped",
] as const;

export const REPORT_REASONS = [
  "Personal attack", "Identifying details", "Copied assessment questions", "Off-topic or spam", "Other",
] as const;

export type Attendance = keyof typeof ATTENDANCE_OPTIONS;
export type ReportReason = (typeof REPORT_REASONS)[number];
export type ReviewStatus = "published" | "hidden" | "deleted";

export interface ReviewContent {
  attendance: Attendance;
  lectureScore: number | null;
  teachingTags: (typeof TEACHING_TAGS)[number][];
  assessmentTags: (typeof ASSESSMENT_TAGS)[number][];
  comment: string;
}

export interface ProfessorCourse {
  id: string;
  code: string;
  title: string;
}

export interface ReviewSummary {
  reviewCount: number;
  scoreCount: number;
  average: number | null;
}

export interface ProfessorEntry extends ReviewSummary {
  id: string;
  name: string;
  courses: ProfessorCourse[];
}

export interface ReviewTerm {
  id: string;
  label: string;
}

export interface PublishedReview extends ReviewContent {
  id: string;
  course: ProfessorCourse;
  term: ReviewTerm;
  mine: boolean;
}

export interface ReviewOption {
  professorId: string;
  professorName: string;
  course: ProfessorCourse;
  term: ReviewTerm;
  opensOn: string | null;
  isOpen: boolean;
}

export interface OwnReview extends PublishedReview {
  professorId: string;
  professorName: string;
  status: Exclude<ReviewStatus, "deleted">;
}

export interface ReviewPage {
  professor: ProfessorEntry;
  course: ProfessorCourse | null;
  summary: ReviewSummary;
  terms: ReviewTerm[];
  reviews: PublishedReview[];
  pageCount: number;
}

export interface ReviewWorkspace {
  options: ReviewOption[];
  reviews: OwnReview[];
}

export interface ModerationItem {
  review: Omit<PublishedReview, "mine">;
  professorName: string;
  status: Exclude<ReviewStatus, "deleted">;
  reason: string;
  reports: { id: string; reason: ReportReason }[];
}
