import type {
  CourseOfferingSeason,
  CourseType,
  Faculty,
  Major,
  StoredCourseOfferingSeason,
} from "@/constants";

export interface CoursePlacement {
  major: Major;
  semester: number;
  semesterEnd?: number;
}

export interface CourseCatalogueInput {
  code: string;
  title: string;
  lectureHours: number;
  tutorialHours: number;
  labHours: number;
  creditHours: number;
  courseType: CourseType;
  faculty: Faculty;
  placements: CoursePlacement[];
  offeringSeasons: CourseOfferingSeason[];
  prerequisites: string[];
}

export interface CourseCatalogueItem
  extends Omit<CourseCatalogueInput, "creditHours" | "offeringSeasons"> {
  id: string;
  totalHours: number;
  creditHours: number | null;
  /** May contain the legacy `Summer` value for records saved before the summer rounds split. */
  offeringSeasons: StoredCourseOfferingSeason[];
}
