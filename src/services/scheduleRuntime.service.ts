/**
 * File overview: Composes the production Student Schedule service with its
 * MongoDB repository while keeping route handlers free of persistence imports.
 */
import "server-only";
import { scheduleRepository } from "@/repositories/schedule.repository";
import { ScheduleService } from "@/services/schedule.service";

export const scheduleService = new ScheduleService(scheduleRepository);
