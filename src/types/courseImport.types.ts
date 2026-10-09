import type { CourseCatalogueInput, CourseCatalogueItem } from "@/types/course.types";

export interface CourseCsvImportValidation {
  rows: CourseCatalogueInput[];
  rowNumbers: number[];
  errors: string[];
}
export interface CourseImportResult {
  importedCount: number;
  courses: CourseCatalogueItem[];
}
