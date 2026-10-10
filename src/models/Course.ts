import mongoose, { Schema, type Document, type Model } from "mongoose";
import {
  COURSE_TYPES,
  FACULTIES,
  MAJORS,
  STORED_COURSE_OFFERING_SEASONS,
  type StoredCourseOfferingSeason,
} from "@/constants";
import type { CourseCatalogueRecord } from "@/types/academicHistory.types";
import type { CourseCatalogueInput, CoursePlacement } from "@/types/course.types";

export interface ICourseDocument
  extends Document,
    Omit<CourseCatalogueInput, "creditHours" | "offeringSeasons"> {
  offeringSeasons: StoredCourseOfferingSeason[];
  lectureHours: number;
  tutorialHours: number;
  labHours: number;
  totalHours: number;
  courseType: (typeof COURSE_TYPES)[number];
  faculty: (typeof FACULTIES)[number];
  creditHours: number | null;
  placements: CoursePlacement[];
  prerequisites: CourseCatalogueRecord["prerequisites"];
}

const CourseSchema = new Schema<ICourseDocument>(
  {
    code: { type: String, required: true, unique: true, trim: true },
    title: { type: String, required: true, trim: true },
    lectureHours: { type: Number, required: true, min: 0, default: 0 },
    tutorialHours: { type: Number, required: true, min: 0, default: 0 },
    labHours: { type: Number, required: true, min: 0, default: 0 },
    totalHours: { type: Number, required: true, min: 0, default: 0 },
    creditHours: { type: Number, required: true, min: 0.1 },
    courseType: { type: String, enum: COURSE_TYPES, required: true },
    faculty: { type: String, enum: FACULTIES, required: true },
    placements: {
      type: [
        new Schema(
          {
            major: { type: String, enum: MAJORS, required: true },
            semester: { type: Number, min: 1, max: 10, required: true },
            semesterEnd: { type: Number, min: 1, max: 10 },
          },
          { _id: false }
        ),
      ],
      default: [],
      validate: {
        validator: (placements: CoursePlacement[]) =>
          placements.length > 0 &&
          new Set(placements.map((placement) => placement.major)).size ===
            placements.length &&
          placements.every(
            (placement) =>
              placement.semesterEnd === undefined ||
              placement.semesterEnd >= placement.semester
          ),
        message: "Add one placement per applicable major",
      },
    },
    offeringSeasons: {
      type: [String],
      enum: STORED_COURSE_OFFERING_SEASONS,
      required: true,
      validate: {
        validator: (seasons: string[]) =>
          new Set(seasons).size === seasons.length,
        message: "Select at least one unique offering season",
      },
    },
    prerequisites: {
      type: [String],
      default: [],
      validate: {
        validator: (codes: string[]) => new Set(codes).size === codes.length,
        message: "Prerequisites must be unique",
      },
    },
  },
  { timestamps: true, collection: "courses" }
);

CourseSchema.pre("validate", function () {
  this.creditHours =
    this.lectureHours + this.tutorialHours + this.labHours;
});

CourseSchema.index({ code: 1 }, { unique: true });

export const Course: Model<ICourseDocument> =
  (mongoose.models.courses as Model<ICourseDocument>) ||
  mongoose.model<ICourseDocument>("courses", CourseSchema, "courses");

export default Course;
