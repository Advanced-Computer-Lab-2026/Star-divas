import assert from "node:assert/strict";
import { test } from "node:test";
import { createAdvisingChatHandlers } from "@/lib/advisingChatApi";
import { AdvisingChatError, AdvisingChatService } from "@/services/advisingChat.service";
import type {
  ChatAccount, ChatAssignment, ChatRepositoryPort, ChatStore, ChatStoredMessage, ChatTermRecord,
} from "@/types/advisingChat.types";

const current = "117700000000000000000001";
const past = "117700000000000000000002";
const upcoming = "117700000000000000000003";
const studentId = "64-77001";
const firstEpisode = "2026-09-01T00:00:00.000Z";
const secondEpisode = "2026-12-05T00:00:00.000Z";
const oldestTerm = { id: past, academicYear: "2025/2026", season: "Spring", start: "2026-02-01", end: "2026-06-30" } as const;
const activeTerm = { id: current, academicYear: "2026/2027", season: "Winter", start: "2026-12-05", end: "2026-12-05" } as const;
const futureTerm = { id: upcoming, academicYear: "2026/2027", season: "Spring", start: "2027-02-01", end: "2027-06-30" } as const;

const alice: ChatAccount = {
  id: "alice", studentId, name: "Alice", role: "advisingStudent", accountStatus: "active", advisorId: "adam",
  assignments: [{ advisorId: "adam", assignedAt: firstEpisode, unassignedAt: null }],
};
const brad: ChatAccount = { ...alice, id: "brad", name: "Brad", studentId: "64-77002" };
const adam: ChatAccount = { id: "adam", name: "Adam", role: "advisor", accountStatus: "active", inAdvisingSystem: true };
const eve: ChatAccount = { ...adam, id: "eve", name: "Eve" };
const carol: ChatAccount = { id: "carol", name: "Carol", role: "coordinator", accountStatus: "active" };

function fixture(terms: ChatTermRecord[] = [oldestTerm, futureTerm, activeTerm]) {
  const accounts = new Map([alice, brad, adam, eve, carol].map((account) => [account.id, structuredClone(account)]));
  const messages: Array<ChatStoredMessage & { studentUserId: string; termId: string; assignment: ChatAssignment }> = [];
  let onPrepare = () => {};
  const store: ChatStore = {
    findAccount: async (id) => accounts.get(id) ?? null,
    findStudent: async (id) => [...accounts.values()].find((account) => account.studentId === id) ?? null,
    listTerms: async () => terms,
    listMessages: async (scope, { before, after, limit }) => {
      const thread = messages.filter((row) =>
        row.studentUserId === scope.studentUserId && row.termId === scope.termId
        && (!scope.assignment || row.assignment.advisorId === scope.assignment.advisorId
          && row.assignment.assignedAt === scope.assignment.assignedAt));
      const anchor = (before || after) && thread.findIndex(({ id }) => id === (before ?? after));
      if (anchor === -1) return null;
      const eligible = after ? thread.slice(Number(anchor) + 1) : before ? thread.slice(0, Number(anchor)) : thread;
      const page = after ? eligible.slice(0, limit) : eligible.slice(-limit);
      return {
        messages: page.map(({ id, senderId, senderName, senderRole, text, createdAt }) =>
          ({ id, senderId, senderName, senderRole, text, createdAt })),
        hasNewer: !!after && eligible.length > limit,
        olderCursor: !after && eligible.length > limit ? page[0].id : null,
      };
    },
    insertMessage: async ({ sender, studentUserId, termId, assignment, text }) => {
      const message: ChatStoredMessage = {
        id: (messages.length + 1).toString(16).padStart(24, "0"), senderId: sender.id,
        senderRole: sender.role, senderName: sender.name, text, createdAt: "2026-12-05T08:30:00.000Z",
      };
      messages.push({ ...message, studentUserId, termId, assignment });
      return message;
    },
  };
  const repo: ChatRepositoryPort = {
    snapshot: async (operation) => operation(store),
    preparePublication: async () => onPrepare(),
  };
  // Cairo has just entered the active term while UTC is still on the previous date.
  const service = new AdvisingChatService(repo, () => new Date("2026-12-04T22:30:00Z"));
  const read = (actor = alice, termId = current) => service.read(actor, studentId, { termId, limit: 30 });
  const send = async (actor: ChatAccount, text: string) => {
    const { assignmentToken } = await read(actor);
    assert.ok(assignmentToken);
    return service.send(actor, studentId, { termId: current, text, assignmentToken });
  };
  function reassign(advisorId: string, assignedAt = secondEpisode) {
    const student = accounts.get(alice.id)!;
    student.assignments?.forEach((assignment) => assignment.unassignedAt ??= assignedAt);
    student.assignments?.push({ advisorId, assignedAt, unassignedAt: null });
    student.advisorId = advisorId;
  }
  return { service, messages, accounts, read, send, reassign, onPrepare: (fn: () => void) => { onPrepare = fn; } };
}

function rejectKind(kind: AdvisingChatError["kind"]) {
  return (error: unknown) => error instanceof AdvisingChatError && error.kind === kind;
}

test("chat rechecks active self, membership and assignment; coordinator can only audit", async () => {
  const { service, read, send, accounts } = fixture();
  await send(adam, "Schedule question");
  for (const actor of [brad, eve, { ...alice, role: "normalStudent" }, { ...carol, role: "administrator" }] as ChatAccount[]) {
    await assert.rejects(read(actor), rejectKind("access"));
  }
  const audit = await read(carol);
  assert.equal(audit.writeState, "audit");
  assert.equal(audit.assignmentToken, null);
  assert.equal(audit.messages[0].text, "Schedule question");
  assert.equal(audit.messages[0].isOwn, false);
  assert.equal("senderId" in audit.messages[0], false);
  const token = (await read()).assignmentToken!;
  await assert.rejects(service.send(carol, studentId, { termId: current, text: "No writes", assignmentToken: token }), rejectKind("access"));
  accounts.get(adam.id)!.inAdvisingSystem = false;
  await assert.rejects(read(adam), rejectKind("access"));
  assert.equal((await read()).writeState, "noAdvisor");
  assert.equal((await read()).messages[0].text, "Schedule question");
  await assert.rejects(service.send(alice, studentId, { termId: current, text: "No advisor", assignmentToken: token }), rejectKind("conflict"));
  accounts.get(alice.id)!.accountStatus = "inactive";
  await assert.rejects(read(), rejectKind("access"));
  await assert.rejects(read(carol), rejectKind("notFound"));
});

test("reassignment isolates episodes, even if the original advisor returns", async () => {
  const { service, read, send, reassign } = fixture();
  const original = await send(alice, "For Adam only");
  assert.equal(original.isOwn, true);
  assert.equal((await read(adam)).messages[0].isOwn, false);
  const oldToken = (await read()).assignmentToken!;
  reassign(eve.id);
  await assert.rejects(read(adam), rejectKind("access"));
  assert.deepEqual((await read(eve)).messages, []);
  await assert.rejects(service.read(eve, studentId, { termId: current, after: original.id, limit: 30 }), rejectKind("conflict"));
  await assert.rejects(service.send(alice, studentId, { termId: current, text: "Old draft", assignmentToken: oldToken }), rejectKind("conflict"));
  await send(eve, "For this assignment");
  for (const viewer of [alice, carol]) {
    assert.deepEqual((await read(viewer)).messages.map(({ text }) => text), ["For Adam only", "For this assignment"]);
  }
  reassign(adam.id, "2026-12-05T13:00:00.000Z");
  assert.deepEqual((await read(adam)).messages, []);
});

test("send checks the assignment again after publication preparation", async () => {
  const { service, read, reassign, onPrepare, messages } = fixture();
  const assignmentToken = (await read()).assignmentToken!;
  onPrepare(() => reassign(eve.id));
  await assert.rejects(service.send(alice, studentId, { termId: current, text: "Still for Adam", assignmentToken }), rejectKind("conflict"));
  assert.equal(messages.length, 0);
});

test("chat defaults to the Cairo-current term and isolates other terms without blocking advance advising", async () => {
  const { service, read, messages, send } = fixture();
  const latest = await service.read(alice, studentId, { limit: 30 });
  assert.equal(latest.termId, current);
  await send(alice, "Current term conversation");
  for (const termId of [past, upcoming]) {
    const term = await read(alice, termId);
    assert.equal(term.writeState, "open");
    assert.ok(term.assignmentToken);
    assert.deepEqual(term.messages, []);
    await assert.rejects(service.send(alice, studentId, {
      termId, assignmentToken: latest.assignmentToken!, text: "Can't send",
    }), rejectKind("conflict"));
    await service.send(alice, studentId, { termId, assignmentToken: term.assignmentToken, text: "Term-specific message" });
    assert.equal((await read(alice, termId)).messages.length, 1);
  }
  assert.equal((await read(alice, current)).messages.length, 1);
  assert.equal(messages.length, 3);
  await assert.rejects(read(alice, "ff7700000000000000000000"), rejectKind("notFound"));
  const empty = await fixture([]).service.read(alice, studentId, { limit: 30 });
  assert.equal(empty.writeState, "noTerm");
  assert.equal(empty.termId, null);
  assert.equal((await fixture([futureTerm, oldestTerm]).service.read(alice, studentId, { limit: 30 })).termId, upcoming);
});

test("chat HTTP validates signed-actor boundary inputs, origin and pagination bounds", async () => {
  const { service, read } = fixture();
  const ctx = { params: Promise.resolve({ studentId }) };
  const endpoint = `https://advising.example/api/advising/students/${studentId}/messages`;
  const get = (suffix = "") => new Request(`${endpoint}${suffix}`);
  const post = (body: object, origin = "https://advising.example") => new Request(endpoint, { method: "POST",
    headers: { origin, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  assert.equal((await createAdvisingChatHandlers(async () => null, service).GET(get(), ctx)).status, 401);
  const handlers = createAdvisingChatHandlers(async () => alice, service);
  for (const invalid of ["?limit=31", "?limit=0", "?limit=2&limit=1", "?termId=not-a-term", "?studentId=64-77002",
    "?after=117700000000000000000003", `?termId=${current}&before=${current}&after=${past}`]) {
    assert.equal((await handlers.GET(get(invalid), ctx)).status, 400, invalid);
  }
  const payload = { termId: current, text: "  <strong>Plain text</strong>  ", assignmentToken: (await read()).assignmentToken };
  for (const body of [{ ...payload, advisorId: eve.id }, { ...payload, text: " ".repeat(100) },
    { ...payload, text: "a".repeat(2001) }, { termId: current, text: "Missing context" }]) {
    assert.equal((await handlers.POST(post(body), ctx)).status, 400);
  }
  assert.equal((await handlers.POST(post(payload, "https://other.example"), ctx)).status, 403);
  const sent = await handlers.POST(post(payload), ctx);
  assert.equal(sent.status, 201);
  assert.equal(sent.headers.get("cache-control"), "private, no-store");
  assert.equal((await sent.json()).data.text, "<strong>Plain text</strong>");
});
