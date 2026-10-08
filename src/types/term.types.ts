import type { TermSeason } from "@/constants";

export interface AcademicTermInput {
  academicYear: string;
  season: TermSeason;
  termStart: string;
  termEnd: string;
  teachingStart: string;
  teachingEnd: string;
  advisingDeadline: string;
  swapDeadline: string;
}

export interface AcademicTerm extends AcademicTermInput {
  id: string;
}
