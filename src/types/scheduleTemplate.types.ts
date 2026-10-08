// src/types/scheduleTemplate.types.ts
import type { Types } from "mongoose";
import type { Faculty, Major, TermSeason } from "@/constants";
import type { IScheduleSlot } from "./slot.types";

export type { IScheduleSlot };

/**
 * Schedule template document structure matching docs/DATABASE.md.
 */
export interface IScheduleTemplate {
  _id?: string | Types.ObjectId;
  academicYear: string;
  term: Types.ObjectId | string;
  season: TermSeason;
  faculty: Faculty;
  major: Major;
  semester: number;
  studyGroup: number;
  isPublished: boolean;
  slots: IScheduleSlot[];
  createdAt?: Date;
  updatedAt?: Date;
}

/**
 * Input DTO for creating a standard schedule template (Requirement 28).
 */
export interface CreateScheduleTemplateInput {
  term: string;
  academicYear?: string;
  season?: TermSeason;
  faculty?: Faculty;
  major: Major;
  semester: number;
  studyGroup: number;
  isPublished?: boolean;
  slots: IScheduleSlot[];
}

/**
 * Input DTO for updating a standard schedule template (Requirement 29).
 */
export interface UpdateScheduleTemplateInput {
  major?: Major;
  semester?: number;
  studyGroup?: number;
  isPublished?: boolean;
  slots?: IScheduleSlot[];
}

/**
 * Clean plain response DTO for a schedule template.
 */
export interface ScheduleTemplateDetail extends Omit<IScheduleTemplate, "_id" | "term"> {
  id: string;
  term: string;
  _id?: string;
}

/**
 * Summary view when listing schedule templates.
 */
export interface ScheduleTemplateSummary {
  id: string;
  _id?: string;
  academicYear: string;
  term: string;
  season: TermSeason;
  faculty: Faculty;
  major: Major;
  semester: number;
  studyGroup: number;
  isPublished: boolean;
  totalSlots: number;
  slots: IScheduleSlot[];
  createdAt?: string;
}
