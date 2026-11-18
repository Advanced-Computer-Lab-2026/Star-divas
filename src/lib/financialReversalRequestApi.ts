import { NextResponse } from "next/server";
import { FinancialReversalRequestError } from "@/services/financialReversalRequest.errors";
import {
  ExtraHoursFinancialReversalConflictError, ExtraHoursFinancialReversalDataError, ExtraHoursFinancialReversalNotFoundError,
} from "@/services/extraHoursFinancialReversal.errors";

export const reversalResponseHeaders = { "Cache-Control": "private, no-store", Vary: "Cookie" };
export function reversalRequestFailure(error: unknown) {
  let status = 500;
  let message = "Unable to process the reversal request. Please try again.";
  if (error instanceof FinancialReversalRequestError) { status = error.status; message = error.message; }
  if (error instanceof ExtraHoursFinancialReversalConflictError) { status = 409; message = error.message; }
  if (error instanceof ExtraHoursFinancialReversalNotFoundError) { status = 404; message = error.message; }
  if (error instanceof ExtraHoursFinancialReversalDataError) { status = 503; message = error.message; }
  if (status === 500) console.error("Financial reversal request failed", error);
  return NextResponse.json({ error: message }, { status, headers: reversalResponseHeaders });
}
