/* eslint-disable @typescript-eslint/no-require-imports */
require("./register-typescript.cjs");
process.env.MONGODB_URI ??= "mongodb://127.0.0.1:27017/advisor_unit_tests";
const assert = require("node:assert/strict");
const { test } = require("node:test");
const { advisorService } = require("../src/services/advisor.service.ts");
const { advisorResponse } = require("../src/app/api/advisors/_http.ts");
const advisors = require("../src/app/api/advisors/route.ts");
const students = require("../src/app/api/advising-students/route.ts");
const detail = require("../src/app/api/advising-students/[studentId]/route.ts");
const actor = { _id: "111111111111111111111111", role: "coordinator", fullName: "Coordinator", email: "coordinator@guc.edu.eg" };

function development(t) {
  const prior = process.env.NODE_ENV;
  process.env.NODE_ENV = "development";
  t.after(() => { if (prior === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = prior; });
  t.mock.method(advisorService, "localWorkspaceActor", async role => ({ ...actor, role }));
}

function request(path, method = "GET", body) {
  return new Request(`http://localhost:3100${path}`, {
    method, headers: { "X-Advising-Workspace": "coordinator", "Content-Type": "application/json", Origin: "http://localhost:3100" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

test("direct access cannot operate in production", async t => {
  const prior = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  t.after(() => { if (prior === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = prior; });
  const result = await advisorResponse(request("/api/advisors"), async () => assert.fail("Production demo must not run"));
  assert.equal(result.status, 403);
});

test("direct access rejects non-local hosts and cross-origin mutations", async t => {
  development(t);
  assert.equal((await advisorResponse(new Request("http://example.test/api/advisors"), async () => null)).status, 403);
  assert.equal((await advisorResponse(new Request("http://localhost:3100/api/advisors", {
    method: "PATCH", headers: { Origin: "https://external.example" },
  }), async () => null)).status, 403);
});

test("options API connects workspace actor to existing service", async t => {
  development(t);
  t.mock.method(advisorService, "options", async current => { assert.equal(current.role, "coordinator"); return { actor: current, advisors: [] }; });
  const result = await advisors.GET(request("/api/advisors"));
  assert.equal(result.status, 200);
  assert.equal((await result.json()).data.actor.email, actor.email);
  assert.equal(result.headers.get("cache-control"), "no-store");
});

test("email lookup normalizes and returns the advisor's name", async t => {
  development(t);
  t.mock.method(advisorService, "lookup", async (_actor, email) => { assert.equal(email, "noha@guc.edu.eg"); return { fullName: "Noha" }; });
  const result = await advisors.GET(request("/api/advisors?email=NOHA%40GUC.EDU.EG"));
  assert.equal((await result.json()).data.fullName, "Noha");
});

test("membership API passes validated changes to coordinator workflow", async t => {
  development(t);
  t.mock.method(advisorService, "membership", async (current, email, added) => {
    assert.equal(current.role, "coordinator"); assert.equal(email, "noha@guc.edu.eg"); assert.equal(added, true);
    return { emailStatus: "sent" };
  });
  const result = await advisors.PATCH(request("/api/advisors", "PATCH", { email: "noha@guc.edu.eg", inAdvisingSystem: true }));
  assert.equal(result.status, 200);
  assert.equal((await result.json()).data.emailStatus, "sent");
});

test("directory API validates combined filters before calling the workflow", async t => {
  development(t);
  t.mock.method(advisorService, "students", async () => assert.fail("Invalid query must not reach repository"));
  assert.equal((await students.GET(request("/api/advising-students?scheduleStatus=draft"))).status, 400);
});

test("assignment API uses route student ID and rejects invalid advisor IDs", async t => {
  development(t);
  const context = { params: Promise.resolve({ studentId: "64-12345" }) };
  t.mock.method(advisorService, "assign", async (current, studentId, advisorId) => {
    assert.equal(current.role, "coordinator"); assert.equal(studentId, "64-12345"); assert.equal(advisorId, "222222222222222222222222");
    return { studentId };
  });
  const result = await detail.PATCH(request("/api/advising-students/64-12345", "PATCH", { advisorId: "222222222222222222222222", studentId: "64-99999" }), context);
  assert.equal((await result.json()).data.studentId, "64-12345");
  assert.equal((await detail.PATCH(request("/api/advising-students/64-12345", "PATCH", { advisorId: "invalid" }), context)).status, 400);
});

test("student details API returns controlled not-found errors", async t => {
  development(t);
  const { AdvisorError } = require("../src/services/advisor.errors.ts");
  t.mock.method(advisorService, "student", async () => { throw new AdvisorError("Advising student not found", 404); });
  const result = await detail.GET(request("/api/advising-students/64-12345"), { params: Promise.resolve({ studentId: "64-12345" }) });
  assert.equal(result.status, 404);
  assert.match((await result.json()).error, /not found/);
});
