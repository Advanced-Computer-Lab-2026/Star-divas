import "server-only";
import { Types } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { User } from "@/models/User";
import { UserProfile } from "@/models/UserProfile";
import type { FreeHourSlot, ProfileCardRecord, UpdateProfileCardInput } from "@/types/userProfile.types";

function toRecord(doc: { bio?: string | null; photo?: string | null; roomNumber?: string | null; freeHours?: FreeHourSlot[] | null; updatedAt?: Date | null }): ProfileCardRecord {
  return {
    bio: doc.bio ?? "",
    photo: doc.photo ?? null,
    roomNumber: doc.roomNumber ?? null,
    freeHours: (doc.freeHours ?? []).map(({ day, start, end }) => ({ day, start, end })),
    updatedAt: doc.updatedAt ?? null,
  };
}

/** Reads/writes `user_profiles`; reads `users` only through narrow projections. */
export class UserProfileRepository {
  async findByUserId(userId: string): Promise<ProfileCardRecord | null> {
    if (!Types.ObjectId.isValid(userId)) return null;
    await connectToDatabase();
    const doc = await UserProfile.findOne({ userId }).select("bio photo roomNumber freeHours updatedAt -_id").lean().exec();
    return doc ? toRecord(doc as Parameters<typeof toRecord>[0]) : null;
  }

  async upsert(userId: string, update: UpdateProfileCardInput): Promise<ProfileCardRecord> {
    await connectToDatabase();
    const doc = await UserProfile.findOneAndUpdate(
      { userId: new Types.ObjectId(userId) },
      { $set: update, $setOnInsert: { userId: new Types.ObjectId(userId) } },
      { upsert: true, returnDocument: "after", runValidators: true, setDefaultsOnInsert: true },
    ).select("bio photo roomNumber freeHours updatedAt -_id").lean().exec();
    return toRecord((doc ?? {}) as Parameters<typeof toRecord>[0]);
  }

  /** Active advisor still in the advising system, or null. */
  async findActiveAdvisor(advisorId: string): Promise<{ fullName: string; email: string } | null> {
    if (!Types.ObjectId.isValid(advisorId)) return null;
    await connectToDatabase();
    const advisor = await User.findOne({ _id: advisorId, role: "advisor", accountStatus: "active", inAdvisingSystem: true })
      .select("fullName email -_id").lean().exec();
    return advisor ? { fullName: advisor.fullName, email: advisor.email } : null;
  }
}

export const userProfileRepository = new UserProfileRepository();
