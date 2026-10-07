/* eslint-disable @typescript-eslint/no-require-imports */
require("./register-typescript.cjs");
const assert = require("node:assert/strict");
const { test } = require("node:test");
const mongoose = require("mongoose");

// Explicit read-only verification against the configured existing database.
// Disable model auto-creation/indexing so these checks cannot change collections.
mongoose.set("autoCreate", false);
mongoose.set("autoIndex", false);
const enabled = process.env.ADVISOR_TEST_LIVE_READS === "1" && !!process.env.MONGODB_URI;
if (enabled) {
  const uri = new URL(process.env.MONGODB_URI);
  uri.searchParams.set("serverSelectionTimeoutMS", "6000");
  uri.searchParams.set("connectTimeoutMS", "5000");
  process.env.MONGODB_URI = uri.toString();
}

test("existing database supports advisor workspaces, search and student details", { skip: !enabled, timeout: 15000 }, async t => {
  t.after(() => mongoose.disconnect());
  const { AdvisorService } = require("../src/services/advisor.service.ts");
  const { advisingStudentQuerySchema } = require("../src/validators/advisor.validator.ts");
  const service = new AdvisorService();
  const coordinator = await service.localWorkspaceActor("coordinator");
  const advisor = await service.localWorkspaceActor("advisor");
  const options = await service.options(coordinator);
  assert.ok(options.advisors.length);
  const page = await service.students(advisor, advisingStudentQuerySchema.parse({}));
  assert.ok(page.total > 0, "Database must contain advising students");
  const first = page.students[0];
  const found = await service.students(advisor, advisingStudentQuerySchema.parse({ search: first.studentId }));
  assert.ok(found.students.some(student => student.studentId === first.studentId));
  const detail = await service.student(advisor, first.studentId);
  assert.equal(detail.fullName, first.fullName);
  assert.equal(detail.passwordHash, undefined);
  assert.equal(detail.resetOtp, undefined);
});
