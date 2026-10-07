import { advisorRepository, type AdvisorRepositoryPort } from "@/repositories/advisor.repository";
import { advisorDemoRepository } from "@/repositories/advisor-demo.repository";
import { advisorEmailConfigured, sendAdvisorMembershipEmail } from "@/lib/advisor-email";
import { AdvisorError } from "@/services/advisor.errors";
import type { AdvisorActor } from "@/types/advisor.types";
import type { AdvisingStudentQuery } from "@/validators/advisor.validator";

export function requireAdvisorRole(actor: AdvisorActor, coordinatorOnly = false) {
  if (actor.role !== "coordinator" && (coordinatorOnly || actor.role !== "advisor")) {
    throw new AdvisorError("You do not have access to this action", 403);
  }
}

export class AdvisorService {
  constructor(private readonly repository: AdvisorRepositoryPort = advisorRepository, private readonly localDemo = false) {}

  async localWorkspaceActor(role: AdvisorActor["role"]): Promise<AdvisorActor> {
    const user = await this.repository.findWorkspaceUser(role);
    if (!user) throw new AdvisorError(`No active ${role === "advisor" ? "in-system advisor" : "coordinator"} exists in the database`, 409);
    return { _id: String(user._id), fullName: user.fullName, email: user.email, role };
  }

  async options(actor: AdvisorActor) {
    requireAdvisorRole(actor);
    const [advisors, terms] = await Promise.all([this.repository.listAdvisors(), this.repository.listTerms()]);
    return {
      actor, advisors, terms,
      emailConfigured: !this.localDemo && actor.role === "coordinator" && advisorEmailConfigured(),
      demoMode: this.localDemo,
    };
  }

  async lookup(actor: AdvisorActor, email: string) {
    requireAdvisorRole(actor, true);
    const advisor = await this.repository.findAdvisorByEmail(email);
    if (!advisor) throw new AdvisorError("No existing advisor has this GUC email", 404);
    return advisor;
  }

  async membership(actor: AdvisorActor, email: string, added: boolean) {
    requireAdvisorRole(actor, true);
    const result = await this.repository.setMembership(email, added, actor);
    if (!result) throw new AdvisorError("Membership update failed", 500);
    const emailStatus = this.localDemo ? "pending" : await this.deliverEmail(actor, result.emailId);
    return { ...result, emailStatus };
  }

  async assign(actor: AdvisorActor, studentId: string, advisorId: string) {
    requireAdvisorRole(actor, true);
    return this.repository.assignAdvisor(studentId, advisorId, actor);
  }

  async students(actor: AdvisorActor, query: AdvisingStudentQuery) {
    requireAdvisorRole(actor);
    return this.repository.listAdvisingStudents(query);
  }

  async student(actor: AdvisorActor, studentId: string) {
    requireAdvisorRole(actor);
    const student = await this.repository.findStudent(studentId);
    if (!student) throw new AdvisorError("Advising student not found", 404);
    return student;
  }

  async emails(actor: AdvisorActor) {
    requireAdvisorRole(actor, true);
    return this.repository.listEmails();
  }

  async deliverEmail(actor: AdvisorActor, id: string) {
    requireAdvisorRole(actor, true);
    if (this.localDemo) return "pending";
    const event = await this.repository.claimEmail(id);
    if (!event) return "unchanged";
    try {
      const providerId = await sendAdvisorMembershipEmail({
        id, recipientEmail: event.recipientEmail, recipientName: event.recipientName, added: event.added,
      });
      await this.repository.finishEmail(id, providerId, null);
      return "sent";
    } catch {
      // The mutation has committed; keep its durable email retryable.
      await this.repository.finishEmail(id, null, "Delivery failed; retry after checking provider configuration");
      return "pending";
    }
  }
}

export const advisorService = new AdvisorService();
export const advisorDemoService = new AdvisorService(advisorDemoRepository, true);
