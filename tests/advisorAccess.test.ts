import assert from "node:assert/strict";
import test from "node:test";
import { advisorResponse } from "@/app/api/advisors/_http";
import { GET as getStudent, PATCH as assignStudent } from "@/app/api/advising-students/[studentId]/route";
import { GET as getAdvisors, PATCH as membership } from "@/app/api/advisors/route";
import { createSessionToken, SESSION_COOKIE_NAME } from "@/lib/session";
import { userRepository } from "@/repositories/user.repository";
import { advisorRepository } from "@/repositories/advisor.repository";
import { advisingStudentQuerySchema } from "@/validators/advisor.validator";
import { AdvisorService } from "@/services/advisor.service";
import type { AdvisorRepositoryPort } from "@/repositories/advisor.repository";

test("advising routes use the signed-in actor and preserve coordinator-only actions", async () => {
  const originalSecret = process.env.SESSION_SECRET;
  const originalUserLookup = userRepository.findById;
  const originalStudentLookup = advisorRepository.findStudent;
  const originalAdvisorLookup = advisorRepository.findAdvisorByEmail;
  const originalAssignment = advisorRepository.assignAdvisor;
  const originalMembership = advisorRepository.setMembership;
  const originalSnapshots = advisorRepository.workflowSnapshots;
  const originalHistory = advisorRepository.studentWorkflowHistory;
  process.env.SESSION_SECRET = "advisor-access-test-secret";
  const actors = {
    advisor: { _id: "100000000000000000000001", role: "advisor", fullName: "Signed-in advisor", email: "own@guc.edu.eg", accountStatus: "active" },
    coordinator: { _id: "100000000000000000000002", role: "coordinator", fullName: "Signed-in coordinator", email: "staff@guc.edu.eg", accountStatus: "active" },
    student: { _id: "100000000000000000000003", role: "advisingStudent", accountStatus: "active" },
  };
  const student = { studentId: "99-91001", fullName: "Student", advisorHistory: [] };
  advisorRepository.workflowSnapshots = async ids => new Map(ids.map(id => [id, { studentType: "advisingStudent" as const }]));
  advisorRepository.studentWorkflowHistory = async () => [];
  userRepository.findById = (async id => Object.values(actors).find(actor => actor._id === id) ?? null) as typeof userRepository.findById;
  advisorRepository.findStudent = (async () => student) as unknown as typeof advisorRepository.findStudent;
  advisorRepository.findAdvisorByEmail = (async email => ({ fullName: "Found advisor", email })) as typeof advisorRepository.findAdvisorByEmail;
  let assignedBy = "";
  advisorRepository.assignAdvisor = (async (studentId: string, advisorId: string, actor: { _id: string }) => { assignedBy = actor._id; return { studentId, advisorId }; }) as unknown as typeof advisorRepository.assignAdvisor;
  let membershipWrites = 0;
  advisorRepository.setMembership = async () => { membershipWrites++; throw new Error("Unexpected membership mutation"); };
  function request(role?: keyof typeof actors, body?: unknown, headerRole = "coordinator", path = "/api/advising-students/99-91001") {
    const headers = new Headers({ "x-advising-workspace": headerRole, origin: "http://localhost:3000" });
    if (role) headers.set("cookie", `${SESSION_COOKIE_NAME}=${createSessionToken(actors[role]._id, new Date(Date.now() + 60_000))}`);
    return new Request(`http://localhost:3000${path}`, { method: body ? "PATCH" : "GET", headers, body: body ? JSON.stringify(body) : undefined });
  }
  const context = { params: Promise.resolve({ studentId: student.studentId }) };
  try {
    assert.equal((await getStudent(request(), context)).status, 401);
    assert.equal((await getStudent(request("student"), context)).status, 403);
    const identity = await advisorResponse(request("advisor"), async (_service, actor) => actor);
    assert.equal((await identity.json()).data._id, actors.advisor._id);
    const advisorDetails = await getStudent(request("advisor"), context);
    const coordinatorDetails = await getStudent(request("coordinator"), context);
    assert.deepEqual(await advisorDetails.json(), await coordinatorDetails.json());
    const body = { advisorId: actors.advisor._id };
    assert.equal((await assignStudent(request("advisor", body), context)).status, 403);
    assert.equal((await assignStudent(request("coordinator", body, "advisor"), context)).status, 200);
    assert.equal(assignedBy, actors.coordinator._id);
    const lanRequest = request("coordinator", body);
    lanRequest.headers.set("host", "192.168.1.16:3001");
    lanRequest.headers.set("origin", "http://192.168.1.16:3001");
    assert.equal((await assignStudent(lanRequest, context)).status, 200);
    const forgedOrigin = request("coordinator", body);
    forgedOrigin.headers.set("origin", "https://foreign.invalid");
    forgedOrigin.headers.set("x-forwarded-host", "foreign.invalid");
    assert.equal((await assignStudent(forgedOrigin, context)).status, 403);
    const crossSite = request("coordinator", body);
    crossSite.headers.set("sec-fetch-site", "cross-site");
    assert.equal((await assignStudent(crossSite, context)).status, 403);
    assert.equal((await membership(request("advisor", { email: "own@guc.edu.eg", inAdvisingSystem: false }))).status, 403);
    assert.equal(membershipWrites, 0);
    const lookup = await getAdvisors(request("coordinator", undefined, "advisor", "/api/advisors?email=own@guc.edu.eg"));
    assert.equal((await lookup.json()).data.fullName, "Found advisor");
  } finally {
    userRepository.findById = originalUserLookup;
    advisorRepository.findStudent = originalStudentLookup;
    advisorRepository.findAdvisorByEmail = originalAdvisorLookup;
    advisorRepository.assignAdvisor = originalAssignment;
    advisorRepository.setMembership = originalMembership;
    advisorRepository.workflowSnapshots = originalSnapshots;
    advisorRepository.studentWorkflowHistory = originalHistory;
    if (originalSecret === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = originalSecret;
  }
});

test("advising filters combine and allow current-term schedule filters", () => {
  const result = advisingStudentQuerySchema.parse({ search: "99-91001", advisorId: "100000000000000000000001", major: "CS", advisingReason: "transfer", term: "300000000000000000000001", scheduleStatus: "draft", pendingRequestType: "slotChange" });
  assert.equal(result.search, "99-91001");
  assert.equal(result.pendingRequestType, "slotChange");
  assert.equal(advisingStudentQuerySchema.safeParse({ scheduleStatus: "draft" }).success, true);
  assert.equal(advisingStudentQuerySchema.parse({}).page, 1);
});

test("current-term filters and display keep schedule status separate from workflow and requests", async () => {
  const currentTermId = "300000000000000000000001";
  let filteredTerm: string | undefined;
  const repository = {
    currentTerm: async () => ({ _id: currentTermId }),
    listAdvisingStudents: async (query: { term?: string }) => {
      filteredTerm = query.term;
      return { students: [{ studentId: "99-91002" }], total: 1, page: 1, pageSize: 20 };
    },
    workflowSnapshots: async () => new Map([["99-91002", {
      studentType: "advisingStudent" as const,
      academicTerm: { id: currentTermId, season: "Winter", academicYear: "2026/2027" },
      schedule: { status: "readyForStudentReview" },
      slotChangeRequests: [{ status: "pending" }],
      pendingRequestTypes: ["slotChange"],
    }]]),
  } as unknown as AdvisorRepositoryPort;
  const service = new AdvisorService(repository);
  const actor = { _id: "100000000000000000000001", role: "advisor" as const, fullName: "Advisor", email: "advisor@guc.edu.eg" };
  const result = await service.students(actor, advisingStudentQuerySchema.parse({ pendingRequestType: "slotChange" }));
  assert.equal(filteredTerm, currentTermId);
  assert.equal(result.students[0].scheduleStatus, "readyForStudentReview");
  assert.equal(result.students[0].workflowStatus, "changeRequestPending");
  assert.deepEqual(result.students[0].pendingRequestTypes, ["slotChange"]);
  assert.equal(result.students[0].academicTerm?.id, currentTermId);
  await service.students(actor, advisingStudentQuerySchema.parse({ term: "300000000000000000000002" }));
  assert.equal(filteredTerm, "300000000000000000000002");
});

test("student details keep each academic term's schedule and pending requests separate", async () => {
  const winter = { studentType: "advisingStudent" as const, academicTerm: { id: "winter", academicYear: "2026/2027", season: "Winter" }, schedule: { status: "readyForStudentReview" }, slotChangeRequests: [{ status: "pending" }], pendingRequestTypes: ["slotChange"] };
  const spring = { studentType: "advisingStudent" as const, academicTerm: { id: "spring", academicYear: "2027/2028", season: "Spring" }, schedule: { status: "processed" }, pendingRequestTypes: [] };
  const service = new AdvisorService({
    findStudent: async () => ({ studentId: "99-91002" }),
    workflowSnapshots: async () => new Map([["99-91002", spring]]),
    studentWorkflowHistory: async () => [spring, winter],
  } as unknown as AdvisorRepositoryPort);
  const result = await service.student({ _id: "advisor", role: "advisor", fullName: "Advisor", email: "advisor@guc.edu.eg" }, "99-91002");
  assert.equal(result.termHistory?.length, 2);
  assert.equal(result.termHistory?.[0].workflowStatus, "processed");
  assert.deepEqual(result.termHistory?.[0].pendingRequestTypes, []);
  assert.equal(result.termHistory?.[1].workflowStatus, "changeRequestPending");
  assert.deepEqual(result.termHistory?.[1].pendingRequestTypes, ["slotChange"]);
});
