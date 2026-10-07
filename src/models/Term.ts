import mongoose, { Schema, type Document, type Model } from "mongoose";
import { TERM_SEASONS } from "@/constants";

export interface ITermDocument extends Document {
  academicYear: string;
  season: (typeof TERM_SEASONS)[number];
  termStart: Date;
  termEnd: Date;
  teachingStart: Date;
  teachingEnd: Date;
  advisingDeadline: Date;
  swapDeadline: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

const TermSchema = new Schema<ITermDocument>(
  {
    academicYear: {
      type: String,
      required: true,
      match: /^\d{4}\/\d{4}$/,
    },
    season: { type: String, enum: TERM_SEASONS, required: true },
    termStart: { type: Date, required: true },
    termEnd: { type: Date, required: true },
    teachingStart: { type: Date, required: true },
    teachingEnd: { type: Date, required: true },
    advisingDeadline: { type: Date, required: true },
    swapDeadline: { type: Date, required: true },
  },
  { timestamps: true, collection: "terms" }
);

TermSchema.index({ academicYear: 1, season: 1 }, { unique: true });

export const Term: Model<ITermDocument> =
  (mongoose.models.terms as Model<ITermDocument>) ||
  mongoose.model<ITermDocument>("terms", TermSchema, "terms");

export default Term;
