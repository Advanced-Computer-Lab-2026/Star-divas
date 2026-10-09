import assert from "node:assert/strict";
import test from "node:test";
import {
  ScheduleDataError,
  ScheduleService,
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
import {
  getAdvisingScheduleHref,
  getAdminScheduleHref,
  getStaffScheduleHref,
  haveSameCourseCodeSet,
} from "../src/utils/schedule.utils";

const term: ScheduleTerm = {
  id: "6701a2b3c4d5e6f7a8b9c0d1",
  academicYear: "2026/2027",
  season: "Winter",
};
const student: ScheduleStudent = {
  studentId: "64-12345",
  fullName: "Nour Hassan",
  role: "normalStudent",
};
const viewer: ScheduleViewer = {
  userId: "6701a2b3c4d5e6f7a8b9c001",
  role: "normalStudent",
  accountStatus: "active",
  studentId: student.studentId,
};
const courseCodes = ["CSEN 701", "CSEN 703", "CSEN 704"];
const courses = new Map<string, ScheduleCourse>(courseCodes.map((code) => [code, {
  code,
  title: `${code} title`,
  creditHours: 4,
}]));
const assignedSlots = courseCodes.map((courseCode, index) => ({
  courseCode,
  slotId: `current-${index}`,
  type: index === 2 ? "lab" as const : "lecture" as const,
  day: ["Saturday", "Sunday", "Monday"] as const,
  startTime: "08:15",
  endTime: "09:45",
  room: `H${index + 1}`,
})).map((slot, index) => ({ ...slot, day: slot.day[index] }));
const schedule: ScheduleRecord = {
  id: "6701a2b3c4d5e6f7a8b9c010",
  studentId: student.studentId,
  term: term.id,
  academicYear: term.academicYear,
  season: term.season,
  studentType: "normalStudent",
  studyGroup: 1,
  status: "processed",
  version: 1,
  totalCreditHours: 12,
  validationStatus: { isValid: true, issues: [] },
  assignedSlots,
};

function template(studyGroup: number, codes: string[]): ScheduleTemplateRecord {
  return {
    id: `6701a2b3c4d5e6f7a8b9c1${studyGroup.toString().padStart(2, "0")}`,
    academicYear: term.academicYear,
    term: term.id,
    season: term.season,
    faculty: "MET",
    major: "CS",
    semester: 7,
    studyGroup,
    isPublished: true,
    slots: codes.map((courseCode, index) => ({
      courseCode,
      slotId: `group-${studyGroup}-${index}`,
      type: courseCode === "CSEN 704" ? "lab" : "lecture",
      day: ["Monday", "Tuesday", "Wednesday", "Thursday"][index] as
        | "Monday" | "Tuesday" | "Wednesday" | "Thursday",
      startTime: "10:00",
      endTime: "11:30",
      room: `C${studyGroup}.${index + 1}`,
    })),
  };
}

class FakeScheduleRepository implements ScheduleReadRepository {
  constructor(private readonly templates: ScheduleTemplateRecord[]) {}
  async findStudent() { return student; }
  async findTerm() { return term; }
  async findCurrentTerms() { return [term]; }
  async findSchedule() { return schedule; }
  async findCourses() { return courses; }
  async findPublishedOfferings(_termId: string, requestedCodes: string[]) {
    const availableSlots = [assignedSlots, ...this.templates.map((item) => item.slots)].flat();
    return requestedCodes.map((courseCode) => ({
      courseCode,
      slots: availableSlots.filter((slot, index, all) => slot.courseCode === courseCode
        && all.findIndex((candidate) => candidate.courseCode === courseCode && candidate.slotId === slot.slotId) === index),
    }));
  }
  async findPublishedTemplates() { return this.templates; }
}

test("course-set comparison ignores ordering and repeated meetings but rejects extra or missing subjects", () => {
  assert.equal(haveSameCourseCodeSet(courseCodes, ["CSEN 704", "CSEN 701", "CSEN 703", "CSEN 704"]), true);
  assert.equal(haveSameCourseCodeSet(courseCodes, ["CSEN 701", "CSEN 703"]), false);
  assert.equal(haveSameCourseCodeSet(courseCodes, [...courseCodes, "MATH 501"]), false);
});

test("requirement 31 staff links open the role-appropriate schedule page with its term", () => {
  assert.equal(
    getAdvisingScheduleHref("64-12345", term.id),
    `/advising/students/64-12345/schedule?termId=${term.id}`,
  );
  assert.equal(
    getStaffScheduleHref("64-12345", term.id),
    `/students/64-12345/schedule?term=${term.id}`,
  );
  assert.equal(
    getAdminScheduleHref("64-12345", term.id),
    `/admin/students/64-12345/schedule?term=${term.id}`,
  );
});

test("Requirement 34 returns only other groups with the exact same course-code set", async () => {
  const service = new ScheduleService(new FakeScheduleRepository([
    template(1, courseCodes),
    template(2, ["CSEN 704", "CSEN 701", "CSEN 703", "CSEN 704"]),
    template(3, ["CSEN 701", "CSEN 703"]),
    template(4, [...courseCodes, "MATH 501"]),
  ]));

  const result = await service.getWeeklySchedule(viewer, { term: term.id });
  assert.deepEqual(result.eligibleSwapGroups?.map((group) => group.studyGroup), [2]);
  assert.deepEqual(result.eligibleSwapGroups?.[0].slots.map((slot) => slot.courseName), [
    "CSEN 704 title",
    "CSEN 701 title",
    "CSEN 703 title",
    "CSEN 704 title",
  ]);
});

test("duplicate eligible group numbers are rejected because a swap target would be ambiguous", async () => {
  const service = new ScheduleService(new FakeScheduleRepository([
    template(2, courseCodes),
    { ...template(2, courseCodes), id: "6701a2b3c4d5e6f7a8b9c199", major: "DMET" },
  ]));

  await assert.rejects(
    service.getWeeklySchedule(viewer, { term: term.id }),
    ScheduleDataError,
  );
});
