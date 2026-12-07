import mongoose, { Schema } from "mongoose";

export interface ProfessorFields {
  _id: string;
  displayName: string;
  aliases: string[];
}

const professorSchema = new Schema<ProfessorFields>({
  _id: { type: String, required: true },
  displayName: { type: String, required: true, trim: true },
  aliases: { type: [String], required: true },
}, { collection: "professors" });

professorSchema.index({ aliases: 1 }, { unique: true });

export const Professor = (mongoose.models.professors as mongoose.Model<ProfessorFields> | undefined)
  ?? mongoose.model<ProfessorFields>("professors", professorSchema);
