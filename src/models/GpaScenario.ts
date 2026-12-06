import mongoose, { Schema, type Document, type Model } from "mongoose";
import { SIMULATOR_GRADES, type SimulatorGrade } from "@/types/academicPlanner.types";

export interface IGpaScenarioDocument extends Document {
  studentId: string;
  createdByUserId: mongoose.Types.ObjectId;
  name: string;
  hypotheticalGrades: Array<{ courseCode: string; grade: SimulatorGrade }>;
  projectedGpa: number;
  projectedStanding: "goodStanding" | "probation";
  nextTermAllowance: number;
  standardNextTermAllowance: number;
  countedHours: number;
  createdAt: Date;
  updatedAt: Date;
}

const GpaScenarioSchema = new Schema<IGpaScenarioDocument>({
  studentId: { type: String, required: true, trim: true, index: true },
  createdByUserId: { type: Schema.Types.ObjectId, ref: "users", required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 80 },
  hypotheticalGrades: {
    type: [{
      courseCode: { type: String, required: true, trim: true },
      grade: { type: String, enum: SIMULATOR_GRADES, required: true },
      _id: false,
    }],
    required: true,
  },
  projectedGpa: { type: Number, required: true, min: 0.7, max: 5 },
  projectedStanding: { type: String, enum: ["goodStanding", "probation"], required: true },
  nextTermAllowance: { type: Number, required: true, min: 0 },
  standardNextTermAllowance: { type: Number, required: true, min: 0 },
  countedHours: { type: Number, required: true, min: 0 },
}, { timestamps: true, collection: "gpa_scenarios" });

GpaScenarioSchema.index({ studentId: 1, createdByUserId: 1, name: 1 }, { unique: true });

export const GpaScenario: Model<IGpaScenarioDocument> =
  (mongoose.models.gpa_scenarios as Model<IGpaScenarioDocument>) ||
  mongoose.model<IGpaScenarioDocument>("gpa_scenarios", GpaScenarioSchema, "gpa_scenarios");

export default GpaScenario;

