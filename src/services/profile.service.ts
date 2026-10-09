import { USER_ROLES } from "@/constants";
import type {
  AssignedAdvisor, ProfileActor, ProfileReadRepository, ProfileResponse,
  ProfileSchedule, ProfileTermReader, ProfileUserRecord,
} from "@/types/profile.types";
import { getUniversityDate } from "@/utils/schedule.utils";

export class ProfileAuthenticationError extends Error {}

/** Self-only profile rules, independent of HTTP, React and MongoDB. */
export class ProfileService {
  constructor(
    private readonly repository: ProfileReadRepository,
    private readonly terms: ProfileTermReader,
  ) {}

  async getOwnProfile(actor: ProfileActor | null, now = new Date()): Promise<ProfileResponse> {
    if (!actor || actor.accountStatus !== "active") {
      throw new ProfileAuthenticationError("Sign in to view your profile.");
    }
    const user = await this.repository.findUser(actor.userId);
    if (!user || user.id !== actor.userId || user.accountStatus !== "active" || !USER_ROLES.includes(user.role)) {
      throw new ProfileAuthenticationError("Sign in to view your profile.");
    }
    const common = { fullName: user.fullName, email: user.email };
    if (user.role !== "normalStudent" && user.role !== "advisingStudent") {
      return { ...common, role: user.role, student: null };
    }
    const [schedule, advisor] = await Promise.all([
      this.readSchedule(user, now),
      user.role === "advisingStudent" ? this.readAdvisor(user.assignedAdvisorId) : Promise.resolve(null),
    ]);
    return {
      ...common,
      role: user.role,
      student: {
        studentId: user.studentId ?? null,
        major: user.major ?? null,
        currentSemester: user.currentSemester ?? null,
        academicStanding: user.academicStanding ?? null,
        schedule,
        advisor,
      },
    };
  }

  private async readAdvisor(id: string | null): Promise<AssignedAdvisor> {
    if (!id) return { state: "unassigned" };
    const advisor = await this.repository.findAdvisor(id);
    if (!advisor) return { state: "unavailable", reason: "missing", fullName: null, email: null };
    const details = { fullName: advisor.fullName, email: advisor.email };
    if (advisor.accountStatus !== "active") return { state: "unavailable", reason: "inactive", ...details };
    if (!advisor.inAdvisingSystem) return { state: "unavailable", reason: "removed", ...details };
    return { state: "assigned", ...details };
  }

  private async readSchedule(user: ProfileUserRecord, now: Date): Promise<ProfileSchedule> {
    if (!user.studentId) return { state: "missingStudentId", term: null };
    // Share the schedule reader's Cairo-date and overlap policy. Do not read slots:
    // knowing a draft's status does not grant permission to view its timetable.
    const terms = await this.terms.findCurrentTerms(getUniversityDate(now));
    if (terms.length === 0) return { state: "noCurrentTerm", term: null };
    if (terms.length > 1) return { state: "ambiguousTerm", term: null };
    const term = terms[0];
    const status = await this.repository.findScheduleStatus(user.studentId, term.id);
    return status ? { state: "available", term, status } : { state: "notAssigned", term };
  }
}
