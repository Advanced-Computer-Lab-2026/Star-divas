import mongoose, { Schema, type Document, type Model } from "mongoose";
import { COURSE_TYPES, FACULTIES, MAJORS, TERM_SEASONS } from "@/constants";
import type { CourseCatalogueRecord } from "@/types/academicHistory.types";

export interface ICourseDocument
  extends Omit<CourseCatalogueRecord, "_id">,
    Document {
  lectureHours: number;
  tutorialHours: number;
  labHours: number;
  totalHours: number;
  courseType: (typeof COURSE_TYPES)[number];
  faculty: (typeof FACULTIES)[number];
  placements: Array<{
    major: (typeof MAJORS)[number];
    semester: number;
  }>;
}

const CourseSchema = new Schema<ICourseDocument>(
  {
    code: { type: String, required: true, unique: true, trim: true },
    title: { type: String, required: true, trim: true },
    lectureHours: { type: Number, required: true, min: 0, default: 0 },
    tutorialHours: { type: Number, required: true, min: 0, default: 0 },
    labHours: { type: Number, required: true, min: 0, default: 0 },
    totalHours: { type: Number, required: true, min: 0, default: 0 },
    creditHours: { type: Number, min: 0, default: null },
    courseType: { type: String, enum: COURSE_TYPES, required: true },
    faculty: { type: String, enum: FACULTIES, required: true },
    placements: {
      type: [
        new Schema(
          {
            major: { type: String, enum: MAJORS, required: true },
            semester: { type: Number, min: 1, max: 10, required: true },
          },
          { _id: false }
        ),
      ],
      default: [],
    },
    offeringSeasons: { type: [String], enum: TERM_SEASONS, default: [] },
    prerequisites: { type: [String], default: [] },
  },
  { timestamps: true, collection: "courses" }
);

CourseSchema.index({ code: 1 }, { unique: true });

export const Course: Model<ICourseDocument> =
  (mongoose.models.courses as Model<ICourseDocument>) ||
  mongoose.model<ICourseDocument>("courses", CourseSchema, "courses");

export default Course;
