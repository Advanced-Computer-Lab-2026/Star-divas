import "server-only";
import { Types } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { User } from "@/models/User";
import { Schedule } from "@/models/Schedule";
import type { ProfileAdvisorRecord, ProfileReadRepository, ProfileUserRecord } from "@/types/profile.types";
import type { ScheduleStatus } from "@/constants";

/** Read-only projections over the shared models; no new profile collection. */
export class ProfileRepository implements ProfileReadRepository {
  async findUser(userId: string): Promise<ProfileUserRecord | null> {
    if (!Types.ObjectId.isValid(userId)) return null;
    await connectToDatabase();
    const user = await User.findById(userId)
      .select("fullName email role accountStatus studentId major currentSemester academicStanding assignedAdvisorId")
      .lean().exec();
    if (!user) return null;
    return {
      id: String(user._id), fullName: user.fullName, email: user.email,
      role: user.role, accountStatus: user.accountStatus, studentId: user.studentId,
      major: user.major, currentSemester: user.currentSemester, academicStanding: user.academicStanding,
      assignedAdvisorId: user.assignedAdvisorId ? String(user.assignedAdvisorId) : null,
    };
  }

  async findAdvisor(advisorId: string): Promise<ProfileAdvisorRecord | null> {
    if (!Types.ObjectId.isValid(advisorId)) return null;
    await connectToDatabase();
    const advisor = await User.findOne({ _id: advisorId, role: "advisor" })
      .select("fullName email accountStatus inAdvisingSystem -_id").lean().exec();
    return advisor ? {
      fullName: advisor.fullName, email: advisor.email, accountStatus: advisor.accountStatus,
      inAdvisingSystem: advisor.inAdvisingSystem === true,
    } : null;
  }

  async findScheduleStatus(studentId: string, termId: string): Promise<ScheduleStatus | null> {
    await connectToDatabase();
    const schedule = await Schedule.findOne({ studentId, term: new Types.ObjectId(termId) })
      .select("status -_id").lean().exec();
    return schedule?.status ?? null;
  }
}

export const profileRepository = new ProfileRepository();
