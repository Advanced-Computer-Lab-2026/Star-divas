import type { Major } from "@/constants";

export const SIMULATOR_GRADES = [
  "A+", "A", "A-", "B+", "B", "B-", "C+", "C", "C-", "D+", "D", "F", "FA",
] as const;

export type SimulatorGrade = (typeof SIMULATOR_GRADES)[number];
export type RoadmapCourseStatus = "completed" | "current" | "eligible" | "blocked" | "failedMandatory";

export interface RoadmapNode {
  code: string;
  title: string;
  creditHours: number | null;
  semester: number;
  status: RoadmapCourseStatus;
  grade: string | null;
  prerequisites: string[];
  unlocks: string[];
}

export interface RoadmapEdge { from: string; to: string }

export interface GpaBasisCourse {
  code: string;
  creditHours: number;
  points: number;
}

export interface SimulatorCourse {
  code: string;
  title: string;
  creditHours: number;
}

export interface GpaProjection {
  projectedGpa: number;
  projectedStanding: "goodStanding" | "probation";
  nextTermAllowance: number;
  standardNextTermAllowance: number;
  countedHours: number;
}

export interface SavedGpaScenario extends GpaProjection {
  id: string;
  studentId: string;
  createdByUserId: string;
  createdByName: string;
  name: string;
  hypotheticalGrades: Array<{ courseCode: string; grade: SimulatorGrade }>;
  createdAt: string;
  updatedAt: string;
  canDelete: boolean;
}

export interface AcademicRoadmapResponse {
  student: {
    studentId: string;
    fullName: string;
    major: Major;
    currentSemester: number;
    recordedGpa: number;
  };
  nodes: RoadmapNode[];
  edges: RoadmapEdge[];
  simulator: {
    basisCourses: GpaBasisCourse[];
    currentCourses: SimulatorCourse[];
    nextSemester: number;
    baselineGpa: number;
    baselineHours: number;
  };
}

