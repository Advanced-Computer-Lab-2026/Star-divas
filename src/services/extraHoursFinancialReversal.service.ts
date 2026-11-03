import { randomUUID } from "node:crypto";
import type { ExtraHoursFinancialReversalActor, ExtraHoursFinancialReversalRepository } from "@/types/extraHoursFinancialReversal.types";
import type { ReverseExtraHoursFinancialRecordInput } from "@/validators/extraHoursFinancialReversal.validator";

import {
  ExtraHoursFinancialReversalAccessError,
  ExtraHoursFinancialReversalAuthenticationError,
  ExtraHoursFinancialReversalNotFoundError,
} from "@/services/extraHoursFinancialReversal.errors";

export {
  ExtraHoursFinancialReversalAccessError,
  ExtraHoursFinancialReversalAuthenticationError,
  ExtraHoursFinancialReversalConflictError,
  ExtraHoursFinancialReversalDataError,
  ExtraHoursFinancialReversalNotFoundError,
} from "@/services/extraHoursFinancialReversal.errors";

function requireActor(actor: ExtraHoursFinancialReversalActor | null): ExtraHoursFinancialReversalActor {
  if (!actor || actor.accountStatus !== "active" || !/^[a-f0-9]{24}$/i.test(actor.userId)) {
    throw new ExtraHoursFinancialReversalAuthenticationError("Sign in to manage financial records.");
  }
  if (actor.role !== "coordinator" && actor.role !== "administrator") {
    throw new ExtraHoursFinancialReversalAccessError("You cannot reverse extra-hours financial records.");
  }
  return actor;
}

export class ExtraHoursFinancialReversalService {
  constructor(private readonly repository: ExtraHoursFinancialReversalRepository) {}

  async reverse(
    actor: ExtraHoursFinancialReversalActor | null,
    financialRecordId: string,
    input: ReverseExtraHoursFinancialRecordInput,
    now = new Date(),
  ) {
    const viewer = requireActor(actor);
    if (!/^[a-f0-9]{24}$/i.test(financialRecordId)) {
      throw new ExtraHoursFinancialReversalNotFoundError("Financial record not found.");
    }

    const account = await this.repository.findAccount(viewer.userId);
    if (!account || account.id !== viewer.userId || account.accountStatus !== "active") {
      throw new ExtraHoursFinancialReversalAuthenticationError("Sign in to manage financial records.");
    }
    if (account.role !== viewer.role ||
      (account.role !== "coordinator" && account.role !== "administrator")) {
      throw new ExtraHoursFinancialReversalAccessError("You cannot reverse extra-hours financial records.");
    }

    return this.repository.reverseRecord({
      financialRecordId,
      actorId: viewer.userId,
      reason: input.reason,
      refundReference: `REF-${financialRecordId}-${randomUUID().replaceAll("-", "")}`,
      now,
    });
  }
}
