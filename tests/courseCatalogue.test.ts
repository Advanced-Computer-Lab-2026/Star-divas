import assert from "node:assert/strict";
import test from "node:test";
import { GET as listCoursesRoute } from "@/app/api/courses/route";
import type { IUserDocument } from "@/models/User";
import type { CourseCatalogueInput, CourseCatalogueItem } from "@/types/course.types";
import {
  COURSE_CODE_ARRAY_REFERENCES,
  COURSE_CODE_FIELD_REFERENCES,
} from "@/utils/courseCodeReferences";
import { calculateTotalCourseHours } from "@/utils/course.utils";
import { MET_DMET_CURRICULUM } from "@/data/metDmetCurriculum";
import { MOCK_ACADEMIC_HISTORY } from "@/data/mockAcademicHistory";
import { validateCurriculumImport } from "@/validators/courseCurriculum.validator";
import {
  CourseAuthorizationError,
  CourseConflictError,
  CourseNotFoundError,
  CoursePrerequisiteError,
  CourseReferencedError,
  CourseService,
  type CourseRepositoryPort,
} from "@/services/course.service";
import { courseCatalogueSchema } from "@/validators/course.validator";

const validCourse: CourseCatalogueInput = {
  code: "CSEN 102",
  title: "Introduction to Computer Science",
  lectureHours: 2,
  tutorialHours: 2,
  labHours: 2,
  creditHours: 6,
  courseType: "core",
  faculty: "MET",
  placements: [
    { major: "CS", semester: 1 },
    { major: "DMET", semester: 1 },
  ],
  offeringSeasons: ["Winter", "Spring"],
  prerequisites: [],
};

const courseItem: CourseCatalogueItem = {
  ...validCourse,
  id: "a".repeat(24),
  totalHours: 6,
};
const administrator = {
  fullName: "Admin User",
  email: "admin@guc.edu.eg",
  role: "administrator",
  accountStatus: "active",
} as unknown as IUserDocument;

function fakeRepository(
  overrides: Partial<CourseRepositoryPort> = {}
): CourseRepositoryPort {
  return {
    findAll: async () => [courseItem],
    findById: async () => courseItem,
    findByCode: async () => false,
    findExistingCodes: async () => [],
    create: async (input) => ({
      ...input,
      id: courseItem.id,
      totalHours: calculateTotalCourseHours(input),
    }),
    update: async (_id, input) => ({
      ...input,
      id: courseItem.id,
      totalHours: calculateTotalCourseHours(input),
    }),
    delete: async () => ({ kind: "deleted" }),
    ...overrides,
  };
}

test("validates a complete catalogue course and its curriculum placements", () => {
  assert.equal(courseCatalogueSchema.safeParse(validCourse).success, true);
  assert.equal(
    courseCatalogueSchema.safeParse({
      ...validCourse,
      creditHours: 4,
    }).success,
    false
  );
  assert.equal(
    courseCatalogueSchema.safeParse({
      ...validCourse,
      placements: [{ major: "CS", semester: 4, semesterEnd: 1 }],
    }).success,
    false
  );

  const missingCreditHours: Record<string, unknown> = { ...validCourse };
  delete missingCreditHours.creditHours;
  assert.equal(courseCatalogueSchema.safeParse(missingCreditHours).success, false);

  assert.equal(
    courseCatalogueSchema.safeParse({
      ...validCourse,
      offeringSeasons: [],
    }).success,
    false
  );
  assert.equal(
    courseCatalogueSchema.safeParse({
      ...validCourse,
      placements: [],
    }).success,
    false
  );
  assert.equal(
    courseCatalogueSchema.safeParse({
      ...validCourse,
      placements: [
        { major: "CS", semester: 1 },
        { major: "CS", semester: 2 },
      ],
    }).success,
    false
  );
});

test("calculates contact hours from lecture, tutorial, and lab values", () => {
  assert.equal(calculateTotalCourseHours(validCourse), 6);
});

test("validates the complete curriculum batch before import", () => {
  const result = validateCurriculumImport(MET_DMET_CURRICULUM);
  assert.deepEqual(result.errors, []);
  assert.equal(result.rows.length, MET_DMET_CURRICULUM.length);
  assert.equal(
    result.rows.every(
      ({ lectureHours, tutorialHours, labHours, creditHours }) =>
        creditHours === lectureHours + tutorialHours + labHours
    ),
    true
  );

  const graphics = result.rows.find(({ code }) => code === "DMET 502");
  assert.deepEqual(
    graphics?.placements.map(({ major, semester }) => [major, semester]),
    [
      ["DMET", 5],
      ["CS", 7],
    ]
  );
  assert.ok(result.warnings.some((warning) => warning.includes("DMET 502")));

  const germanFour = result.rows.find(({ code }) => code === "DE 404");
  assert.deepEqual(germanFour?.prerequisites, ["DE 303"]);
  assert.deepEqual(germanFour?.offeringSeasons, ["Winter", "Spring", "Summer"]);
  assert.deepEqual(germanFour?.placements[0], {
    major: "CS",
    semester: 1,
    semesterEnd: 4,
  });
});

test("rejects an invalid curriculum batch before it can be imported", () => {
  const result = validateCurriculumImport([
    { ...MET_DMET_CURRICULUM[0], prerequisites: ["MISSING 999"] },
    { ...MET_DMET_CURRICULUM[0] },
  ]);
  assert.equal(result.errors.length > 0, true);
  assert.ok(result.errors.some((error) => error.includes("duplicate course code")));
  assert.ok(result.errors.some((error) => error.includes("MISSING 999")));
});

test("academic-history demo course metadata follows confirmed catalogue data", () => {
  const demoCourses = [
    ...MOCK_ACADEMIC_HISTORY.completed,
    ...MOCK_ACADEMIC_HISTORY.current,
    ...MOCK_ACADEMIC_HISTORY.remaining,
    ...MOCK_ACADEMIC_HISTORY.mandatoryCandidates,
  ];
  assert.equal(
    demoCourses.every(
      ({ code, creditHours }) =>
        creditHours ===
        MET_DMET_CURRICULUM.find((course) => course.code === code)?.creditHours
    ),
    true
  );
  assert.equal(demoCourses.some(({ code }) => code.includes("ELEC")), false);
  assert.deepEqual(
    MOCK_ACADEMIC_HISTORY.mandatoryCandidates[0].prerequisites,
    ["ELCT 201", "CSIS 402"]
  );
});

test("only active administrators can read the catalogue", async () => {
  const service = new CourseService(fakeRepository());
  await assert.rejects(
    service.listCourses({
      ...administrator,
      role: "coordinator",
    } as IUserDocument),
    CourseAuthorizationError
  );
  await assert.rejects(service.listCourses(null), /Authentication required/);
});

test("rejects duplicate course codes and unknown prerequisites", async () => {
  const duplicateService = new CourseService(
    fakeRepository({ findByCode: async () => true })
  );
  await assert.rejects(
    duplicateService.createCourse(validCourse, administrator),
    CourseConflictError
  );

  const missingPrerequisiteService = new CourseService(
    fakeRepository({ findExistingCodes: async () => [] })
  );
  await assert.rejects(
    missingPrerequisiteService.createCourse(
      { ...validCourse, prerequisites: ["MATH 103"] },
      administrator
    ),
    CoursePrerequisiteError
  );
});

test("course-code updates are sent through the atomic repository update", async () => {
  let updatedInput: CourseCatalogueInput | undefined;
  const service = new CourseService(
    fakeRepository({
      update: async (_id, input) => {
        updatedInput = input;
        return {
          ...input,
          id: courseItem.id,
          totalHours: calculateTotalCourseHours(input),
        };
      },
    })
  );
  const renamed = await service.updateCourse(
    courseItem.id,
    { ...validCourse, code: "CSEN 102A" },
    administrator
  );
  assert.equal(renamed.code, "CSEN 102A");
  assert.equal(updatedInput?.code, "CSEN 102A");
});

test("deletion is blocked while existing academic or schedule records refer to a course", async () => {
  const service = new CourseService(
    fakeRepository({
      delete: async () => ({
        kind: "referenced",
        references: ["Student schedules", "Graduation plans"],
      }),
    })
  );
  await assert.rejects(
    service.deleteCourse(courseItem.id, administrator),
    (error: unknown) => {
      assert.ok(error instanceof CourseReferencedError);
      assert.deepEqual(error.references, ["Student schedules", "Graduation plans"]);
      return true;
    }
  );
});

test("course deletion and lookup report missing course IDs", async () => {
  const service = new CourseService(
    fakeRepository({
      findById: async () => null,
      delete: async () => ({ kind: "not-found" }),
    })
  );
  await assert.rejects(
    service.getCourse("b".repeat(24), administrator),
    CourseNotFoundError
  );
  await assert.rejects(
    service.deleteCourse("b".repeat(24), administrator),
    CourseNotFoundError
  );
});

test("course-code rename mapping includes every documented string reference", () => {
  const mappedArrays = COURSE_CODE_ARRAY_REFERENCES.map(
    ({ collection, matchPath }) => `${collection}.${matchPath}`
  );
  const mappedFields = COURSE_CODE_FIELD_REFERENCES.map(
    ({ collection, matchPath }) => `${collection}.${matchPath}`
  );
  const requiredReferences = [
    "courses.prerequisites",
    "course_offerings.courseCode",
    "schedule_templates.slots.courseCode",
    "schedules.assignedSlots.courseCode",
    "schedule_swap_requests.registeredCourseCodes",
    "slot_change_requests.courseCode",
    "users.academicRecord.completed.code",
    "users.academicRecord.current",
    "users.academicRecord.remaining",
    "users.academicRecord.failed",
    "users.academicRecord.unattended",
    "users.preferences.ranked.value.courseCode",
    "mandatory_course_removal_requests.courseCode",
    "extra_hours_requests.courses.code",
    "graduation_plans.terms.courses",
    "exit_exam_requests.courseCode",
  ];
  const mappedReferences = new Set([...mappedArrays, ...mappedFields]);
  for (const reference of requiredReferences) {
    assert.ok(mappedReferences.has(reference), `missing code update for ${reference}`);
  }
});

test("course catalogue route requires a signed-in administrator", async () => {
  const response = await listCoursesRoute(
    new Request("http://localhost/api/courses")
  );
  assert.equal(response.status, 401);
});
