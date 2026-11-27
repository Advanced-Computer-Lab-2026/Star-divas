import assert from "node:assert/strict";
import test from "node:test";
import { GET as listCoursesRoute, POST as createCourseRoute } from "@/app/api/courses/route";
import { PATCH as updateCourseRoute } from "@/app/api/courses/[id]/route";
import { POST as importCoursesRoute } from "@/app/api/courses/import/route";
import { SESSION_COOKIE_NAME, createSessionToken } from "@/lib/session";
import { userRepository } from "@/repositories/user.repository";
import { formatCourseOfferingSeason, normalizeCourseOfferingSeasons } from "@/constants";
import type { IUserDocument } from "@/models/User";
import { Course } from "@/models/Course";
import type { CourseCatalogueInput, CourseCatalogueItem } from "@/types/course.types";
import {
  COURSE_CODE_ARRAY_REFERENCES,
  COURSE_CODE_FIELD_REFERENCES,
} from "@/utils/courseCodeReferences";
import { calculateTotalCourseHours } from "@/utils/course.utils";
import { MET_DMET_CURRICULUM } from "@/data/metDmetCurriculum";
import { validateCurriculumImport } from "@/validators/courseCurriculum.validator";
import {
  CourseAuthorizationError,
  CourseConflictError,
  CourseImportValidationError,
  CourseNotFoundError,
  CoursePrerequisiteError,
  CourseReferencedError,
  CourseService,
  type CourseRepositoryPort,
} from "@/services/course.service";
import { validateCourseCsv } from "@/validators/courseImport.validator";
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
    importMany: async () => undefined,
    ...overrides,
  };
}

const validCsv = [
  "code,name,creditHours,courseType,faculty,major,recommendedSemester,offeringSeason,prerequisites",
  'CSV 101,"CSV, Fundamentals",3,core,MET,CS,1,Winter,',
  "CSV 202,Advanced CSV,4,elective,MET,CS|DMET,2|3,Winter|Spring,CSV 101",
].join("\n");

test("course code declares one unique schema index", () => {
  const codeIndexes = Course.schema.indexes().filter(
    ([keys]) => Object.keys(keys).length === 1 && keys.code === 1
  );

  assert.equal(codeIndexes.length, 1);
  assert.equal(codeIndexes[0][1].unique, true);
});

test("requirement 128 validates quoted CSV rows and required catalogue fields", () => {
  const result = validateCourseCsv(validCsv);
  assert.deepEqual(result.errors, []);
  assert.equal(result.rows.length, 2);
  assert.equal(result.rows[0].title, "CSV, Fundamentals");
  assert.deepEqual(result.rows[1].placements, [
    { major: "CS", semester: 2 },
    { major: "DMET", semester: 3 },
  ]);
});

test("requirement 128 rejects every write when any CSV row is invalid", async () => {
  let writes = 0;
  const service = new CourseService(fakeRepository({
    importMany: async () => { writes += 1; },
  }));
  const invalidCsv = validCsv + "\nCSV 303,Broken,3,invalid,MET,CS,4,Winter,";
  await assert.rejects(
    service.importCsv(invalidCsv, administrator),
    (error: unknown) => error instanceof CourseImportValidationError && error.errors.some(message => message.includes("Row 4")),
  );
  assert.equal(writes, 0);
});

test("requirement 128 reports CSV field errors in plain English", () => {
  const header = "code,name,creditHours,lectureHours,tutorialHours,labHours,courseType,faculty,major,recommendedSemester,offeringSeason,prerequisites";
  const result = validateCourseCsv([
    header,
    "CSV 404,Bad,5,2,2,2,lab,ENG,CS,1,Autumn,",
  ].join("\n"));
  assert.deepEqual([...result.errors].sort(), [
    "Row 2 (CSV 404): Course type must be core, elective or huma.",
    "Row 2 (CSV 404): Faculty must be MET or DMET.",
    "Row 2 (CSV 404): Offering season must be Winter, Spring, Summer round 1 or Summer round 2.",
  ]);

  const hours = validateCourseCsv([header, "CSV 405,Bad hours,5,2,2,2,core,MET,CS,1,Winter,"].join("\n"));
  assert.deepEqual(hours.errors, ["Row 2 (CSV 405): Credit hours must equal lecture + tutorial + lab hours."]);
});

test("requirement 128 upserts valid rows once and returns the refreshed catalogue", async () => {
  let imported: CourseCatalogueInput[] = [];
  const service = new CourseService(fakeRepository({
    findExistingCodes: async () => [],
    importMany: async rows => { imported = rows; },
  }));
  const result = await service.importCsv(validCsv, administrator);
  assert.equal(result.importedCount, 2);
  assert.equal(imported.length, 2);
  assert.deepEqual(result.courses, [courseItem]);
});

test("requirement 128 reports prerequisites absent from both the file and catalogue", async () => {
  const service = new CourseService(fakeRepository({
    findExistingCodes: async () => [],
  }));
  const csv = validCsv.replace(",CSV 101", ",CSV 999");
  await assert.rejects(
    service.importCsv(csv, administrator),
    (error: unknown) => error instanceof CourseImportValidationError && error.errors.some(message => message.includes("CSV 999")),
  );
});

test("requirement 128 reports the original CSV line for missing prerequisites after blank rows", async () => {
  const service = new CourseService(fakeRepository({
    findExistingCodes: async () => [],
  }));
  const [header, firstCourse, courseWithMissingPrerequisite] = validCsv.split("\n");
  const csv = [
    header,
    firstCourse,
    "",
    courseWithMissingPrerequisite.replace(",CSV 101", ",CSV 999"),
  ].join("\n");

  await assert.rejects(
    service.importCsv(csv, administrator),
    (error: unknown) =>
      error instanceof CourseImportValidationError &&
      error.errors.some(message => message.includes("Row 4 (CSV 202)")),
  );
});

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

test("offering seasons use summer rounds and a readable empty-selection message", () => {
  const empty = courseCatalogueSchema.safeParse({ ...validCourse, offeringSeasons: [] });
  assert.equal(empty.success, false);
  assert.equal(
    empty.error?.issues.find((issue) => issue.path[0] === "offeringSeasons")?.message,
    "Select at least one offering season."
  );
  assert.equal(
    courseCatalogueSchema.safeParse({
      ...validCourse,
      offeringSeasons: ["SummerRound1", "SummerRound2"],
    }).success,
    true
  );
  assert.equal(
    courseCatalogueSchema.safeParse({ ...validCourse, offeringSeasons: ["Summer"] }).success,
    false
  );
  assert.equal(
    courseCatalogueSchema.safeParse({ ...validCourse, faculty: "DMET" }).success,
    true
  );
  assert.deepEqual(
    normalizeCourseOfferingSeasons(["Summer", "Winter", "SummerRound1"]),
    ["Winter", "SummerRound1", "SummerRound2"]
  );
  assert.equal(formatCourseOfferingSeason("Summer"), "Summer (both rounds)");
  assert.equal(formatCourseOfferingSeason("SummerRound2"), "Summer round 2");
});

test("requirement 128 accepts summer round labels and maps legacy Summer to both rounds", () => {
  const csv = [
    validCsv.split("\n")[0],
    "CSV 401,Rounds,3,core,DMET,DMET,1,Summer round 1|SummerRound2,",
    "CSV 402,Legacy,3,core,MET,CS,1,Winter|Summer,",
    "CSV 403,Unknown,3,core,MET,CS,1,Autumn,",
  ].join("\n");
  const result = validateCourseCsv(csv);
  assert.deepEqual(result.rows[0].offeringSeasons, ["SummerRound1", "SummerRound2"]);
  assert.equal(result.rows[0].faculty, "DMET");
  assert.deepEqual(result.rows[1].offeringSeasons, ["Winter", "SummerRound1", "SummerRound2"]);
  assert.equal(result.rows.length, 2);
  assert.ok(result.errors.some((error) => error.includes("Row 4 (CSV 403): Offering season must be")));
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
    "schedules.selectedCourses",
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

test("course catalogue writes check the administrator before validating the body", async () => {
  const originalSessionSecret = process.env.SESSION_SECRET;
  process.env.SESSION_SECRET = "course-route-test-secret";
  const originalFindById = userRepository.findById;
  const coordinator = { ...administrator, role: "coordinator" } as IUserDocument;
  userRepository.findById = (async (id: string) =>
    id === "coordinator" ? coordinator : null) as typeof userRepository.findById;

  function request(path: string, method: string, signedIn: boolean, body: string): Request {
    const headers = new Headers({ "content-type": "application/json" });
    if (signedIn) {
      const token = createSessionToken("coordinator", new Date(Date.now() + 60_000), undefined, "coordinator");
      headers.set("cookie", `${SESSION_COOKIE_NAME}=${token}`);
    }
    return new Request(`http://localhost${path}`, { method, headers, body });
  }
  const invalidBody = JSON.stringify({ code: "" });
  const idContext = { params: Promise.resolve({ id: "a".repeat(24) }) };

  try {
    const unauthenticated = await createCourseRoute(request("/api/courses", "POST", false, invalidBody));
    assert.equal(unauthenticated.status, 401);
    assert.equal((await unauthenticated.json()).details, undefined);

    const created = await createCourseRoute(request("/api/courses", "POST", true, invalidBody));
    assert.equal(created.status, 403);
    assert.equal((await created.json()).details, undefined);

    const updated = await updateCourseRoute(request(`/api/courses/${"a".repeat(24)}`, "PATCH", true, invalidBody), idContext);
    assert.ok(updated);
    assert.equal(updated.status, 403);

    const imported = await importCoursesRoute(request("/api/courses/import", "POST", true, "not,a,csv"));
    assert.equal(imported.status, 403);
  } finally {
    if (originalSessionSecret === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = originalSessionSecret;
    userRepository.findById = originalFindById;
  }
});
