import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import mongoose, { Types } from "mongoose";
import { createSessionToken, SESSION_COOKIE_NAME } from "@/lib/session";
import type { ChatMessage, ChatStore, ChatThread } from "@/types/advisingChat.types";
import type { UserRole } from "@/constants/users";

const uri = process.env.ADVISING_CHAT_TEST_MONGODB_URI;

function gate() {
  let resolve!: () => void;
  const promise = new Promise<void>((complete) => { resolve = complete; });
  return { promise, resolve };
}

test("advising chat persists, authorizes real sessions, isolates episodes and pages tied timestamps", { skip: !uri, timeout: 30_000 }, async () => {
  const url = new URL(uri!);
  assert.equal(url.protocol, "mongodb:");
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.username, "");
  assert.equal(url.password, "");
  url.pathname = `/star_divas_chat_test_${randomUUID().replaceAll("-", "")}`;
  const previousUri = process.env.MONGODB_URI;
  const previousSecret = process.env.SESSION_SECRET;
  process.env.MONGODB_URI = url.toString();
  process.env.SESSION_SECRET = randomUUID();

  const { getDatabase } = await import("@/lib/db");
  const { GET, POST } = await import("../src/app/api/advising/students/[studentId]/messages/route");
  const { AdvisingChatRepository } = await import("@/repositories/advisingChat.repository");
  const { AdvisingChatService, AdvisingChatError } = await import("@/services/advisingChat.service");
  const db = await getDatabase();
  try {
    const accounts = ["student", "other", "first", "next", "coordinator", "normal", "admin"]
      .map(() => new Types.ObjectId());
    const [student, other, first, next, coordinator, normal, admin] = accounts;
    const users = db.collection("users");
    const term = new Types.ObjectId();
    const past = new Types.ObjectId();
    const assignedAt = new Date("2025-11-11T00:00:00Z");
    const studentId = "64-77001";
    await users.insertMany([
      { _id: student, fullName: "Test Student", role: "advisingStudent", studentId, assignedAdvisorId: first,
        advisorHistory: [{ advisorId: first, assignedAt, unassignedAt: null }] },
      { _id: other, fullName: "Other Student", role: "advisingStudent", studentId: "64-77002", assignedAdvisorId: first },
      { _id: first, fullName: "First Advisor", role: "advisor", inAdvisingSystem: true },
      { _id: next, fullName: "Next Advisor", role: "advisor", inAdvisingSystem: true },
      { _id: coordinator, fullName: "Test Coordinator", role: "coordinator" },
      { _id: normal, fullName: "Normal Student", role: "normalStudent", studentId: "64-77003" },
      { _id: admin, fullName: "Test Admin", role: "administrator" },
    ].map((u, i) => ({ accountStatus: "active", email: `chat-${i}@guc.edu.eg`, ...u })));
    await db.collection("terms").insertMany([
      { _id: term, academicYear: "2026/2027", season: "Winter", termStart: new Date("2020-01-01"), termEnd: new Date("2099-12-31") },
      { _id: past, academicYear: "1998/1999", season: "Spring", termStart: "1999-02-01", termEnd: "1999-08-01" },
    ]);

    const origin = "http://127.0.0.1:8123";
    const endpoint = `${origin}/api/advising/students/${studentId}/messages`;
    const context = { params: Promise.resolve({ studentId }) };
    const ttl = new Date(Date.now() + 60_000);
    // The cookie's role hint is intentionally wrong for this student; live role is authoritative.
    const cookie = (id: Types.ObjectId, role?: UserRole) =>
      `${SESSION_COOKIE_NAME}=${createSessionToken(String(id), ttl, process.env.SESSION_SECRET, role)}`;
    const get = (actor?: Types.ObjectId, suffix = "") => GET(new Request(`${endpoint}${suffix}`,
      { headers: actor ? { cookie: cookie(actor, actor === student ? "coordinator" : undefined) } : {} }), context);
    const post = (actor: Types.ObjectId, assignmentToken: string, text: string) => POST(new Request(endpoint, {
      method: "POST", headers: { cookie: cookie(actor), origin, "content-type": "application/json" },
      body: JSON.stringify({ termId: String(term), assignmentToken, text }),
    }), context);
    const read = async (actor: Types.ObjectId, suffix = "") => {
      const response = await get(actor, suffix);
      assert.equal(response.status, 200, await response.clone().text());
      assert.equal(response.headers.get("cache-control"), "private, no-store");
      return (await response.json()).data as ChatThread;
    };

    assert.equal((await get()).status, 401);
    const tampered = `${cookie(student)}bogus`;
    assert.equal((await GET(new Request(endpoint, { headers: { cookie: tampered, "x-demo-user-email": "chat-0@guc.edu.eg" } }), context)).status, 401);
    for (const actor of [other, next, normal, admin]) assert.equal((await get(actor)).status, 403);
    const empty = await read(student);
    assert.equal(empty.role, "advisingStudent");
    assert.equal(empty.termId, String(term));
    assert.deepEqual(empty.messages, []);
    assert.equal(await db.listCollections({ name: "advising_messages" }).hasNext(), false, "reads must not create chat storage");
    const token = empty.assignmentToken!;
    const sent: ChatMessage[] = [];
    for (const [index, actor] of [student, first, student, first].entries()) {
      const res = await post(actor, token, `Message ${index + 1}`);
      assert.equal(res.status, 201, await res.clone().text());
      sent.push((await res.json()).data);
    }

    const messages = db.collection("advising_messages");
    assert.equal((await messages.indexes()).length, 3);
    await messages.updateMany({}, { $set: { createdAt: new Date("2026-02-02T10:00:00Z") } });
    const latest = await read(student, `?termId=${term}&limit=2`);
    assert.deepEqual(latest.messages.map(({ id }) => id), sent.slice(2).map(({ id }) => id));
    assert.equal(latest.olderCursor, sent[2].id);
    const older = await read(student, `?termId=${term}&limit=2&before=${latest.olderCursor}`);
    assert.deepEqual(older.messages.map(({ id }) => id), sent.slice(0, 2).map(({ id }) => id));
    assert.equal(older.olderCursor, null);
    const newer = await read(student, `?termId=${term}&limit=2&after=${sent[0].id}`);
    assert.deepEqual(newer.messages.map(({ id }) => id), sent.slice(1, 3).map(({ id }) => id));
    assert.equal(newer.hasNewer, true);
    assert.deepEqual((await read(student, `?termId=${past}`)).messages, []);
    assert.equal((await get(student, `?termId=${past}&after=${sent[0].id}`)).status, 409);

    const entered = gate();
    const proceed = gate();
    class PausedRepository extends AdvisingChatRepository {
      override snapshot<T>(operation: (store: ChatStore) => Promise<T>): Promise<T> {
        return super.snapshot((store) => operation({
          findAccount: store.findAccount.bind(store),
          findStudent: store.findStudent.bind(store),
          listTerms: store.listTerms.bind(store),
          listMessages: store.listMessages.bind(store),
          insertMessage: async (input) => {
            entered.resolve();
            await proceed.promise;
            return store.insertMessage(input);
          },
        }));
      }
    }
    const service = new AdvisingChatService(new PausedRepository());
    const advisorRevision = (await users.findOne({ _id: first }))?.advisorRevision;
    const race = service.send({ id: String(student), studentId, role: "advisingStudent", accountStatus: "active" }, studentId,
      { termId: String(term), assignmentToken: token, text: "In-flight draft for former advisor" });
    const rejected = assert.rejects(race, (error: unknown) => error instanceof AdvisingChatError && error.kind === "conflict");
    // Let the send authorize in its transaction before directly racing its student write.
    // The attempted insert must retry against the new snapshot and roll back all writes.
    try {
      await Promise.race([entered.promise, race]);
      const reassignedAt = new Date("2026-02-04T00:00:00Z");
      await users.updateOne({ _id: student }, { $set: {
        assignedAdvisorId: next, advisorHistory: [{ advisorId: first, assignedAt, unassignedAt: reassignedAt },
          { advisorId: next, assignedAt: reassignedAt, unassignedAt: null }],
      } });
    } finally {
      proceed.resolve();
      await rejected;
    }
    assert.equal(await messages.countDocuments(), 4);
    assert.equal((await users.findOne({ _id: first }))?.advisorRevision, advisorRevision);
    assert.equal((await get(first)).status, 403);
    assert.equal((await post(first, token, "Former advisor")).status, 403);
    assert.equal((await post(student, token, "Stale draft")).status, 409);
    assert.equal((await post(coordinator, token, "Audit send")).status, 403);
    assert.deepEqual((await read(next)).messages, []);
    assert.equal((await get(next, `?termId=${term}&after=${sent[0].id}`)).status, 409);
    const newToken = (await read(next)).assignmentToken!;
    assert.equal((await post(next, newToken, "New advisor segment")).status, 201);
    assert.equal((await read(next)).messages.length, 1);
    assert.equal((await read(student)).messages.length, 5);
    assert.equal((await read(coordinator)).messages.length, 5);

    await users.updateOne({ _id: next }, { $set: { inAdvisingSystem: false } });
    assert.equal((await get(next)).status, 403);
    assert.equal((await read(student)).writeState, "noAdvisor");
    await users.updateOne({ _id: student }, { $set: { accountStatus: "inactive" } });
    assert.equal((await get(student)).status, 401);
    assert.equal((await get(coordinator)).status, 404);
  } finally {
    await db.dropDatabase();
    await mongoose.disconnect();
    if (previousUri === undefined) delete process.env.MONGODB_URI;
    else process.env.MONGODB_URI = previousUri;
    if (previousSecret === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = previousSecret;
  }
});
