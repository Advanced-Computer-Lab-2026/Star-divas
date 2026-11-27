import assert from "node:assert/strict";
import test from "node:test";
import { filterCourseOfferingsForStudent } from "@/utils/courseOfferingEligibility.utils";

test("course capacity options include eligible and selected courses, but exclude other offerings", () => {
  const offerings = [
    { courseCode: "CSEN 704", id: "eligible" },
    { courseCode: "GPLN 702", id: "selected" },
    { courseCode: "CSEN 701", id: "ineligible" },
  ];

  const filtered = filterCourseOfferingsForStudent(
    offerings,
    [{ code: "CSEN 704" }],
    [{ code: "GPLN 702" }],
  );

  assert.deepEqual(filtered, offerings.slice(0, 2));
});

test("course capacity options are empty when the student has no eligible or selected courses", () => {
  assert.deepEqual(
    filterCourseOfferingsForStudent(
      [{ courseCode: "CSEN 704", id: "offering" }],
      [],
      [],
    ),
    [],
  );
});
