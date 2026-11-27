import assert from "node:assert/strict";
import test from "node:test";
import { Types } from "mongoose";
import { CourseOfferingService, OfferingAuthorizationError } from "@/services/courseOffering.service";
import { duplicateOfferingsSchema } from "@/validators/courseOffering.validator";
import type { CourseOfferingRepository } from "@/repositories/courseOffering.repository";
import type { ICourseOfferingDocument } from "@/models/CourseOffering";
import type { IUserDocument } from "@/models/User";

const admin = { role: "administrator", accountStatus: "active" } as IUserDocument;

function term(id: string, season: "Winter" | "Spring" | "Summer") {
  return {
    _id: new Types.ObjectId(id),
    academicYear: season === "Winter" ? "2026/2027" : "2027/2028",
    season,
  };
}

function offering(
  courseCode: string,
  termId: Types.ObjectId,
  overrides: Partial<ICourseOfferingDocument> = {},
): ICourseOfferingDocument {
  return {
    _id: new Types.ObjectId(),
    academicYear: "2026/2027",
    term: termId,
    season: "Winter",
    courseId: new Types.ObjectId(),
    courseCode,
    isPublished: true,
    instructors: ["Dr. Same Instructor"],
    eligibleCohorts: [{ major: "CS", semester: 7 }],
    slots: [{
      slotId: `${courseCode}-L1`,
      type: "lecture",
      groupNumber: 1,
      day: "Saturday",
      startTime: "08:00",
      endTime: "10:00",
      room: "H1",
      maxCapacity: 30,
      assignedCount: 6,
      remainingCapacity: 24,
    }],
    toObject() { return { ...this }; },
    ...overrides,
  } as unknown as ICourseOfferingDocument;
}

test("duplicateOfferingsSchema rejects identical or malformed term ids", () => {
  assert.equal(duplicateOfferingsSchema.safeParse({
    sourceTermId: "a".repeat(24),
    targetTermId: "a".repeat(24),
  }).success, false);
  assert.equal(duplicateOfferingsSchema.safeParse({
    sourceTermId: "invalid",
    targetTermId: "b".repeat(24),
  }).success, false);
});

test("Requirement 24 normalizes legacy slot types while copying drafts and reporting conflicts", async () => {
  const sourceTerm = term("aaaaaaaaaaaaaaaaaaaaaaaa", "Winter");
  const targetTerm = term("bbbbbbbbbbbbbbbbbbbbbbbb", "Spring");
  const first = offering("CSEN 704", sourceTerm._id);
  first.slots[0].type = "Lecture" as never;
  const second = offering("MATH 301", sourceTerm._id, {
    instructors: ["Dr. Same Instructor"],
    slots: [{
      slotId: "MATH301-L1",
      type: "Tutorial" as never,
      groupNumber: 2,
      day: "Saturday",
      startTime: "09:00",
      endTime: "10:30",
      room: "H1",
      maxCapacity: 25,
      assignedCount: 10,
      remainingCapacity: 15,
    }],
  });
  const existing = offering("CSEN 999", targetTerm._id);
  const stored = [existing];
  const repo = {
    findTermById: async (id: string) => id === sourceTerm._id.toString() ? sourceTerm : targetTerm,
    findByTerm: async (id: string) => id === sourceTerm._id.toString() ? [first, second] : stored,
    exists: async (id: string, code: string) => id === targetTerm._id.toString() && stored.some((item) => item.courseCode === code),
    create: async (data: Record<string, unknown>) => {
      const created = offering(data.courseCode as string, targetTerm._id, {
        ...data,
        isPublished: data.isPublished as boolean,
      });
      stored.push(created);
      return created;
    },
  } as unknown as CourseOfferingRepository;

  const service = new CourseOfferingService(repo);
  const result = await service.duplicateOfferings({
    sourceTermId: sourceTerm._id.toString(),
    targetTermId: targetTerm._id.toString(),
  }, admin);

  assert.deepEqual(result.createdCourseCodes, ["CSEN 704", "MATH 301"]);
  assert.deepEqual(result.skippedCourseCodes, []);
  assert.equal(stored[1].isPublished, false);
  assert.equal(stored[1].academicYear, targetTerm.academicYear);
  assert.equal(stored[1].season, targetTerm.season);
  assert.equal(stored[1].slots[0].assignedCount, 0);
  assert.equal(stored[1].slots[0].remainingCapacity, 30);
  assert.equal(stored[1].slots[0].type, "lecture");
  assert.equal(stored[2].slots[0].type, "tutorial");
  assert.equal(result.conflicts.some((conflict) => conflict.kind === "room"), true);
  assert.equal(result.conflicts.some((conflict) => conflict.kind === "instructor"), true);
});

test("Requirement 24 skips a course already present in the target without overwriting it", async () => {
  const sourceTerm = term("aaaaaaaaaaaaaaaaaaaaaaaa", "Winter");
  const targetTerm = term("bbbbbbbbbbbbbbbbbbbbbbbb", "Spring");
  const source = offering("CSEN 704", sourceTerm._id);
  const existing = offering("CSEN 704", targetTerm._id, { isPublished: true });
  let writes = 0;
  const service = new CourseOfferingService({
    findTermById: async () => targetTerm,
    findByTerm: async (id: string) => id === sourceTerm._id.toString() ? [source] : [existing],
    exists: async () => true,
    create: async () => { writes += 1; return existing; },
  } as unknown as CourseOfferingRepository);
  const result = await service.duplicateOfferings({
    sourceTermId: sourceTerm._id.toString(),
    targetTermId: targetTerm._id.toString(),
  }, admin);
  assert.deepEqual(result.skippedCourseCodes, ["CSEN 704"]);
  assert.equal(writes, 0);
  assert.equal(existing.isPublished, true);
});

test("Requirement 24 requires an active administrator", async () => {
  const service = new CourseOfferingService({} as CourseOfferingRepository);
  await assert.rejects(service.duplicateOfferings({
    sourceTermId: "a".repeat(24),
    targetTermId: "b".repeat(24),
  }, { role: "coordinator", accountStatus: "active" } as IUserDocument), OfferingAuthorizationError);
});
