import { verifyPaymobCallback } from "@/lib/paymobClient";
import { createPaymobCallbackHandler } from "@/lib/extraHoursPaymentApi";
import { extraHoursPaymentService } from "@/services/extraHoursPaymentRuntime.service";
export const POST = createPaymobCallbackHandler(extraHoursPaymentService, verifyPaymobCallback);
