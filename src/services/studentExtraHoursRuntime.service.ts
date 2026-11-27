import "server-only";
import { studentExtraHoursRepository } from "@/repositories/studentExtraHours.repository";
import { StudentExtraHoursService } from "./studentExtraHours.service";
import { ExtraHoursChoiceService } from "./extraHoursChoice.service";
export const studentExtraHoursService = new StudentExtraHoursService(studentExtraHoursRepository);
export const extraHoursChoiceService = new ExtraHoursChoiceService(studentExtraHoursRepository);
