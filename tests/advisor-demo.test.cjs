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

  const advisorLookup = await advisors.GET(localRequest("/api/advisors?email=ADVISOR.THREE%40GUC.EDU.EG"));
  assert.equal(advisorLookup.status, 200);
  const lookupResult = (await advisorLookup.json()).data;
  assert.equal(lookupResult.fullName, "Demo Advisor Three");
  assert.equal(lookupResult.inAdvisingSystem, false);

  const directoryResponse = await students.GET(localRequest("/api/advising-students?page=1&pageSize=20"));
  assert.equal(directoryResponse.status, 200);
  const directory = (await directoryResponse.json()).data;
  assert.equal(directory.total, 3);
  assert.equal(directory.students[0].assignedAdvisorId.fullName, "Demo Advisor One");
  assert.equal(directory.students[0].workflowStatus, "draft");
  assert.equal(directory.students[0].blockingStep, "advisorReview");
  assert.ok(directory.students[0].workflowUpdatedAt);

  for (const search of ["64-00001", "Demo Student One", "student.one@student.guc.edu.eg"]) {
    const response = await students.GET(localRequest(`/api/advising-students?search=${encodeURIComponent(search)}`));
    const result = (await response.json()).data;
    assert.equal(result.total, 1, `search by ${search}`);
    assert.equal(result.students[0].studentId, "64-00001");
  }

  const filteredResponse = await students.GET(localRequest(
    "/api/advising-students?advisorId=200000000000000000000001&major=CS&advisingReason=probation" +
    "&term=300000000000000000000001&scheduleStatus=draft&pendingRequestType=slotChange",
  ));
  const filteredDirectory = (await filteredResponse.json()).data;
  assert.equal(filteredDirectory.total, 1);
  assert.equal(filteredDirectory.students[0].studentId, "64-00001");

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

  const previousStudentResponse = await studentDetails.GET(
    localRequest("/api/advising-students/64-00001"),
    { params: Promise.resolve({ studentId: "64-00001" }) },
  );
  const previousStudent = (await previousStudentResponse.json()).data;
  const previousAcademicRecord = JSON.stringify(previousStudent.academicRecord);
  const reassignmentResponse = await studentDetails.PATCH(
    localRequest("/api/advising-students/64-00001", "PATCH", { advisorId: "200000000000000000000002" }),
    { params: Promise.resolve({ studentId: "64-00001" }) },
  );
  assert.equal(reassignmentResponse.status, 200);
  const reassignedResponse = await studentDetails.GET(
    localRequest("/api/advising-students/64-00001"),
    { params: Promise.resolve({ studentId: "64-00001" }) },
  );
  const reassigned = (await reassignedResponse.json()).data;
  assert.equal(reassigned.assignedAdvisorId.email, "advisor.two@guc.edu.eg");
  assert.equal(reassigned.advisorHistory.length, 2);
  assert.ok(reassigned.advisorHistory[0].unassignedAt);
  assert.equal(reassigned.advisorHistory[1].unassignedAt, null);
  assert.equal(JSON.stringify(reassigned.academicRecord), previousAcademicRecord);

  const removalResponse = await advisors.PATCH(localRequest("/api/advisors", "PATCH", {
    email: "advisor.two@guc.edu.eg",
    inAdvisingSystem: false,
  }));
  assert.equal(removalResponse.status, 200);
  const removedStudentResponse = await studentDetails.GET(
    localRequest("/api/advising-students/64-00001"),
    { params: Promise.resolve({ studentId: "64-00001" }) },
  );
  const removedStudent = (await removedStudentResponse.json()).data;
  assert.equal(removedStudent.assignedAdvisorId.inAdvisingSystem, false);
  assert.equal(removedStudent.advisorHistory.length, 2);

  const emailsResponse = await emails.GET(localRequest("/api/advisors/emails"));
  const emailEvents = (await emailsResponse.json()).data;
  assert.equal(emailEvents.length, 2);
  assert.ok(emailEvents.every(event => event.status === "pending"));
  assert.ok(emailEvents.every(event => /no email was sent/.test(event.lastError)));
  assert.equal(connectionAttempts, 0);
});
