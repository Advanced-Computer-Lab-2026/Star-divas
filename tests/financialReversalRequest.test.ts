import assert from "node:assert/strict";
import test from "node:test";
import type { IUserDocument } from "@/models/User";
import type { FinancialReversalRequestRepository } from "@/repositories/financialReversalRequest.repository";
import { FinancialReversalRequestService } from "@/services/financialReversalRequest.service";
import { FinancialReversalRequestError } from "@/services/financialReversalRequest.errors";
import { decideFinancialReversalSchema, financialReversalQuerySchema, submitFinancialReversalSchema } from "@/validators/financialReversalRequest.validator";

test("reversal submission/review validates reasons, decisions, IDs and bounded pagination", () => {
  assert.equal(submitFinancialReversalSchema.safeParse({ financialRecordId: "a".repeat(24), reason: " " }).success, false);
  assert.equal(decideFinancialReversalSchema.safeParse({ decision: "approved", note: " " }).success, false);
  assert.equal(decideFinancialReversalSchema.safeParse({ decision: "fulfilled", note: "Direct" }).success, false);
  assert.equal(financialReversalQuerySchema.safeParse({ page: "0" }).success, false);
  assert.equal(financialReversalQuerySchema.safeParse({ status: "fulfilled" }).success, true);
});

test("reversal requests require a live permitted role and Coordinator-only decisions", async () => {
  let current = { _id: "a".repeat(24), role: "advisingStudent", accountStatus: "active" } as unknown as IUserDocument;
  const calls: string[] = [];
  const repo = {
    findActor: async () => current,
    submit: async () => { calls.push("submit"); return { id: "request", status: "pending" }; },
    decide: async () => { calls.push("decide"); return { id: "request", status: "rejected" }; },
  } as unknown as FinancialReversalRequestRepository;
  const service = new FinancialReversalRequestService(repo);
  await assert.rejects(service.submit(null, { financialRecordId: "b".repeat(24), reason: "Refund" }), FinancialReversalRequestError);
  await service.submit(current, { financialRecordId: "b".repeat(24), reason: "Refund" });
  await assert.rejects(service.decide(current, "request", { decision: "approved", note: "Yes" }), FinancialReversalRequestError);
  current = { ...current, role: "administrator" } as IUserDocument;
  await assert.rejects(service.submit(current, { financialRecordId: "b".repeat(24), reason: "Refund" }), FinancialReversalRequestError);
  current = { ...current, role: "coordinator" } as IUserDocument;
  await service.decide(current, "request", { decision: "rejected", note: "Reason" });
  current = { ...current, role: "advisor", inAdvisingSystem: false } as IUserDocument;
  await assert.rejects(service.submit(current, { financialRecordId: "b".repeat(24), reason: "Refund" }), FinancialReversalRequestError);
  current = { ...current, role: "advisingStudent", accountStatus: "inactive" } as IUserDocument;
  await assert.rejects(service.submit(current, { financialRecordId: "b".repeat(24), reason: "Refund" }), FinancialReversalRequestError);
  assert.deepEqual(calls, ["submit", "decide"]);
});
