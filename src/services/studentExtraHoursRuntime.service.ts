import "server-only";
import { studentExtraHoursRepository } from "@/repositories/studentExtraHours.repository";
import { StudentExtraHoursService } from "./studentExtraHours.service";
export const studentExtraHoursService = new StudentExtraHoursService(studentExtraHoursRepository);
