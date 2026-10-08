import assert from "node:assert/strict";
import test from "node:test";
import { PDFDocument } from "pdf-lib";
import { createSchedulePdfHandler } from "../src/lib/schedulePdfHandler";
import {
  ScheduleAccessError,
  ScheduleDataError,
  ScheduleService,
  ScheduleUnavailableError,
} from "../src/services/schedule.service";
import type {
  ScheduleCourse,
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

test("requirement 32 rejects a stored total that disagrees with canonical course hours", async () => {
  const service = new ScheduleService(new FakeRepository(normalStudent, schedule({ totalCreditHours: 7 })));
  await assert.rejects(service.getWeeklySchedule(normalViewer, { term: term.id }), ScheduleDataError);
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
