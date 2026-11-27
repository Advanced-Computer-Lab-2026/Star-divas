import assert from "node:assert/strict";
import test from "node:test";
import {
  bachelorEligibility,
  creditAllowance,
  isBachelorHumanity,
  removalReasonAllowed,
} from "@/utils/advisingRules.utils";
import { removalListQuerySchema } from "@/validators/advisingRules.validator";

const course = (
  code: string,
  semester: number,
  title = code
) => ({
  code,
  title,
  creditHours: 4,
  courseType: "core" as const,
  lectureHours: 2,
  tutorialHours: 2,
  labHours: 0,
  prerequisites: [],
  offeringSeasons: ["Winter"],
  placements: [{ major: "CS", semester }],
});

test("probation allowance is 25 percent less, rounded up, and cannot increase", () => {
  const allowance = creditAllowance({ semester: 7, gpa: 3.7, advisingReason: "probation" });
  assert.equal(allowance.standardHours, 28);
  assert.equal(allowance.hours, 21);
  assert.equal(allowance.canIncrease, false);
});

test("bachelor eligibility allows one or two failed early courses when English is complete", () => {
  const courses = [
    course("CSEN 102", 1),
    course("CSEN 202", 2),
    course("AS 102", 1, "English for Academic Purposes"),
    course("SM 101", 1, "Scientific Methods"),
    course("CPS 402", 1, "Communication and Presentation Skills"),
    course("RPW 401", 1, "Research Paper Writing"),
  ];
  const result = bachelorEligibility({
    major: "CS",
    courses,
    completedCodes: ["CSEN 202", "AS 102", "SM 101", "CPS 402", "RPW 401"],
    failedCodes: ["CSEN 102"],
  });
  assert.equal(result.eligible, true);
});

test("named humanities are the courses that can accompany a bachelor project", () => {
  assert.equal(isBachelorHumanity({ code: "DE 101", title: "German 1" }), true);
  assert.equal(isBachelorHumanity({ code: "MNGT 601", title: "Introduction to Management" }), true);
  assert.equal(isBachelorHumanity({ code: "CSEN 901", title: "Artificial Intelligence" }), false);
});

test("second makeup and the 157-hour deferral follow the stated limits", () => {
  assert.match(removalReasonAllowed("secondMakeup", { failedCount: 3, completedHours: 40 }) ?? "", /one or two/);
  assert.equal(removalReasonAllowed("secondMakeup", { failedCount: 2, completedHours: 40 }), null);
  assert.match(removalReasonAllowed("completed157Hours", { failedCount: 0, completedHours: 157 }) ?? "", /157/);
  assert.equal(removalReasonAllowed("firstMakeup", { failedCount: 5, completedHours: 10 }), null);
});

test("probation rounds fractional reduced credit hours up", () => {
  const allowance = creditAllowance({ semester: 5, gpa: 3.85, advisingReason: "probation" });
  assert.equal(allowance.standardHours, 30);
  assert.equal(allowance.hours, 23);
  assert.equal(allowance.canIncrease, false);
});

test("removalListQuerySchema rejects inverted date ranges and accepts valid ones", () => {
  const invalid = removalListQuerySchema.safeParse({ fromDate: "2026-11-20", toDate: "2026-11-10" });
  assert.equal(invalid.success, false);
  const valid = removalListQuerySchema.safeParse({ fromDate: "2026-11-10", toDate: "2026-11-20" });
  assert.equal(valid.success, true);
});
