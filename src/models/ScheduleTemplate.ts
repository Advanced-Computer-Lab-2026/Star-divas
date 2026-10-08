/**
 * File overview: Defines the documented schedule_templates collection used for
 * standard schedule template management (Req 28-30) and student schedule preview (Req 34).
 */
import mongoose, { Schema, type Document, type Model } from "mongoose";
import {
  FACULTIES,
  FORMAT_PATTERNS,
  MAJORS,
  SLOT_TYPES,
  TERM_SEASONS,
  TIMETABLE_DAYS,
} from "@/constants";
import type { IScheduleSlot, IScheduleTemplate } from "@/types/scheduleTemplate.types";

export interface IScheduleTemplateDocument extends Omit<IScheduleTemplate, "_id">, Document {}

const ScheduleSlotSchema = new Schema<IScheduleSlot>(
  {
    courseCode: {
      type: String,
      required: [true, "Course code is required"],
      trim: true,
    },
    slotId: {
      type: String,
      required: [true, "slotId is required"],
      trim: true,
    },
    type: {
      type: String,
      enum: {
        values: SLOT_TYPES,
        message: "Invalid slot type: {VALUE}",
      },
      required: [true, "Slot type is required"],
    },
    day: {
      type: String,
      enum: {
        values: TIMETABLE_DAYS,
        message: "Invalid timetable day: {VALUE}",
      },
      required: [true, "Timetable day is required"],
    },
    startTime: {
      type: String,
      required: [true, "Start time is required"],
      match: [/^([01]\d|2[0-3]):[0-5]\d$/, "Start time must be in 24h format HH:mm"],
    },
    endTime: {
      type: String,
      required: [true, "End time is required"],
      match: [/^([01]\d|2[0-3]):[0-5]\d$/, "End time must be in 24h format HH:mm"],
    },
    room: {
      type: String,
      required: [true, "Room is required"],
      trim: true,
    },
  },
  { _id: false }
);

const ScheduleTemplateSchema = new Schema<IScheduleTemplateDocument>(
  {
    academicYear: {
      type: String,
      required: [true, "Academic year is required"],
      match: [FORMAT_PATTERNS.ACADEMIC_YEAR, "Academic year must be in format YYYY/YYYY"],
    },
    term: {
      type: Schema.Types.ObjectId,
      ref: "terms",
      required: [true, "Term reference is required"],
    },
    season: {
      type: String,
      enum: {
        values: TERM_SEASONS,
        message: "Invalid term season: {VALUE}",
      },
      required: [true, "Term season is required"],
    },
    faculty: {
      type: String,
      enum: {
        values: FACULTIES,
        message: "Invalid faculty: {VALUE}",
      },
      default: "MET",
      required: [true, "Faculty is required"],
    },
    major: {
      type: String,
      enum: {
        values: MAJORS,
        message: "Invalid major: {VALUE}",
      },
      required: [true, "Major is required"],
    },
    semester: {
      type: Number,
      required: [true, "Semester is required"],
      min: [1, "Semester must be between 1 and 10"],
      max: [10, "Semester must be between 1 and 10"],
    },
    studyGroup: {
      type: Number,
      required: [true, "Study group is required"],
      min: [1, "Study group must be at least 1"],
    },
    isPublished: {
      type: Boolean,
      default: false,
      required: true,
    },
    slots: {
      type: [ScheduleSlotSchema],
      default: [],
    },
  },
  {
    timestamps: true,
    collection: "schedule_templates",
  }
);

// Compound unique index ensuring only one template exists per study group per term
ScheduleTemplateSchema.index(
  { term: 1, major: 1, semester: 1, studyGroup: 1 },
  { unique: true }
);

// Supporting index for queries by academicYear and season
ScheduleTemplateSchema.index({
  academicYear: 1,
  season: 1,
  major: 1,
  semester: 1,
  studyGroup: 1,
});

// Index for published template lookup (Req 34)
ScheduleTemplateSchema.index({ term: 1, isPublished: 1 });

export type ScheduleTemplateDocument = IScheduleTemplateDocument;

export const ScheduleTemplate: Model<IScheduleTemplateDocument> =
  (mongoose.models.schedule_templates as Model<IScheduleTemplateDocument> | undefined) ??
  mongoose.model<IScheduleTemplateDocument>(
    "schedule_templates",
    ScheduleTemplateSchema,
    "schedule_templates"
  );

export default ScheduleTemplate;
