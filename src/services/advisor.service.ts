import { advisorRepository, type AdvisorRepositoryPort } from "@/repositories/advisor.repository";
import { advisorDemoRepository } from "@/repositories/advisor-demo.repository";
import { advisorEmailConfigured, sendAdvisorMembershipEmail } from "@/lib/advisor-email";
import { AdvisorError, isRemovedAdvisor, REMOVED_ADVISOR_MESSAGE } from "@/services/advisor.errors";
import type { AdvisorActor } from "@/types/advisor.types";
import type { AdvisingStudentQuery } from "@/validators/advisor.validator";
import type { AdvisingStudentDetails, AdvisingStudentPage, AdvisingStudentSummary } from "@/types/advisor.types";
import { deriveStudentWorkflow } from "@/services/student-workflow";

export function requireAdvisorRole(actor: AdvisorActor, coordinatorOnly = false) {
  if (actor.role === "coordinator") return;
  if (actor.role === "advisor" && !coordinatorOnly) {
    if (isRemovedAdvisor(actor)) throw new AdvisorError(REMOVED_ADVISOR_MESSAGE, 403);
    return;
  }
  throw new AdvisorError("You do not have access to this action", 403);
}

/** Read-only student details are also open to administrators. */
export function requireAdvisingReader(actor: AdvisorActor) {
  if (actor.role === "administrator") return;
  requireAdvisorRole(actor);
}

export class AdvisorService {
  constructor(private readonly repository: AdvisorRepositoryPort = advisorRepository, private readonly localDemo = false) {}

  async localWorkspaceActor(role: AdvisorActor["role"]): Promise<AdvisorActor> {
    const user = await this.repository.findWorkspaceUser(role);
    if (!user) throw new AdvisorError(`No active ${role === "advisor" ? "in-system advisor" : "coordinator"} exists in the database`, 409);
    return { _id: String(user._id), fullName: user.fullName, email: user.email, role, ...(role === "advisor" ? { inAdvisingSystem: true } : {}) };
  }

  async options(actor: AdvisorActor) {
    requireAdvisingReader(actor);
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
    let effectiveQuery = query;
    if (!query.term && (query.scheduleStatus || query.pendingRequestType)) {
      const current = await this.repository.currentTerm?.();
      if (!current) throw new AdvisorError("No current academic term is configured. Choose an academic term to filter schedules or requests.", 409);
      effectiveQuery = { ...query, term: String(current._id) };
    }
    const result = await this.repository.listAdvisingStudents(effectiveQuery) as AdvisingStudentPage;
    return { ...result, students: await this.withWorkflow(result.students, effectiveQuery.term) };
  }

  async student(actor: AdvisorActor, studentId: string, termId?: string) {
    requireAdvisingReader(actor);
    const student = await this.repository.findStudent(studentId);
    if (!student) throw new AdvisorError("Advising student not found", 404);
    const details = (await this.withWorkflow([student as AdvisingStudentDetails], termId))[0];
    if (!this.repository.studentWorkflowHistory) return details;
    const snapshots = await this.repository.studentWorkflowHistory(studentId, termId);
    return { ...details, termHistory: snapshots.map(snapshot => {
      const workflow = deriveStudentWorkflow(snapshot);
      return { academicTerm: snapshot.academicTerm ?? null,
        scheduleStatus: snapshot.schedule?.status ?? null, workflowStatus: workflow.status,
        blockingStep: workflow.blockingStep, pendingRequestTypes: snapshot.pendingRequestTypes ?? [],
        workflowUpdatedAt: workflow.updatedAt?.toISOString() ?? null };
    }) };
  }

  private async withWorkflow<T extends AdvisingStudentSummary>(students: T[], termId?: string): Promise<T[]> {
    if (!this.repository.workflowSnapshots || !students.length) return students;
    const snapshots = await this.repository.workflowSnapshots(students.map(student => student.studentId), termId);
    return students.map(student => {
      const snapshot = snapshots.get(student.studentId);
      if (!snapshot) return student;
      const workflow = deriveStudentWorkflow(snapshot);
      return { ...student, workflowStatus: workflow.status, blockingStep: workflow.blockingStep,
        academicTerm: snapshot.academicTerm ?? null, scheduleStatus: snapshot.schedule?.status ?? null,
        pendingRequestTypes: snapshot.pendingRequestTypes ?? [],
        workflowUpdatedAt: workflow.updatedAt?.toISOString() ?? student.workflowUpdatedAt ?? null };
    });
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
