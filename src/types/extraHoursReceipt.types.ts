import type { ApprovedExtraHours } from "./studentExtraHours.types";
import type { Installment } from "./extraHoursPayment.types";

export interface ExtraHoursReceipt {
  kind: "paid" | "deferred";
  requestId: string;
  studentId: string;
  academicYear: string;
  season: string | null;
  courses: ApprovedExtraHours["courses"];
  amount: number;
  reference: string;
  method: "wallet" | "gateway" | "installment";
  confirmedAt: string;
  installment: Installment | null;
}
