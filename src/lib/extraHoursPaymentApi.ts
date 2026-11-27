import { NextResponse } from "next/server";
import { z } from "zod";
import { DatabaseConfigurationError, DatabaseConnectionError } from "@/lib/db";
import { isSameOriginMutation } from "@/lib/sameOrigin";
import { ExtraHoursPaymentError } from "@/services/extraHoursPayment.errors";
import type { ExtraHoursPaymentService } from "@/services/extraHoursPayment.service";
import type { PaymentActor, PaymobTransaction } from "@/types/extraHoursPayment.types";
import { extraHoursPaymentParamsSchema, extraHoursPaySchema, extraHoursRetrySchema, installmentConfirmSchema, extraHoursReceiptQuerySchema } from "@/validators/extraHoursPayment.validator";
import { createExtraHoursReceiptPdf } from "@/utils/extraHoursReceiptPdf.utils";
const headers = { "Cache-Control": "private, no-store", Vary: "Cookie" };
const failure = (error: string, status: number) => NextResponse.json({ error }, { status, headers });
export function createExtraHoursReceiptHandler(getActor: (request: Request) => Promise<PaymentActor | null>, service: ExtraHoursPaymentService) {
  return async (request: Request, context: { params: Promise<{ id: string }> }) => {
    try {
      const actor = await getActor(request);
      if (!actor) throw new ExtraHoursPaymentError("authentication", "Sign in to view your receipt.");
      const { id } = extraHoursPaymentParamsSchema.parse(await context.params);
      const query = new URL(request.url).searchParams;
      if ([...query.keys()].some(key => query.getAll(key).length !== 1)) return failure("Repeated query parameters are not supported.", 400);
      const { format } = extraHoursReceiptQuerySchema.parse(Object.fromEntries(query));
      const data = await service.receipt(actor, id);
      if (format === "json") return NextResponse.json({ success: true, data }, { headers });
      const bytes = await createExtraHoursReceiptPdf(data);
      return new Response(Buffer.from(bytes), { headers: { ...headers, "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="extra-hours-${data.kind === "paid" ? "receipt" : "confirmation"}-${id}.pdf"`,
        "X-Content-Type-Options": "nosniff" } });
    } catch (error) { return errorResponse(error); }
  };
}
function errorResponse(error: unknown) {
  if (error instanceof z.ZodError) return NextResponse.json({ error: "Invalid payment request.", details: z.flattenError(error) }, { status: 400, headers });
  if (error instanceof ExtraHoursPaymentError) {
    const statuses = { authentication: 401, access: 403, notFound: 404, conflict: 409, funds: 422, unavailable: 503, signature: 403 };
    return failure(error.message, statuses[error.code]);
  }
  if (error instanceof DatabaseConfigurationError || error instanceof DatabaseConnectionError) return failure("Payment storage is unavailable. Please try again.", 503);
  // No raw payloads, provider replies or secrets in diagnostics.
  console.error("Extra-hours payment failed unexpectedly.");
  return failure("Internal server error", 500);
}
export function createExtraHoursPaymentHandler(getActor: (request: Request) => Promise<PaymentActor | null>, service: ExtraHoursPaymentService) {
  return async (request: Request, context: { params: Promise<{ id: string }> }) => {
    try {
      const actor = await getActor(request);
      if (!actor) throw new ExtraHoursPaymentError("authentication", "Sign in to pay for extra hours.");
      if (!isSameOriginMutation(request)) return failure("Invalid request origin.", 403);
      if (new URL(request.url).search) return failure("Query parameters are not supported.", 400);
      const { id } = extraHoursPaymentParamsSchema.parse(await context.params);
      let body: unknown;
      try { body = await request.json(); } catch { return failure("Invalid JSON body.", 400); }
      const input = extraHoursPaySchema.parse(body);
      const data = input.method === "wallet" ? await service.wallet(actor, id, input.expectedVersion) :
        await service.checkout(actor, id, input.expectedVersion, input.phone);
      return NextResponse.json({ success: true, data }, { headers });
    } catch (error) { return errorResponse(error); }
  };
}
export function createPaymobCallbackHandler(service: ExtraHoursPaymentService, verify: (body: unknown, signature: string) => PaymobTransaction) {
  return async (request: Request) => {
    try {
      const query = new URL(request.url).searchParams;
      if (query.getAll("hmac").length !== 1 || [...query.keys()].some(key => key !== "hmac")) return failure("Invalid callback query.", 400);
      const raw = await request.text();
      if (raw.length > 100000) return failure("Callback is too large.", 400);
      let body: unknown;
      try { body = JSON.parse(raw); } catch { return failure("Invalid JSON body.", 400); }
      const verified = verify(body, query.get("hmac")!);
      const data = await service.processVerifiedTransaction(verified);
      return NextResponse.json({ success: true, data }, { headers });
    } catch (error) { return errorResponse(error); }
  };
}
export function createExtraHoursRetryHandler(getActor: (request: Request) => Promise<PaymentActor | null>, service: ExtraHoursPaymentService) {
  return async (request: Request, context: { params: Promise<{ id: string }> }) => {
    try {
      const actor = await getActor(request);
      if (!actor) throw new ExtraHoursPaymentError("authentication", "Sign in to retry your payment.");
      if (!isSameOriginMutation(request)) return failure("Invalid request origin.", 403);
      if (new URL(request.url).search) return failure("Query parameters are not supported.", 400);
      const { id } = extraHoursPaymentParamsSchema.parse(await context.params);
      let body: unknown;
      try { body = await request.json(); } catch { return failure("Invalid JSON body.", 400); }
      const data = await service.retry(actor, id, extraHoursRetrySchema.parse(body));
      return NextResponse.json({ success: true, data }, { headers });
    } catch (error) { return errorResponse(error); }
  };
}
export function createExtraHoursInstallmentHandler(getActor: (request: Request) => Promise<PaymentActor | null>, service: ExtraHoursPaymentService) {
  return async (request: Request, context: { params: Promise<{ id: string }> }) => {
    try {
      const actor = await getActor(request);
      if (!actor) throw new ExtraHoursPaymentError("authentication", "Sign in to confirm your next installment.");
      if (new URL(request.url).search) return failure("Query parameters are not supported.", 400);
      const { id } = extraHoursPaymentParamsSchema.parse(await context.params);
      if (request.method === "GET") return NextResponse.json({ success: true, data: await service.installmentPreview(actor, id) }, { headers });
      if (!isSameOriginMutation(request)) return failure("Invalid request origin.", 403);
      let body: unknown;
      try { body = await request.json(); } catch { return failure("Invalid JSON body.", 400); }
      const data = await service.confirmInstallment(actor, id, installmentConfirmSchema.parse(body));
      return NextResponse.json({ success: true, data }, { headers });
    } catch (error) { return errorResponse(error); }
  };
}
