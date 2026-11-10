import { FORMAT_PATTERNS } from "@/constants";
import { StudentExtraHoursAccessError, StudentExtraHoursAuthenticationError, StudentExtraHoursDataError } from "./studentExtraHours.service";
import type { ExtraHoursActor, ExtraHoursChoiceInput, StudentExtraHoursChoiceRepositoryPort } from "@/types/studentExtraHours.types";
import { approvedExtraHoursSchema } from "@/validators/studentExtraHours.validator";

export class ExtraHoursChoiceNotFoundError extends Error {}
export class ExtraHoursChoiceConflictError extends Error {}
export class ExtraHoursChoiceService {
  constructor(private readonly repository: StudentExtraHoursChoiceRepositoryPort) {}
  async choose(actor: ExtraHoursActor | null, requestId: string, input: ExtraHoursChoiceInput) {
    if (!actor || actor.accountStatus !== "active" || !/^[a-f0-9]{24}$/i.test(actor.userId)) {
      throw new StudentExtraHoursAuthenticationError("Sign in to choose how to settle your extra hours.");
    }
    if (actor.role !== "advisingStudent") throw new StudentExtraHoursAccessError("Only Advising Students can choose their payment option.");
    const account = await this.repository.account(actor.userId);
    if (!account || account.id !== actor.userId || account.accountStatus !== "active") throw new StudentExtraHoursAuthenticationError("Sign in to continue.");
    if (account.role !== "advisingStudent") throw new StudentExtraHoursAccessError("Your account cannot choose a payment option.");
    if (!account.studentId || !FORMAT_PATTERNS.STUDENT_ID.test(account.studentId)) throw new StudentExtraHoursDataError();
    const stored = await this.repository.choiceRequest(account.studentId, requestId);
    if (!stored) throw new ExtraHoursChoiceNotFoundError("Extra-hours request not found.");
    if (stored.coordinatorDecision !== "approved") throw new ExtraHoursChoiceConflictError("Only approved requests can have a payment choice.");
    const parsed = approvedExtraHoursSchema.safeParse(stored.details);
    if (!parsed.success) throw new StudentExtraHoursDataError();
    const request = parsed.data;
    if (request.settlementStatus !== "awaitingPaymentChoice" || request.gatewayPending || request.paymentReconciliationRequired || stored.financialRecordId != null || stored.reversedAt != null || stored.settlementOption != null) {
      throw new ExtraHoursChoiceConflictError("This request can no longer change payment choice. Refresh its details.");
    }
    if (request.paymentChoiceVersion !== input.expectedVersion) throw new ExtraHoursChoiceConflictError("Your payment choice changed. Refresh before trying again.");
    const saved = await this.repository.saveChoice({ studentId: account.studentId, requestId, choice: input.choice,
      expectedVersion: input.expectedVersion, now: new Date() });
    if (!saved) throw new ExtraHoursChoiceConflictError("This request changed. Refresh before trying again.");
    return { choice: input.choice, version: input.expectedVersion + 1, settlementStatus: "awaitingPaymentChoice" as const };
  }
}
