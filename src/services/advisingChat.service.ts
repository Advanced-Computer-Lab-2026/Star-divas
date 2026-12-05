import { createHash } from "node:crypto";
import type {
  ChatAccount, ChatActor, ChatAssignment, ChatPageInput, ChatRepositoryPort,
  ChatSendInput, ChatStore, ChatStoredMessage, ChatTermOption, ChatThread, ChatViewRole,
} from "@/types/advisingChat.types";
import { getUniversityDate } from "@/utils/schedule.utils";

export class AdvisingChatError extends Error {
  constructor(readonly kind: "access" | "notFound" | "conflict", message: string) {
    super(message);
  }
}

const isChatRole = (role: string): role is ChatViewRole =>
  role === "advisingStudent" || role === "advisor" || role === "coordinator";
const deny = () => new AdvisingChatError("access", "You do not have access to this conversation.");
const conflict = () => new AdvisingChatError("conflict", "The conversation has changed. Check the recipient and try again.");

export class AdvisingChatService {
  constructor(private readonly repository: ChatRepositoryPort, private readonly clock = () => new Date()) {}

  private async authorize(store: ChatStore, actor: ChatActor, studentId: string) {
    if (actor.accountStatus !== "active" || !isChatRole(actor.role)
      || (actor.role === "advisingStudent" && actor.studentId !== studentId)) throw deny();

    const viewer = await store.findAccount(actor.id);
    if (!viewer || viewer.role !== actor.role || viewer.accountStatus !== "active"
      || (viewer.role === "advisor" && viewer.inAdvisingSystem !== true)
      || (viewer.role === "advisingStudent" && viewer.studentId !== studentId)) throw deny();

    const student = await store.findStudent(studentId);
    if (viewer.role === "advisor" && student?.advisorId !== viewer.id) throw deny();
    if (!student || student.role !== "advisingStudent" || student.accountStatus !== "active") {
      if (viewer.role !== "coordinator") throw deny();
      throw new AdvisingChatError("notFound", "Active advising student not found.");
    }
    if (viewer.role === "advisingStudent" && viewer.id !== student.id) throw deny();

    const advisor = student.advisorId
      ? viewer.role === "advisor" ? viewer : await store.findAccount(student.advisorId)
      : null;
    const activeAdvisor = advisor?.role === "advisor" && advisor.accountStatus === "active" && advisor.inAdvisingSystem === true
      ? advisor : null;
    const openAssignment = activeAdvisor && student.assignments?.filter(({ advisorId, unassignedAt }) =>
      advisorId === activeAdvisor.id && unassignedAt === null).map(({ assignedAt }) => assignedAt).sort().at(-1);
    // Older accounts may have a current assignment but no recorded history.
    // Once reassigned, the new episode has an explicit start time (even if the advisor returns).
    const assignment: ChatAssignment | null = activeAdvisor
      ? { advisorId: activeAdvisor.id, assignedAt: openAssignment || null } : null;

    return { viewer: viewer as ChatAccount & { role: ChatViewRole }, student, advisor: activeAdvisor, assignment };
  }

  async inspectStudent(actor: ChatActor, studentId: string) {
    return this.repository.snapshot(async (store) => (await this.authorize(store, actor, studentId)).student.name);
  }

  private async selectTerm(store: ChatStore, termId?: string) {
    const today = getUniversityDate(this.clock());
    const options = (await store.listTerms()).sort((a, b) => b.start.localeCompare(a.start) || a.id.localeCompare(b.id));
    const terms: ChatTermOption[] = options.map(({ id, academicYear, season, start, end }) => ({
      id, academicYear, season, state: start > today ? "upcoming" : end < today ? "past" : "current",
    }));
    const selected = termId ? terms.find((term) => term.id === termId) :
      terms.find(({ state }) => state === "current") ?? terms.findLast(({ state }) => state === "upcoming") ?? terms[0];
    if (termId && !selected) throw new AdvisingChatError("notFound", "Academic term not found.");
    return { terms, selected };
  }

  private assignmentToken(student: ChatAccount, termId: string, assignment: ChatAssignment) {
    // An opaque stale-composer guard, not an authorization credential.
    return createHash("sha256").update(JSON.stringify([student.id, termId, assignment.advisorId, assignment.assignedAt])).digest("hex");
  }

  private project({ senderId, ...message }: ChatStoredMessage, viewer: ChatAccount) {
    return { ...message, isOwn: senderId === viewer.id };
  }

  async read(actor: ChatActor, studentId: string, input: ChatPageInput): Promise<ChatThread> {
    return this.repository.snapshot(async (store) => {
      const { student, viewer, advisor, assignment } = await this.authorize(store, actor, studentId);
      const { terms, selected } = await this.selectTerm(store, input.termId);
      const writeState = viewer.role === "coordinator" ? "audit" : !selected ? "noTerm" : !assignment ? "noAdvisor" : "open";
      const page = selected && await store.listMessages({
        studentUserId: student.id, termId: selected.id,
        ...(viewer.role === "advisor" && assignment ? { assignment } : {}),
      }, input);
      if (selected && !page) throw conflict();
      return {
        role: viewer.role, terms, termId: selected?.id ?? null,
        advisorName: advisor?.name ?? null, writeState,
        assignmentToken: selected && assignment && writeState === "open" ? this.assignmentToken(student, selected.id, assignment) : null,
        messages: page ? page.messages.map((message) => this.project(message, viewer)) : [],
        olderCursor: page ? page.olderCursor : null, hasNewer: page ? page.hasNewer : false,
      };
    });
  }

  async send(actor: ChatActor, studentId: string, input: ChatSendInput) {
    const authorizeSend = async (store: ChatStore) => {
      const { viewer, student, assignment } = await this.authorize(store, actor, studentId);
      if (viewer.role === "coordinator") throw new AdvisingChatError("access", "Coordinator access is read-only.");
      await this.selectTerm(store, input.termId);
      if (!assignment) throw new AdvisingChatError("conflict", "No active advisor is assigned.");
      if (this.assignmentToken(student, input.termId, assignment) !== input.assignmentToken) throw conflict();
      return { sender: { ...viewer, role: viewer.role }, student, assignment };
    };

    await this.repository.snapshot(authorizeSend);
    await this.repository.preparePublication();
    return this.repository.snapshot(async (store) => {
      const { sender, student, assignment } = await authorizeSend(store);
      const message = await store.insertMessage({ sender, assignment, studentUserId: student.id, termId: input.termId, text: input.text });
      if (!message) throw conflict();
      return this.project(message, sender);
    });
  }
}
