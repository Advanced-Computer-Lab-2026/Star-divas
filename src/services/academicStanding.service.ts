/**
 * Requirement 118: Coordinators record each regular semester's standing for an Advising Student.
 * The second consecutive probation semester triggers one in-app warning (inside the save
 * transaction) and one email to the student's GUC email (sent after commit, retried on re-save).
 */
import { STANDING_READ_ROLES, STANDING_WRITE_ROLES, type AcademicStanding } from "@/constants";
import type {
  AcademicStandingRepositoryPort, ProbationWarningEmailJob, StandingActor, StandingOverview, StandingStudent,
} from "@/types/academicStanding.types";
import { probationWarningEmail, termLabel } from "@/utils/academicStanding.utils";

export class StandingAuthenticationError extends Error {}
export class StandingAccessError extends Error {}
export class StandingNotFoundError extends Error {}
export class StandingValidationError extends Error {}

export interface WarningMailer {
  configured(): boolean;
  send(input: { to: string; subject: string; text: string }): Promise<string>;
}

const includes = (roles: readonly string[], role: string) => roles.includes(role);

export class AcademicStandingService {
  constructor(
    private readonly repository: AcademicStandingRepositoryPort,
    private readonly mailer: WarningMailer,
    private readonly now: () => Date = () => new Date(),
  ) {}

  private authorize(actor: StandingActor | null, write: boolean): StandingActor {
    if (!actor) throw new StandingAuthenticationError("Sign in to view academic standing.");
    const allowed = actor.accountStatus === "active"
      && includes(write ? STANDING_WRITE_ROLES : STANDING_READ_ROLES, actor.role)
      && (actor.role !== "advisor" || actor.inAdvisingSystem === true);
    if (!allowed) {
      throw new StandingAccessError(write
        ? "Only Coordinators can record a student's academic standing."
        : "Only Advisors, Coordinators and Administrators can view academic standing.");
    }
    return actor;
  }

  private async student(studentId: string): Promise<StandingStudent> {
    const student = await this.repository.findStudent(studentId);
    if (!student || student.role !== "advisingStudent") throw new StandingNotFoundError("Advising student not found.");
    return student;
  }

  async overview(actor: StandingActor | null, studentId: string): Promise<StandingOverview> {
    const viewer = this.authorize(actor, false);
    const student = await this.student(studentId);
    const [records, terms] = await Promise.all([this.repository.listRecords(student.studentId), this.repository.listTerms()]);
    return {
      records,
      terms: terms.map((term) => ({ ...term, label: termLabel(term) })),
      canRecord: includes(STANDING_WRITE_ROLES, viewer.role),
    };
  }

  async record(actor: StandingActor | null, studentId: string, input: { termId: string; standing: AcademicStanding }): Promise<StandingOverview> {
    const writer = this.authorize(actor, true);
    const student = await this.student(studentId);
    if (student.accountStatus !== "active") throw new StandingValidationError("This student account is inactive.");
    const term = await this.repository.findTerm(input.termId);
    if (!term) throw new StandingValidationError("Choose a Winter or Spring academic term. Summer terms are not semesters.");
    await this.repository.saveStanding({ student, term, standing: input.standing, actor: writer, now: this.now() });
    await this.deliverPendingWarnings(student.studentId);
    return this.overview(writer, studentId);
  }

  /** Never throws: the standing is already saved, and a failed email stays retryable. */
  private async deliverPendingWarnings(studentId: string) {
    for (const recordId of await this.repository.pendingWarningIds(studentId)) {
      const job = await this.repository.claimWarningEmail(recordId, this.now());
      if (job) await this.deliver(job);
    }
  }

  private async deliver(job: ProbationWarningEmailJob) {
    if (!this.mailer.configured()) {
      await this.repository.finishWarningEmail(job.recordId, { status: "notConfigured" }, this.now());
      return;
    }
    try {
      const messageId = await this.mailer.send(probationWarningEmail(job));
      await this.repository.finishWarningEmail(job.recordId, { status: "sent", messageId }, this.now());
    } catch (error) {
      console.error("Probation warning email failed:", error);
      const message = error instanceof Error ? error.message : "The email provider did not accept the message.";
      await this.repository.finishWarningEmail(job.recordId, { status: "failed", error: message }, this.now());
    }
  }
}
