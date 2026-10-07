import { Types } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { User, type IUserDocument } from "@/models/User";
import type { SchedulingPreferences } from "@/types/academicHistory.types";

export class UserRepository {
  async findByStudentId(studentId: string): Promise<IUserDocument | null> {
    await connectToDatabase();
    return User.findOne({ studentId }).exec();
  }

  async findByEmail(email: string): Promise<IUserDocument | null> {
    await connectToDatabase();
    return User.findOne({ email: email.trim().toLowerCase() }).exec();
  }

  async findById(id: string | Types.ObjectId): Promise<IUserDocument | null> {
    await connectToDatabase();
    if (!Types.ObjectId.isValid(id.toString())) return null;
    return User.findById(id).exec();
  }

  async updatePreferences(
    studentId: string,
    preferences: SchedulingPreferences
  ): Promise<IUserDocument | null> {
    await connectToDatabase();
    return User.findOneAndUpdate(
      { studentId, role: "advisingStudent" },
      { $set: { preferences } },
      { new: true, runValidators: true }
    ).exec();
  }
}

export const userRepository = new UserRepository();
