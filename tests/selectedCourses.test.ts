import assert from "node:assert/strict";
import test from "node:test";
import { Schedule } from "@/models/Schedule";
import { mergeSelectedCourses, selectedCourseCodes } from "@/utils/selectedCourses";

test("mixed selected-course formats survive hydration and draft add/remove without losing metadata", () => {
  const companion = { courseCode: "CSEN 1001", inclusion: "bachelorCompanion", extraHoursRequestId: "retained" };
  const doc = Schedule.hydrate({ selectedCourses: [companion, "CSEN 704"] });
  assert.deepEqual(selectedCourseCodes(doc.selectedCourses), ["CSEN 1001", "CSEN 704"]);
  const added = mergeSelectedCourses(doc.selectedCourses, ["CSEN 1001", "CSEN 704", "MATH 301"]);
  assert.deepEqual(added, [companion, "CSEN 704", "MATH 301"]);
  assert.deepEqual(mergeSelectedCourses(added, ["CSEN 1001", "MATH 301"]), [companion, "MATH 301"]);
  assert.deepEqual(doc.toObject().selectedCourses, [companion, "CSEN 704"]);
});

test("selected-course code extraction deduplicates both formats and rejects malformed values", () => {
  assert.deepEqual(selectedCourseCodes(["CSEN 704", { courseCode: "CSEN 704", inclusion: "mandatory" }]), ["CSEN 704"]);
  assert.throws(() => selectedCourseCodes([{}]), /valid course code/);
  assert.deepEqual(selectedCourseCodes(undefined), []);
  assert.equal(Schedule.hydrate({}).selectedCourses, undefined);
});
