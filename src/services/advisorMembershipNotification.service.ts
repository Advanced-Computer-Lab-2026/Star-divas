import "server-only";
import { findAdvisorMembershipNotifications } from "@/repositories/advisorMembershipNotification.repository";
import { AdvisorError } from "@/services/advisor.errors";

export async function listAdvisorMembershipNotifications(actor: { id: string; role: string }) {
  if (actor.role !== "advisor") throw new AdvisorError("Only advisors can view their membership notifications", 403);
  return findAdvisorMembershipNotifications(actor.id);
}
