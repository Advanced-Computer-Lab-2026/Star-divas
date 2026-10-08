/**
 * File overview: Defines the documented schedule_templates collection used to
 * preview published standard-group schedules for Requirement 34.
 */
import "server-only";
import mongoose, { Schema } from "mongoose";
import {
  FACULTIES,
  FORMAT_PATTERNS,
  MAJORS,
  SLOT_TYPES,
  TERM_SEASONS,
  TIMETABLE_DAYS,
} from "@/constants";

const templateSlotSchema = new Schema({
  courseCode: { type: String, required: true, trim: true },
  slotId: { type: String, required: true, trim: true },
  type: { type: String, enum: SLOT_TYPES, required: true },
  day: { type: String, enum: TIMETABLE_DAYS, required: true },
  startTime: { type: String, required: true, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
  endTime: { type: String, required: true, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
  room: { type: String, required: true, trim: true },
}, { _id: false });

const scheduleTemplateSchema = new Schema({
  academicYear: { type: String, required: true, match: FORMAT_PATTERNS.ACADEMIC_YEAR },
  term: { type: Schema.Types.ObjectId, ref: "terms", required: true },
  season: { type: String, enum: TERM_SEASONS },
  faculty: { type: String, enum: FACULTIES, required: true },
  major: { type: String, enum: MAJORS, required: true },
  semester: { type: Number, min: 1, max: 10, required: true },
  studyGroup: { type: Number, min: 1, required: true },
  isPublished: { type: Boolean, default: false, required: true },
  slots: { type: [templateSlotSchema], default: [] },
}, { timestamps: true, collection: "schedule_templates" });

scheduleTemplateSchema.index(
  { term: 1, major: 1, semester: 1, studyGroup: 1 },
  { unique: true },
);
scheduleTemplateSchema.index(
  { academicYear: 1, season: 1, major: 1, semester: 1, studyGroup: 1 },
);
scheduleTemplateSchema.index({ term: 1, isPublished: 1 });

export type ScheduleTemplateDocument = mongoose.InferSchemaType<typeof scheduleTemplateSchema>;
export const ScheduleTemplate: mongoose.Model<ScheduleTemplateDocument> =
  (mongoose.models.schedule_templates as mongoose.Model<ScheduleTemplateDocument> | undefined)
  ?? mongoose.model<ScheduleTemplateDocument>(
    "schedule_templates",
    scheduleTemplateSchema,
    "schedule_templates",
  );
