import { NextResponse } from "next/server";
import { z } from "zod";
import { DatabaseConfigurationError, DatabaseConnectionError } from "@/lib/db";
import { StudentPaymentsError, type StudentPaymentsService } from "@/services/studentPayments.service";
import type { StudentPaymentsActor } from "@/types/studentPayments.types";
import { studentPaymentsQuerySchema } from "@/validators/studentPayments.validator";
const headers = { "Cache-Control": "private, no-store", Vary: "Cookie" };
export function createStudentPaymentsHandler(getActor: (request: Request) => Promise<StudentPaymentsActor | null>, service: StudentPaymentsService) {
  return async (request: Request) => {
    const failure = (error: string, status: number) => NextResponse.json({ error }, { status, headers });
    try {
      const actor = await getActor(request);
      if (!actor) throw new StudentPaymentsError("authentication", "Sign in to view your payment and charge history.");
      const params = new URL(request.url).searchParams;
      if ([...params.keys()].some(key => params.getAll(key).length !== 1)) return failure("Repeated query parameters are not supported.", 400);
      const data = await service.list(actor, studentPaymentsQuerySchema.parse(Object.fromEntries(params)));
      return NextResponse.json({ success: true, data }, { headers });
    } catch (error) {
      if (error instanceof z.ZodError) return NextResponse.json({ error: "Invalid payment-history request.", details: z.flattenError(error) }, { status: 400, headers });
      if (error instanceof StudentPaymentsError) return failure(error.message, { authentication: 401, access: 403, input: 400, unavailable: 503 }[error.code]);
      if (error instanceof DatabaseConfigurationError || error instanceof DatabaseConnectionError) return failure("Payment-history storage is unavailable. Try again.", 503);
      console.error("Student payment history failed unexpectedly.");
      return failure("Internal server error", 500);
    }
  };
}
