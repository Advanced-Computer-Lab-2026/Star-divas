import assert from "node:assert/strict";
import test from "node:test";
import { PDFDocument } from "pdf-lib";
import { createSchedulePdfHandler } from "../src/lib/schedulePdfHandler";
import { createWeeklyScheduleHandler } from "../src/lib/weeklyScheduleHandler";
import {
  ScheduleAccessError,
  ScheduleDataError,
  ScheduleService,
  ScheduleTermError,
  ScheduleUnavailableError,
} from "../src/services/schedule.service";
import type {
  ScheduleCourse,
  ScheduleOfferingRecord,
  ScheduleReadRepository,
  ScheduleRecord,
  ScheduleStudent,
  ScheduleTemplateRecord,
  ScheduleTerm,
  ScheduleViewer,
} from "../src/types/schedule.types";
import { createSchedulePdf } from "../src/utils/schedulePdf";

const term: ScheduleTerm = {
  id: "6701a2b3c4d5e6f7a8b9c0d1",
  academicYear: "2026/2027",
  season: "Winter",
};
const normalStudent: ScheduleStudent = {
  studentId: "64-12345",
  fullName: "Nour Hassan",
  role: "normalStudent",
};
const slots: ScheduleRecord["assignedSlots"] = [
  { courseCode: "CSEN 701", slotId: "l1", type: "lecture", day: "Sunday", startTime: "08:15", endTime: "09:45", room: "H1" },
  { courseCode: "CSEN 701", slotId: "t1", type: "tutorial", day: "Tuesday", startTime: "10:00", endTime: "11:30", room: "C1" },
  { courseCode: "CSEN 704", slotId: "l2", type: "lecture", day: "Monday", startTime: "11:45", endTime: "13:15", room: "H2" },
  { courseCode: "CSEN 704", slotId: "b1", type: "lab", day: "Wednesday", startTime: "13:45", endTime: "15:15", room: "C2" },
];
const courses = new Map<string, ScheduleCourse>([
  ["CSEN 701", { code: "CSEN 701", title: "Embedded Systems", creditHours: 4 }],
  ["CSEN 704", { code: "CSEN 704", title: "Advanced Computer Lab", creditHours: 4 }],
]);

function schedule(overrides: Partial<ScheduleRecord> = {}): ScheduleRecord {
  return {
    id: "6701a2b3c4d5e6f7a8b9c010",
    studentId: normalStudent.studentId,
    term: term.id,
    academicYear: term.academicYear,
    season: term.season,
    studentType: normalStudent.role,
    studyGroup: 1,
    status: "processed",
    version: 1,
    totalCreditHours: 8,
    validationStatus: { isValid: true, issues: [] },
    assignedSlots: slots,
    ...overrides,
  };
}

class FakeRepository implements ScheduleReadRepository {
  constructor(
    private readonly student: ScheduleStudent = normalStudent,
    private readonly record: ScheduleRecord = schedule(),
    private readonly templates: ScheduleTemplateRecord[] = [],
  ) {}
  async findStudent() { return this.student; }
  async findTerm() { return term; }
  async findCurrentTerms() { return [term]; }
  async findSchedule() { return this.record; }
  async findCourses() { return courses; }
  async findPublishedOfferings(_termId: string, requestedCodes: string[]): Promise<ScheduleOfferingRecord[]> {
    const availableSlots = [this.record.assignedSlots, ...this.templates.map((item) => item.slots)].flat();
    return requestedCodes.map((courseCode) => ({
      courseCode,
      slots: availableSlots.filter((slot, index, all) => slot.courseCode === courseCode
        && all.findIndex((candidate) => candidate.courseCode === courseCode && candidate.slotId === slot.slotId) === index),
    }));
  }
  async findPublishedTemplates() { return this.templates; }
}

const normalViewer: ScheduleViewer = {
  userId: "6701a2b3c4d5e6f7a8b9c001",
  studentId: normalStudent.studentId,
  role: "normalStudent",
  accountStatus: "active",
};

test("requirements 31-33 return the complete weekly view, unique credits, and selected-course meetings", async () => {
  const result = await new ScheduleService(new FakeRepository()).getWeeklySchedule(normalViewer, { term: term.id });
  assert.equal(result.slots.length, 4);
  assert.deepEqual(result.daysOff, ["Saturday", "Thursday"]);
  assert.deepEqual(result.registeredCourses?.map(({ courseCode, creditHours }) => ({ courseCode, creditHours })), [
    { courseCode: "CSEN 701", creditHours: 4 },
    { courseCode: "CSEN 704", creditHours: 4 },
  ]);
  assert.equal(result.totalRegisteredCreditHours, 8);
  assert.deepEqual(result.registeredCourses?.[0].assignedSlots.map((slot) => slot.type), ["lecture", "tutorial"]);
});

test("student action availability uses inclusive Cairo deadlines and fails closed when the date is missing", async () => {
  const repo = new FakeRepository();
  repo.findTerm = async () => ({ ...term, swapDeadline: "2026-11-06", advisingDeadline: "2026-11-15" });
  const service = new ScheduleService(repo);
  const open = await service.getWeeklySchedule(normalViewer, { term: term.id }, new Date("2026-11-06T21:59:59Z"));
  const closed = await service.getWeeklySchedule(normalViewer, { term: term.id }, new Date("2026-11-06T22:00:00Z"));
  assert.deepEqual(open.requestWindow, { deadline: "2026-11-06", isOpen: true });
  assert.deepEqual(closed.requestWindow, { deadline: "2026-11-06", isOpen: false });
  repo.findTerm = async () => term;
  assert.deepEqual((await service.getWeeklySchedule(normalViewer, { term: term.id })).requestWindow, { deadline: null, isOpen: false });
});

test("a student cannot read another student's schedule", async () => {
  const service = new ScheduleService(new FakeRepository());
  await assert.rejects(
    service.getWeeklySchedule(normalViewer, { studentId: "64-99999", term: term.id }),
    ScheduleAccessError,
  );
});

test("normal students cannot read draft schedules", async () => {
  const service = new ScheduleService(new FakeRepository(normalStudent, schedule({ status: "draft" })));
  await assert.rejects(service.getWeeklySchedule(normalViewer, { term: term.id }), ScheduleUnavailableError);
});

test("an advising student can read a valid review-ready schedule and does not receive swap groups", async () => {
  const student: ScheduleStudent = { ...normalStudent, role: "advisingStudent" };
  const record = schedule({ studentType: "advisingStudent", studyGroup: null, status: "readyForStudentReview" });
  const viewer: ScheduleViewer = { ...normalViewer, role: "advisingStudent" };
  const result = await new ScheduleService(new FakeRepository(student, record)).getWeeklySchedule(viewer, { term: term.id });
  assert.equal(result.status, "readyForStudentReview");
  assert.equal(result.eligibleSwapGroups, undefined);
});

test("an advising student cannot read a review-ready schedule missing a required slot type", async () => {
  const student: ScheduleStudent = { ...normalStudent, role: "advisingStudent" };
  const record = schedule({
    studentType: "advisingStudent",
    studyGroup: null,
    status: "readyForStudentReview",
    assignedSlots: slots.filter((slot) => slot.slotId !== "t1"),
  });
  const viewer: ScheduleViewer = { ...normalViewer, role: "advisingStudent" };
  const repository = new FakeRepository(student, record);
  repository.findPublishedOfferings = async () => [
    { courseCode: "CSEN 701", slots: slots.filter((slot) => slot.courseCode === "CSEN 701") },
    { courseCode: "CSEN 704", slots: slots.filter((slot) => slot.courseCode === "CSEN 704") },
  ];
  await assert.rejects(
    new ScheduleService(repository).getWeeklySchedule(viewer, { term: term.id }),
    ScheduleUnavailableError,
  );
});

test("staff can inspect an advising draft without receiving student-only credit or swap fields", async () => {
  const student: ScheduleStudent = { ...normalStudent, role: "advisingStudent" };
  const record = schedule({ studentType: "advisingStudent", studyGroup: null, status: "draft" });
  const viewer: ScheduleViewer = {
    userId: "6701a2b3c4d5e6f7a8b9c002",
    role: "advisor",
    accountStatus: "active",
    inAdvisingSystem: true,
  };
  const result = await new ScheduleService(new FakeRepository(student, record)).getWeeklySchedule(
    viewer,
    { studentId: student.studentId, term: term.id },
  );
  assert.equal(result.isStaffView, true);
  assert.equal(result.registeredCourses, undefined);
  assert.equal(result.eligibleSwapGroups, undefined);
});

test("requirement 31 keeps Administrator schedule reads available without editing capability", async () => {
  const student: ScheduleStudent = { ...normalStudent, role: "advisingStudent" };
  for (const status of ["draft", "readyForStudentReview", "processed", "reopened"] as const) {
    const service = new ScheduleService(new FakeRepository(student, schedule({ studentType: "advisingStudent", studyGroup: null, status })));
    for (const role of ["administrator", "advisor", "coordinator"] as const) {
      const result = await service.getWeeklySchedule({ ...normalViewer, role, inAdvisingSystem: true }, { studentId: student.studentId, term: term.id });
      assert.equal(result.isStaffView, true);
      assert.equal(result.canEditSchedule, role !== "administrator");
    }
  }
  const normal = await new ScheduleService(new FakeRepository()).getWeeklySchedule(normalViewer, { term: term.id });
  assert.equal(normal.canEditSchedule, false);
});

test("requirement 32 rejects a stored total that disagrees with canonical course hours", async () => {
  const service = new ScheduleService(new FakeRepository(normalStudent, schedule({ totalCreditHours: 7 })));
  await assert.rejects(service.getWeeklySchedule(normalViewer, { term: term.id }), ScheduleDataError);
});

test("requirement 31 rejects assigned slots missing from published offerings", async () => {
  const repository = new FakeRepository();
  repository.findPublishedOfferings = async () => [];
  await assert.rejects(
    new ScheduleService(repository).getWeeklySchedule(normalViewer, { term: term.id }),
    ScheduleDataError,
  );
});

test("requirement 31 rejects missing catalogue data for staff views", async () => {
  const student: ScheduleStudent = { ...normalStudent, role: "advisingStudent" };
  const record = schedule({ studentType: "advisingStudent", studyGroup: null, status: "draft" });
  const repository = new FakeRepository(student, record);
  repository.findCourses = async () => new Map();
  const staff: ScheduleViewer = {
    userId: "6701a2b3c4d5e6f7a8b9c002",
    role: "advisor",
    accountStatus: "active",
    inAdvisingSystem: true,
  };
  await assert.rejects(
    new ScheduleService(repository).getWeeklySchedule(
      staff,
      { studentId: student.studentId, term: term.id },
    ),
    ScheduleDataError,
  );
});

test("an ambiguous current term returns selectable terms instead of a retry-only error", async () => {
  const springTerm: ScheduleTerm = {
    id: "6701a2b3c4d5e6f7a8b9c0d2",
    academicYear: "2026/2027",
    season: "Spring",
  };
  const summerTerm: ScheduleTerm = {
    id: "6701a2b3c4d5e6f7a8b9c0d3",
    academicYear: "2026/2027",
    season: "Summer",
  };
  const repository = new FakeRepository();
  repository.findCurrentTerms = async () => [term, springTerm, summerTerm];
  const service = new ScheduleService(repository);

  await assert.rejects(
    service.getWeeklySchedule(normalViewer, {}),
    (error: unknown) => error instanceof ScheduleTermError && error.terms.length === 3,
  );

  const handler = createWeeklyScheduleHandler(async () => normalViewer, service);
  const response = await handler(new Request("http://localhost/api/schedules/weekly"));
  const body = await response.json();
  assert.equal(response.status, 409);
  assert.deepEqual(body.details.terms, [term, springTerm, summerTerm]);
});

test("requirement 49 allows a student to download only their processed schedule", async () => {
  const service = new ScheduleService(new FakeRepository());
  const result = await service.getProcessedScheduleForDownload(
    normalViewer,
    { term: term.id },
  );
  assert.equal(result.status, "processed");
  assert.equal(result.student.studentId, normalViewer.studentId);

  const advisingStudent: ScheduleStudent = { ...normalStudent, role: "advisingStudent" };
  const reviewReady = schedule({
    studentType: "advisingStudent",
    studyGroup: null,
    status: "readyForStudentReview",
  });
  const advisingViewer: ScheduleViewer = { ...normalViewer, role: "advisingStudent" };
  await assert.rejects(
    new ScheduleService(new FakeRepository(advisingStudent, reviewReady))
      .getProcessedScheduleForDownload(advisingViewer, { term: term.id }),
    ScheduleUnavailableError,
  );

  const processedAdvising = schedule({
    studentType: "advisingStudent",
    studyGroup: null,
    status: "processed",
  });
  const advisingResult = await new ScheduleService(new FakeRepository(advisingStudent, processedAdvising))
    .getProcessedScheduleForDownload(advisingViewer, { term: term.id });
  assert.equal(advisingResult.status, "processed");
  assert.equal(advisingResult.student.role, "advisingStudent");

  await assert.rejects(
    service.getProcessedScheduleForDownload(
      {
        userId: "6701a2b3c4d5e6f7a8b9c002",
        role: "administrator",
        accountStatus: "active",
      },
      { studentId: normalStudent.studentId, term: term.id },
    ),
    ScheduleAccessError,
  );
});

test("requirement 49 creates a valid processed-schedule PDF", async () => {
  const result = await new ScheduleService(new FakeRepository())
    .getProcessedScheduleForDownload(normalViewer, { term: term.id });
  const pdf = await createSchedulePdf(result);
  assert.equal(Buffer.from(pdf.subarray(0, 4)).toString(), "%PDF");
  assert.ok(pdf.length > 500);
  const parsed = await PDFDocument.load(pdf);
  assert.equal(parsed.getTitle(), "Schedule 64-12345 2026/2027 Winter");
  assert.equal(parsed.getSubject(), "Nour Hassan processed weekly schedule");
});

test("requirement 49 PDF route is private and returns an attachment", async () => {
  const service = new ScheduleService(new FakeRepository());
  const handler = createSchedulePdfHandler(async () => normalViewer, service);
  const response = await handler(
    new Request(`http://localhost/api/schedules/weekly/pdf?term=${term.id}`),
  );
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "application/pdf");
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.match(
    response.headers.get("content-disposition") ?? "",
    /attachment; filename="schedule-64-12345-2026-2027-winter\.pdf"/,
  );
  assert.equal(Buffer.from(await response.arrayBuffer()).subarray(0, 4).toString(), "%PDF");

  const signedOutHandler = createSchedulePdfHandler(async () => null, service);
  const signedOut = await signedOutHandler(
    new Request(`http://localhost/api/schedules/weekly/pdf?term=${term.id}`),
  );
  assert.equal(signedOut.status, 401);
});

test("weekly reader accepts selected-course objects without losing inclusion metadata", async () => {
  const selectedCourses = [{ courseCode: "CSEN 701", inclusion: "bachelorCompanion" }, "CSEN 704"];
  const record = schedule({ selectedCourses });
  const result = await new ScheduleService(new FakeRepository(normalStudent, record)).getWeeklySchedule(normalViewer, { term: term.id });
  assert.equal(result.totalRegisteredCreditHours, 8);
  assert.deepEqual(record.selectedCourses, selectedCourses);
});
