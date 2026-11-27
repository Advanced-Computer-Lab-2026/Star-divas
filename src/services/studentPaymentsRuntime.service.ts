import "server-only";
import { studentPaymentsRepository } from "@/repositories/studentPayments.repository";
import { StudentPaymentsService } from "./studentPayments.service";
export const studentPaymentsService = new StudentPaymentsService(studentPaymentsRepository);
