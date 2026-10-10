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
import { AdvisorError, REMOVED_ADVISOR_MESSAGE } from "@/services/advisor.errors";
import { AcademicAuthorizationError, AcademicHistoryService } from "@/services/academicHistory.service";
import { ScheduleAccessError, ScheduleService } from "@/services/schedule.service";
import type { IUserDocument } from "@/models/User";
import type { AdvisorActor } from "@/types/advisor.types";
import type { ScheduleReadRepository } from "@/types/schedule.types";

const inSystemAdvisor: AdvisorActor = { _id: "100000000000000000000001", role: "advisor", fullName: "Advisor", email: "advisor@guc.edu.eg", inAdvisingSystem: true };
const removedAdvisor: AdvisorActor = { ...inSystemAdvisor, _id: "100000000000000000000004", inAdvisingSystem: false };
const isRemovedAdvisorError = (error: unknown) => error instanceof AdvisorError && error.status === 403 && error.message === REMOVED_ADVISOR_MESSAGE;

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
    advisor: { _id: "100000000000000000000001", role: "advisor", fullName: "Signed-in advisor", email: "own@guc.edu.eg", accountStatus: "active", inAdvisingSystem: true },
    coordinator: { _id: "100000000000000000000002", role: "coordinator", fullName: "Signed-in coordinator", email: "staff@guc.edu.eg", accountStatus: "active" },
    student: { _id: "100000000000000000000003", role: "advisingStudent", accountStatus: "active" },
    removedAdvisor: { _id: "100000000000000000000004", role: "advisor", fullName: "Removed advisor", email: "removed@guc.edu.eg", accountStatus: "active", inAdvisingSystem: false },
    administrator: { _id: "100000000000000000000005", role: "administrator", fullName: "Administrator", email: "admin@guc.edu.eg", accountStatus: "active" },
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
    const removedDetails = await getStudent(request("removedAdvisor"), context);
    assert.equal(removedDetails.status, 403);
    assert.equal((await removedDetails.json()).error, REMOVED_ADVISOR_MESSAGE);
    assert.equal((await getAdvisors(request("removedAdvisor", undefined, "advisor", "/api/advisors"))).status, 403);
    assert.equal((await getStudent(request("administrator"), context)).status, 200);
    const body = { advisorId: actors.advisor._id };
    assert.equal((await assignStudent(request("administrator", body), context)).status, 403);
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
  const actor = { _id: "100000000000000000000001", role: "advisor" as const, fullName: "Advisor", email: "advisor@guc.edu.eg", inAdvisingSystem: true };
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
  const result = await service.student({ _id: "advisor", role: "advisor", fullName: "Advisor", email: "advisor@guc.edu.eg", inAdvisingSystem: true }, "99-91002");
  assert.equal(result.termHistory?.length, 2);
  assert.equal(result.termHistory?.[0].workflowStatus, "processed");
  assert.deepEqual(result.termHistory?.[0].pendingRequestTypes, []);
  assert.equal(result.termHistory?.[1].workflowStatus, "changeRequestPending");
  assert.deepEqual(result.termHistory?.[1].pendingRequestTypes, ["slotChange"]);
});

test("advisor service denies every advising-workspace action to a removed advisor", async () => {
  let repositoryReads = 0;
  const repository = new Proxy({}, { get: () => async () => { repositoryReads++; return null; } }) as unknown as AdvisorRepositoryPort;
  const service = new AdvisorService(repository);
  await assert.rejects(service.options(removedAdvisor), isRemovedAdvisorError);
  await assert.rejects(service.students(removedAdvisor, advisingStudentQuerySchema.parse({})), isRemovedAdvisorError);
  await assert.rejects(service.student(removedAdvisor, "99-91001"), isRemovedAdvisorError);
  await assert.rejects(service.student({ ...removedAdvisor, inAdvisingSystem: undefined }, "99-91001"), isRemovedAdvisorError);
  assert.equal(repositoryReads, 0);
});

test("advisor service keeps in-system advisors reading and administrators read-only", async () => {
  const service = new AdvisorService({
    findStudent: async () => ({ studentId: "99-91001", advisorHistory: [] }),
    listAdvisingStudents: async () => ({ students: [], total: 0, page: 1, pageSize: 20 }),
    listAdvisors: async () => [], listTerms: async () => [],
  } as unknown as AdvisorRepositoryPort);
  assert.equal((await service.student(inSystemAdvisor, "99-91001")).studentId, "99-91001");
  assert.equal((await service.students(inSystemAdvisor, advisingStudentQuerySchema.parse({}))).total, 0);
  assert.equal((await service.options(inSystemAdvisor)).actor._id, inSystemAdvisor._id);
  const administrator: AdvisorActor = { ...inSystemAdvisor, role: "administrator", inAdvisingSystem: undefined };
  assert.equal((await service.student(administrator, "99-91001")).studentId, "99-91001");
  await assert.rejects(service.students(administrator, advisingStudentQuerySchema.parse({})), (error: unknown) => error instanceof AdvisorError && error.status === 403);
  await assert.rejects(service.assign(administrator, "99-91001", inSystemAdvisor._id), (error: unknown) => error instanceof AdvisorError && error.status === 403);
});

test("academic history denies removed advisors and allows in-system advisors", async () => {
  const target = {
    role: "advisingStudent", studentId: "99-91001", fullName: "Student", major: "CS", gpa: 2, currentSemester: 5,
    academicRecord: { completedHours: 4, completed: [{ code: "CSEN 601", grade: "B", academicYear: "2025/2026", season: "Winter" }], current: [], remaining: [], failed: [], unattended: [] },
  } as unknown as IUserDocument;
  const service = new AcademicHistoryService(
    { findByStudentId: async () => target } as never,
    { findByCodes: async () => [] } as never,
    {} as never,
    {} as never,
  );
  const advisor = (inAdvisingSystem?: boolean) => ({ role: "advisor", accountStatus: "active", inAdvisingSystem } as unknown as IUserDocument);
  for (const actor of [advisor(false), advisor(undefined)]) {
    await assert.rejects(
      service.getTranscript("99-91001", undefined, actor),
      (error: unknown) => error instanceof AcademicAuthorizationError && error.message === REMOVED_ADVISOR_MESSAGE,
    );
  }
  assert.equal((await service.getTranscript("99-91001", undefined, advisor(true))).student.studentId, "99-91001");
});

test("student schedule reader explains why a removed advisor is denied", async () => {
  const service = new ScheduleService({} as ScheduleReadRepository);
  await assert.rejects(
    service.getWeeklySchedule({ userId: removedAdvisor._id, role: "advisor", accountStatus: "active", inAdvisingSystem: false }, { studentId: "99-91001" }),
    (error: unknown) => error instanceof ScheduleAccessError && error.message === REMOVED_ADVISOR_MESSAGE,
  );
});
