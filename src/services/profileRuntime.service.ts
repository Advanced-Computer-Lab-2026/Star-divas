import "server-only";
import { profileRepository } from "@/repositories/profile.repository";
import { ScheduleRepository } from "@/repositories/schedule.repository";
import { ProfileService } from "@/services/profile.service";

export const profileService = new ProfileService(profileRepository, new ScheduleRepository());
