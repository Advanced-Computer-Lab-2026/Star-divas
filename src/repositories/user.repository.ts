import { Types } from "mongoose";
import type { AccountStatus } from "@/constants";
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

  async setResetOtp(
    id: Types.ObjectId | string,
    resetOtp: { codeHash: string; expiresAt: Date; requestedAt: Date }
  ): Promise<void> {
    await connectToDatabase();
    await User.updateOne(
      { _id: id },
      { $set: { resetOtp: { ...resetOtp, attempts: 0 } } }
    ).exec();
  }

  async incrementResetOtpAttempts(id: Types.ObjectId | string): Promise<void> {
    await connectToDatabase();
    await User.updateOne(
      { _id: id, resetOtp: { $ne: null } },
      { $inc: { "resetOtp.attempts": 1 } }
    ).exec();
  }

  async clearResetOtp(id: Types.ObjectId | string): Promise<void> {
    await connectToDatabase();
    await User.updateOne({ _id: id }, { $set: { resetOtp: null } }).exec();
  }

  /** Stores the new hash and consumes the one-time password in one write. */
  async updatePassword(
    id: Types.ObjectId | string,
    passwordHash: string,
    changedAt: Date
  ): Promise<void> {
    await connectToDatabase();
    await User.updateOne(
      { _id: id },
      { $set: { passwordHash, passwordChangedAt: changedAt, resetOtp: null } }
    ).exec();
  }

  /** Rejects every session issued at or before `revokedAt` (sign out everywhere). */
  async revokeSessions(id: Types.ObjectId | string, revokedAt: Date): Promise<void> {
    await connectToDatabase();
    await User.updateOne(
      { _id: id },
      { $max: { sessionsRevokedAt: revokedAt } }
    ).exec();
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

  async updateStudentAccountStatus(
    studentId: string,
    accountStatus: AccountStatus
  ): Promise<IUserDocument | null> {
    await connectToDatabase();
    return User.findOneAndUpdate(
      {
        studentId,
        role: { $in: ["normalStudent", "advisingStudent"] },
      },
      {
        $set: {
          accountStatus,
          ...(accountStatus === "inactive" ? { resetOtp: null } : {}),
        },
      },
      { new: true, runValidators: true }
    )
      .select("studentId accountStatus")
      .exec();
  }
}

export const userRepository = new UserRepository();
