import { createAcademicStandingHandlers } from "@/lib/academicStandingApi";
import { academicStandingService, getStandingActor } from "@/services/academicStandingRuntime.service";

export const runtime = "nodejs";

/** Requirement 118: GET lists recorded semesters; POST (Coordinator) records one and may send the probation warning. */
export const { GET, POST } = createAcademicStandingHandlers(getStandingActor, academicStandingService);
