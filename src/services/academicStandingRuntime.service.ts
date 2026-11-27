import "server-only";
import { getAuthenticatedActor } from "@/lib/auth";
import { mailerConfigured, sendSmtpEmail } from "@/lib/mailer";
import { academicStandingRepository } from "@/repositories/academicStanding.repository";
import { AcademicStandingService } from "@/services/academicStanding.service";
import type { StandingActor } from "@/types/academicStanding.types";

export const academicStandingService = new AcademicStandingService(academicStandingRepository, {
  configured: mailerConfigured,
  send: (input) => sendSmtpEmail(input),
});

/** Resolves staff only from the signed session cookie. */
export async function getStandingActor(request: Request): Promise<StandingActor | null> {
  const actor = await getAuthenticatedActor(request);
  return actor ? {
    userId: String(actor._id), fullName: actor.fullName, role: actor.role,
    accountStatus: actor.accountStatus, inAdvisingSystem: actor.inAdvisingSystem,
  } : null;
}
