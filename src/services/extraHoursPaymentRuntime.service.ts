import "server-only";
import { extraHoursPaymentRepository } from "@/repositories/extraHoursPayment.repository";
import { PaymobClient } from "@/lib/paymobClient";
import { ExtraHoursPaymentService } from "./extraHoursPayment.service";
export const extraHoursPaymentService = new ExtraHoursPaymentService(extraHoursPaymentRepository, new PaymobClient());
