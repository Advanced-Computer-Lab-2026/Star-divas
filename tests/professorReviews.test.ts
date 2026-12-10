import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { instructorDisplayName, instructorId, reviewWindow } from "../src/utils/professorReviews";
import { reviewIdSchema, reviewSubmissionSchema } from "../src/validators/professorReview.validator";

test("reviews open at Cairo midnight following the last teaching day", () => {
  const cutoff = new Date("2026-12-10T00:00:00Z");
  assert.deepEqual(reviewWindow(cutoff, new Date("2026-12-10T21:59:59.999Z")), {
    isOpen: false, opensOn: "2026-12-11",
  });
  assert.equal(reviewWindow(cutoff, new Date("2026-12-10T22:00:00Z")).isOpen, true);
  // Cairo observes daylight saving in summer.
  assert.equal(reviewWindow(new Date("2026-07-01"), new Date("2026-07-01T21:00:00Z")).isOpen, true);
  assert.deepEqual(reviewWindow(undefined, new Date()), { isOpen: false, opensOn: null });
});

test("instructor keys normalize formatting while the public display omits email domains", () => {
  assert.equal(instructorId(" Dr.   Samir "), instructorId("dr. samir"));
  assert.notEqual(instructorId("Dr. Samir"), instructorId("Dr. Sameer"));
  assert.equal(instructorDisplayName("samir.ali@guc.edu.eg"), "Samir Ali");
});

test("review validation supports assessment-only feedback and rejects ineligible scores and identity fields", () => {
  const input = {
    professorId: instructorId("Dr. Samir"), courseId: "1".repeat(24), termId: "2".repeat(24),
    attendance: "rarely", lectureScore: null, teachingTags: [], assessmentTags: ["Applied problems"], comment: "",
  };
  assert.equal(reviewSubmissionSchema.safeParse(input).success, true);
  assert.equal(reviewSubmissionSchema.safeParse({ ...input, assessmentTags: [] }).success, false);
  assert.equal(reviewSubmissionSchema.safeParse({ ...input, lectureScore: 5 }).success, false);
  assert.equal(reviewSubmissionSchema.safeParse({ ...input, authorId: "spoof" }).success, false);
  assert.deepEqual(reviewSubmissionSchema.parse({
    ...input, attendance: "regularly", lectureScore: 4, teachingTags: ["Fast-paced", "Fast-paced"],
  }).teachingTags, ["Fast-paced"]);
});

test("public review IDs accept random UUIDs and reject timestamp-bearing Mongo IDs", () => {
  assert.equal(reviewIdSchema.safeParse(randomUUID()).success, true);
  assert.equal(reviewIdSchema.safeParse("1".repeat(24)).success, false);
});
