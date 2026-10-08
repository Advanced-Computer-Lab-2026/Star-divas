import type { CourseType, Faculty, Major, TermSeason } from "@/constants";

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
  offeringSeasons: TermSeason[];
  prerequisites: string[];
}

export interface CourseCatalogueItem
  extends Omit<CourseCatalogueInput, "creditHours"> {
  id: string;
  totalHours: number;
  creditHours: number | null;
}
