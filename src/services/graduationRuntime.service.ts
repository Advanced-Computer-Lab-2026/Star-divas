import "server-only";
import { MongoGraduationRepository } from "@/repositories/graduation.repository";
import { GraduationService } from "./graduation.service";
export const graduationService = new GraduationService(new MongoGraduationRepository());
