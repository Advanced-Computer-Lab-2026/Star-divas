// src/models/CourseOffering.ts
import mongoose, { Schema, type Document, type Model } from "mongoose";
import { MAJORS, SLOT_TYPES, TERM_SEASONS, TIMETABLE_DAYS } from "@/constants";
import type { ICourseOffering, IEligibleCohort, ISlot } from "@/types/courseOffering.types";

export interface ICourseOfferingDocument extends Omit<ICourseOffering, "_id">, Document {}

const SlotSchema = new Schema<ISlot>(
  {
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
    groupNumber: {
      type: Number,
      required: [true, "Group number is required"],
      min: [1, "Group number must be at least 1"],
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
    maxCapacity: {
      type: Number,
      required: [true, "Max capacity is required"],
      min: [1, "Max capacity must be at least 1"],
    },
    assignedCount: {
      type: Number,
      default: 0,
      min: [0, "Assigned count cannot be negative"],
    },
    remainingCapacity: {
      type: Number,
      default: 0,
    },
  },
  { _id: false }
);

const EligibleCohortSchema = new Schema<IEligibleCohort>(
  {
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
      min: [1, "Semester must be at least 1"],
      max: [10, "Semester cannot exceed 10"],
    },
  },
  { _id: false }
);

const CourseOfferingSchema = new Schema<ICourseOfferingDocument>(
  {
    academicYear: {
      type: String,
      required: [true, "Academic year is required"],
      match: [/^\d{4}\/\d{4}$/, "Academic year must be in format YYYY/YYYY (e.g. 2026/2027)"],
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
    courseId: {
      type: Schema.Types.ObjectId,
      ref: "courses",
      required: [true, "Course reference is required"],
    },
    courseCode: {
      type: String,
      required: [true, "Course code is required"],
      trim: true,
    },
    isPublished: {
      type: Boolean,
      default: false,
    },
    instructors: {
      type: [String],
      default: [],
    },
    eligibleCohorts: {
      type: [EligibleCohortSchema],
      default: [],
    },
    slots: {
      type: [SlotSchema],
      default: [],
    },
  },
  {
    timestamps: true,
    collection: "course_offerings",
  }
);

// Automatically re-calculate remaining capacity for each slot before saving
CourseOfferingSchema.pre("save", function () {
  if (this.slots && Array.isArray(this.slots)) {
    for (const slot of this.slots) {
      slot.remainingCapacity = slot.maxCapacity - (slot.assignedCount || 0);
    }
  }
});

// Compound unique index ensuring only one offering exists per course per term
CourseOfferingSchema.index({ term: 1, courseCode: 1 }, { unique: true });

// Supporting index for queries by academicYear and season
CourseOfferingSchema.index({ academicYear: 1, season: 1, courseCode: 1 });

// Supporting index for listing published offerings in a term
CourseOfferingSchema.index({ term: 1, isPublished: 1 });

export const CourseOffering: Model<ICourseOfferingDocument> =
  (mongoose.models.course_offerings as Model<ICourseOfferingDocument>) ||
  mongoose.model<ICourseOfferingDocument>("course_offerings", CourseOfferingSchema, "course_offerings");

export default CourseOffering;
