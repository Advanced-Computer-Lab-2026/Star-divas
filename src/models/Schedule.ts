/**
 * File overview: Defines the Mongoose schema for persisted student schedules
 * and their assigned meeting slots.
 */
import mongoose, { Schema } from "mongoose";
import { FORMAT_PATTERNS, SCHEDULE_STATUSES, SLOT_TYPES, TERM_SEASONS, TIMETABLE_DAYS } from "@/constants";

const assignedSlotSchema = new Schema({
  courseCode: { type: String, required: true, trim: true },
  slotId: { type: String, required: true, trim: true },
  extraHoursRequestId: { type: Schema.Types.ObjectId, ref: "extra_hours_requests", default: null },
  type: { type: String, enum: SLOT_TYPES, required: true },
  day: { type: String, enum: TIMETABLE_DAYS, required: true },
  startTime: { type: String, required: true, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
  endTime: { type: String, required: true, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
  room: { type: String, required: true, trim: true },
}, { _id: false });

const scheduleSchema = new Schema({
  studentId: { type: String, required: true, match: FORMAT_PATTERNS.STUDENT_ID },
  academicYear: { type: String, required: true, match: FORMAT_PATTERNS.ACADEMIC_YEAR },
  term: { type: Schema.Types.ObjectId, ref: "terms", required: true },
  season: { type: String, enum: TERM_SEASONS },
  studentType: { type: String, enum: ["normalStudent", "advisingStudent"], required: true },
  studyGroup: { type: Number, min: 1, default: null },
  status: { type: String, enum: SCHEDULE_STATUSES, default: "draft", required: true },
  version: { type: Number, min: 1, default: 1, required: true },
  reopenReason: { type: String, default: null },
  totalCreditHours: { type: Number, min: 0, default: 0 },
  hasBachelorProject: { type: Boolean, default: false },
  bachelorProjectSeason: { type: String, enum: ["Winter", "Spring", null], default: null },
  validationStatus: {
    isValid: { type: Boolean, default: false },
    issues: { type: [Schema.Types.Mixed], default: [] },
  },
  selectedCourses: {
    type: [Schema.Types.Mixed],
    default: undefined,
    validate: {
      validator: (values: unknown[]) => values.every(value =>
        typeof value === "string" ? Boolean(value.trim())
          : value !== null && typeof value === "object" && "courseCode" in value
            && typeof value.courseCode === "string" && Boolean(value.courseCode.trim())),
      message: "Selected courses must contain a course code string or an object with courseCode",
    },
  },
  assignedSlots: { type: [assignedSlotSchema], default: [] },
  autoScheduleSummary: {
    type: new Schema(
      {
        appliedAt: { type: Date, required: true },
        appliedBy: { type: Schema.Types.ObjectId, ref: "users", required: true },
        candidateRank: { type: Number, min: 1, default: 1 },
        preferenceMatchPercent: { type: Number, min: 0, max: 100, default: null },
        satisfiedCount: { type: Number, min: 0, default: 0 },
        applicableCount: { type: Number, min: 0, default: 0 },
      },
      { _id: false },
    ),
    default: null,
  },
}, { timestamps: true, collection: "schedules" });

scheduleSchema.index({ studentId: 1, term: 1 }, { unique: true });
scheduleSchema.index({ studentId: 1, academicYear: 1, season: 1 });

type ScheduleFields = mongoose.InferSchemaType<typeof scheduleSchema>;
export type ScheduleDocument = mongoose.HydratedDocument<ScheduleFields>;
export const Schedule: mongoose.Model<ScheduleFields> =
  (mongoose.models.schedules as mongoose.Model<ScheduleFields> | undefined)
  ?? mongoose.model<ScheduleFields>("schedules", scheduleSchema, "schedules");
