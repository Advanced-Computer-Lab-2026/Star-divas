import type { IUserDocument } from "@/models/User";
import type { FinancialReversalRequestRepository } from "@/repositories/financialReversalRequest.repository";
import { FinancialReversalRequestError } from "@/services/financialReversalRequest.errors";
import { isRemovedAdvisor } from "@/services/advisor.errors";
import type { FinancialReversalQuery } from "@/validators/financialReversalRequest.validator";

export class FinancialReversalRequestService {
  constructor(private readonly repository: FinancialReversalRequestRepository) {}

  private async authorize(actor: IUserDocument | null, roles: readonly string[]) {
    if (!actor || actor.accountStatus !== "active") throw new FinancialReversalRequestError("Authentication required.", 401);
    const current = await this.repository.findActor(String(actor._id));
    if (!current || current.accountStatus !== "active") throw new FinancialReversalRequestError("Authentication required.", 401);
    if (!roles.includes(current.role) || isRemovedAdvisor(current)) throw new FinancialReversalRequestError("You cannot perform this reversal-request action.", 403);
    return current;
  }

  async workspace(actor: IUserDocument | null, query: FinancialReversalQuery) {
    const current = await this.authorize(actor, ["advisingStudent", "advisor", "coordinator"]);
    return this.repository.workspace(current, query);
  }

  async submit(actor: IUserDocument | null, input: { financialRecordId: string; reason: string }) {
    const current = await this.authorize(actor, ["advisingStudent", "advisor"]);
    return this.repository.submit(current, input.financialRecordId, input.reason);
  }

  async decide(actor: IUserDocument | null, id: string, input: { decision: "approved" | "rejected"; note: string }) {
    const current = await this.authorize(actor, ["coordinator"]);
    return this.repository.decide(current, id, input.decision, input.note);
  }
}
