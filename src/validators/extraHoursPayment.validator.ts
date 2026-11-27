import { z } from "zod";
import { approvedExtraHoursSchema } from "./studentExtraHours.validator";
import { EXTRA_HOURS_DOCUMENT_FORMATS, EXTRA_HOURS_PAID_METHODS } from "@/constants/extraHoursReceipt";
const id = z.string().regex(/^[a-f0-9]{24}$/i);
export const extraHoursReceiptQuerySchema = z.object({ format: z.enum(EXTRA_HOURS_DOCUMENT_FORMATS).default("json") }).strict();
export const paidReceiptRecordSchema = z.object({ reference: z.string().min(1).max(200), amount: z.number().positive(),
  method: z.enum(EXTRA_HOURS_PAID_METHODS), status: z.literal("paid"), requestId: id, studentId: z.string().min(1),
  term: id, currency: z.literal("EGP"), recordType: z.literal("payment"), confirmedAt: z.iso.datetime(),
}).strict();
export const extraHoursPaymentParamsSchema = z.object({ id }).strict();
export const extraHoursRetrySchema = z.object({ expectedVersion: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER - 1),
  attemptId: id, phone: z.string().regex(/^\+?[0-9]{10,15}$/, "Enter a valid billing phone number.") }).strict();
export const installmentConfirmSchema = z.object({
  expectedVersion: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER - 1), installmentId: id,
  installmentVersion: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER - 1),
}).strict();
export const installmentSchema = z.object({ id, label: z.string().trim().min(1).max(160), dueAt: z.iso.datetime(),
  version: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER - 1) }).strict();
export const deferredRecordSchema = z.object({ requestId: id, studentId: z.string(), term: id, status: z.literal("deferred"),
  method: z.literal("installment"), recordType: z.literal("deferredCharge"), currency: z.literal("EGP"),
  reference: z.string().min(1), amount: z.number().positive(), installment: installmentSchema, confirmedAt: z.iso.datetime(),
}).strict();
export const extraHoursPaySchema = z.discriminatedUnion("method", [
  z.object({ method: z.literal("wallet"), expectedVersion: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER - 1) }).strict(),
  z.object({ method: z.literal("gateway"), expectedVersion: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER - 1),
    phone: z.string().regex(/^\+?[0-9]{10,15}$/, "Enter a valid billing phone number.") }).strict(),
]);
export const storedPaymentRequestSchema = approvedExtraHoursSchema.safeExtend({
  studentId: z.string(), term: id, coordinatorDecision: z.string(),
  financialRecordId: id.nullable(), reversedAt: z.unknown(), gatewayAttemptId: id.nullable(),
});
const numberId = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
export const paymobIntentionResponseSchema = z.object({ intention_order_id: numberId, client_secret: z.string().min(1) });
export const paymobCallbackSchema = z.object({ type: z.literal("TRANSACTION"), obj: z.object({
  id: numberId, order: z.object({ id: numberId }).passthrough(), amount_cents: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  currency: z.string(), integration_id: numberId, created_at: z.string().min(1), owner: numberId,
  success: z.boolean(), pending: z.boolean(), is_auth: z.boolean(), is_capture: z.boolean(), is_refunded: z.boolean(),
  is_voided: z.boolean(), is_standalone_payment: z.boolean(), error_occured: z.boolean(), has_parent_transaction: z.boolean(), is_3d_secure: z.boolean(),
  source_data: z.object({ pan: z.string(), sub_type: z.string(), type: z.string() }).passthrough(),
}).passthrough() }).passthrough();
