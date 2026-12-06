import { Types } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { GpaScenario } from "@/models/GpaScenario";
import { User } from "@/models/User";
import type { GpaProjection, SavedGpaScenario, SimulatorGrade } from "@/types/academicPlanner.types";

interface ScenarioWrite extends GpaProjection {
  studentId: string;
  createdByUserId: string;
  name: string;
  hypotheticalGrades: Array<{ courseCode: string; grade: SimulatorGrade }>;
}

export class GpaScenarioRepository {
  async list(studentId: string): Promise<SavedGpaScenario[]> {
    await connectToDatabase();
    const rows = await GpaScenario.find({ studentId }).sort({ updatedAt: -1 }).lean().exec();
    const creatorIds = [...new Set(rows.map((row) => String(row.createdByUserId)))];
    const creators = await User.find({ _id: { $in: creatorIds } }).select("fullName").lean().exec();
    const names = new Map(creators.map((creator) => [String(creator._id), creator.fullName]));
    return rows.map((row) => ({
      id: String(row._id),
      studentId: row.studentId,
      createdByUserId: String(row.createdByUserId),
      createdByName: names.get(String(row.createdByUserId)) ?? "University user",
      name: row.name,
      hypotheticalGrades: row.hypotheticalGrades.map((grade) => ({
        courseCode: grade.courseCode,
        grade: grade.grade,
      })),
      projectedGpa: row.projectedGpa,
      projectedStanding: row.projectedStanding,
      nextTermAllowance: row.nextTermAllowance,
      standardNextTermAllowance: row.standardNextTermAllowance,
      countedHours: row.countedHours,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      canDelete: false,
    }));
  }

  async save(input: ScenarioWrite): Promise<void> {
    await connectToDatabase();
    await GpaScenario.findOneAndUpdate(
      { studentId: input.studentId, createdByUserId: new Types.ObjectId(input.createdByUserId), name: input.name },
      { $set: input },
      { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
    ).exec();
  }

  async deleteOwned(id: string, studentId: string, createdByUserId: string): Promise<boolean> {
    await connectToDatabase();
    if (!Types.ObjectId.isValid(id) || !Types.ObjectId.isValid(createdByUserId)) return false;
    const result = await GpaScenario.deleteOne({
      _id: new Types.ObjectId(id), studentId, createdByUserId: new Types.ObjectId(createdByUserId),
    }).exec();
    return result.deletedCount === 1;
  }
}

export const gpaScenarioRepository = new GpaScenarioRepository();

