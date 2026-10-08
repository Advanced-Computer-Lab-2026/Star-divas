import type { AccountStatus } from "@/constants";
import type { IUserDocument } from "@/models/User";
import { userRepository, UserRepository } from "@/repositories/user.repository";

export class StudentAccountAuthenticationError extends Error {}
export class StudentAccountAuthorizationError extends Error {}
export class StudentAccountNotFoundError extends Error {}

export type StudentAccountRepositoryPort = Pick<
  UserRepository,
  "updateStudentAccountStatus"
>;

function assertAdministrator(
  actor: IUserDocument | null
): asserts actor is IUserDocument {
  if (!actor || actor.accountStatus !== "active") {
    throw new StudentAccountAuthenticationError("Authentication required");
  }
  if (actor.role !== "administrator") {
    throw new StudentAccountAuthorizationError(
      "Administrator access is required"
    );
  }
}

export class StudentAccountService {
  constructor(
    private readonly users: StudentAccountRepositoryPort = userRepository
  ) {}

  async updateStatus(
    studentId: string,
    accountStatus: AccountStatus,
    actor: IUserDocument | null
  ): Promise<{ studentId: string; accountStatus: AccountStatus }> {
    assertAdministrator(actor);
    const student = await this.users.updateStudentAccountStatus(
      studentId,
      accountStatus
    );
    if (!student?.studentId) {
      throw new StudentAccountNotFoundError("Student account not found");
    }
    return {
      studentId: student.studentId,
      accountStatus: student.accountStatus,
    };
  }
}

export const studentAccountService = new StudentAccountService();
