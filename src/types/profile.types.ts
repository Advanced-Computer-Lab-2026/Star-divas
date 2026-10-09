import type { AcademicStanding, AccountStatus, Major, ScheduleStatus, UserRole } from "@/constants";
import type { ScheduleTerm } from "@/types/schedule.types";

export type StudentRole = Extract<UserRole, "normalStudent" | "advisingStudent">;

export type AssignedAdvisor =
  | { state: "unassigned" }
  | { state: "assigned"; fullName: string; email: string }
  | { state: "unavailable"; reason: "missing" | "removed" | "inactive"; fullName: string | null; email: string | null };

export type ProfileSchedule =
  | { state: "available"; term: ScheduleTerm; status: ScheduleStatus }
  | { state: "notAssigned"; term: ScheduleTerm }
  | { state: "noCurrentTerm"; term: null }
  | { state: "ambiguousTerm"; term: null }
  | { state: "missingStudentId"; term: null };

interface CommonProfile {
  fullName: string;
  email: string;
}

export type ProfileResponse = CommonProfile & (
  | { role: Exclude<UserRole, StudentRole>; student: null }
  | {
      role: StudentRole;
      student: {
        studentId: string | null;
        major: Major | null;
        currentSemester: number | null;
        academicStanding: AcademicStanding | null;
        schedule: ProfileSchedule;
        advisor: AssignedAdvisor | null;
      };
    }
);

/** Internal read contracts: never return these records directly to the browser. */
export interface ProfileUserRecord extends CommonProfile {
  id: string;
  role: UserRole;
  accountStatus: AccountStatus;
  studentId?: string;
  major?: Major;
  currentSemester?: number;
  academicStanding?: AcademicStanding;
  assignedAdvisorId: string | null;
}

export interface ProfileAdvisorRecord extends CommonProfile {
  accountStatus: AccountStatus;
  inAdvisingSystem: boolean;
}

export interface ProfileActor {
  userId: string;
  accountStatus: AccountStatus;
}

export interface ProfileReadRepository {
  findUser(userId: string): Promise<ProfileUserRecord | null>;
  findAdvisor(advisorId: string): Promise<ProfileAdvisorRecord | null>;
  findScheduleStatus(studentId: string, termId: string): Promise<ScheduleStatus | null>;
}

export interface ProfileTermReader {
  findCurrentTerms(universityDate: string): Promise<ScheduleTerm[]>;
}
