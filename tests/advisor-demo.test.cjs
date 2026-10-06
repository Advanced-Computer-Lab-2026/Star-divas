/* eslint-disable @typescript-eslint/no-require-imports */
require("./register-typescript.cjs");
process.env.MONGODB_URI ??= "mongodb://127.0.0.1:27017/advisor_demo_unit_tests";
const assert = require("node:assert/strict");
const { test } = require("node:test");
const mongoose = require("mongoose");
const advisors = require("../src/app/api/advisors/route.ts");
const students = require("../src/app/api/advising-students/route.ts");
const studentDetails = require("../src/app/api/advising-students/[studentId]/route.ts");
const emails = require("../src/app/api/advisors/emails/route.ts");

function localRequest(path, method = "GET", body) {
  return new Request(`http://localhost:3100${path}`, {
    method,
    headers: {
      "X-Advising-Workspace": "coordinator",
      "Content-Type": "application/json",
      Origin: "http://localhost:3100",
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

test("opt-in coordinator demo uses mutable in-memory fixtures without MongoDB or email delivery", async t => {
  const previous = {
    nodeEnv: process.env.NODE_ENV,
    demoMode: process.env.ADVISOR_DEMO_MODE,
    mongoUri: process.env.MONGODB_URI,
  };
  process.env.NODE_ENV = "development";
  process.env.ADVISOR_DEMO_MODE = "1";
  let connectionAttempts = 0;
  t.mock.method(mongoose, "connect", async () => {
    connectionAttempts += 1;
    throw new Error("The demo must not connect to MongoDB");
  });
  t.after(() => {
    for (const [key, value] of Object.entries({
      NODE_ENV: previous.nodeEnv,
      ADVISOR_DEMO_MODE: previous.demoMode,
      MONGODB_URI: previous.mongoUri,
    })) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  const optionsResponse = await advisors.GET(localRequest("/api/advisors"));
  assert.equal(optionsResponse.status, 200);
  const options = (await optionsResponse.json()).data;
  assert.equal(options.actor.fullName, "Demo Coordinator");
  assert.equal(options.demoMode, true);
  assert.equal(options.emailConfigured, false);
  assert.equal(options.advisors.length, 3);

  const directoryResponse = await students.GET(localRequest("/api/advising-students?page=1&pageSize=20"));
  assert.equal(directoryResponse.status, 200);
  assert.equal((await directoryResponse.json()).data.total, 3);

  const membershipResponse = await advisors.PATCH(localRequest("/api/advisors", "PATCH", {
    email: "advisor.three@guc.edu.eg",
    inAdvisingSystem: true,
  }));
  assert.equal(membershipResponse.status, 200);
  assert.equal((await membershipResponse.json()).data.emailStatus, "pending");

  const assignmentResponse = await studentDetails.PATCH(
    localRequest("/api/advising-students/64-00003", "PATCH", { advisorId: "200000000000000000000003" }),
    { params: Promise.resolve({ studentId: "64-00003" }) },
  );
  assert.equal(assignmentResponse.status, 200);

  const studentResponse = await studentDetails.GET(
    localRequest("/api/advising-students/64-00003"),
    { params: Promise.resolve({ studentId: "64-00003" }) },
  );
  const student = (await studentResponse.json()).data;
  assert.equal(student.assignedAdvisorId.email, "advisor.three@guc.edu.eg");
  assert.equal(student.advisorHistory.length, 1);

  const emailsResponse = await emails.GET(localRequest("/api/advisors/emails"));
  const [emailEvent] = (await emailsResponse.json()).data;
  assert.equal(emailEvent.status, "pending");
  assert.match(emailEvent.lastError, /no email was sent/);
  assert.equal(connectionAttempts, 0);
});
