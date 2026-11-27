import assert from "node:assert/strict";
import test from "node:test";
import { inflateSync } from "node:zlib";
import { PDFDocument, PDFName, PDFRawStream } from "pdf-lib";
import { Types } from "mongoose";
import {
  buildCourseMap,
  buildMandatoryCandidates,
  groupTranscriptBySeason,
} from "@/utils/academicHistory.utils";
import { createTranscriptPdf } from "@/utils/transcriptPdf";
import { calculateCumulativeGpa, gradePoints } from "@/utils/academicHistory.utils";
import { transcriptPdfQuerySchema, transcriptQuerySchema, updatePreferencesSchema } from "@/validators/academicHistory.validator";
import {
  AcademicAuthorizationError,
  AcademicDeadlineError,
  AcademicHistoryService,
  AcademicNotFoundError,
} from "@/services/academicHistory.service";
import type { IUserDocument } from "@/models/User";
import type {
  CompletedCourseAttempt,
  CourseCatalogueRecord,
  TranscriptResponse,
} from "@/types/academicHistory.types";

const courses: CourseCatalogueRecord[] = [
  {
    code: "CSEN 601",
    title: "Computer System Architecture",
    creditHours: 4,
    prerequisites: ["CSIS 402"],
    offeringSeasons: ["Winter", "Spring"],
  },
  {
    code: "MATH 501",
    title: "Discrete Mathematics",
    creditHours: 4,
    prerequisites: [],
    offeringSeasons: ["Spring"],
  },
];

const attempts: CompletedCourseAttempt[] = [
  {
    code: "CSEN 601",
    grade: "B",
    academicYear: "2025/2026",
    season: "Winter",
  },
  {
    code: "MATH 501",
    grade: "C",
    academicYear: "2024/2025",
    season: "secondMakeup",
  },
];

test("groups transcript entries by selected academic year and season", () => {
  const grouped = groupTranscriptBySeason(
    attempts,
    "2025/2026",
    buildCourseMap(courses)
  );
  assert.equal(grouped.Winter.length, 1);
  assert.equal(grouped.Winter[0].title, "Computer System Architecture");
  assert.equal(grouped.secondMakeup.length, 0);
});

test("deduplicates mandatory candidates while retaining every reason", () => {
  const candidates = buildMandatoryCandidates(
    ["CSEN 601"],
    ["CSEN 601", "MATH 501"],
    [],
    buildCourseMap(courses)
  );
  assert.deepEqual(candidates[0].reasons, ["failed", "unattended"]);
  assert.equal(candidates.length, 2);
});

test("excludes approved mandatory-course removals", () => {
  const candidates = buildMandatoryCandidates(
    ["CSEN 601"],
    ["MATH 501"],
    ["CSEN 601"],
    buildCourseMap(courses)
  );
  assert.deepEqual(
    candidates.map((candidate) => candidate.code),
    ["MATH 501"]
  );
});

test("accepts every required scheduling preference kind in priority order", () => {
  const parsed = updatePreferencesSchema.safeParse({
    termId: "6701a2b3c4d5e6f7a8b9c0d1",
    note: "Ranked preferences",
    ranked: [
      { kind: "preferDay", value: "Sunday", priority: 1 },
      { kind: "avoidDay", value: "Thursday", priority: 2 },
      {
        kind: "preferTimeRange",
        value: { startTime: "08:15", endTime: "09:45" },
        priority: 3,
      },
      {
        kind: "avoidTimeRange",
        value: { startTime: "15:45", endTime: "17:15" },
        priority: 4,
      },
      {
        kind: "preferGroup",
        value: { courseCode: "CSEN 601", groupNumber: 2 },
        priority: 5,
      },
      { kind: "dayOff", value: "Saturday", priority: 6 },
    ],
  });
  assert.equal(parsed.success, true);
});

test("rejects duplicate priorities and reversed time ranges", () => {
  const parsed = updatePreferencesSchema.safeParse({
    termId: "6701a2b3c4d5e6f7a8b9c0d1",
    ranked: [
      { kind: "preferDay", value: "Sunday", priority: 1 },
      {
        kind: "avoidTimeRange",
        value: { startTime: "17:15", endTime: "15:45" },
        priority: 1,
      },
    ],
  });
  assert.equal(parsed.success, false);
});

test("accepts a preferred group without a course code", () => {
  const parsed = updatePreferencesSchema.safeParse({
    termId: "6701a2b3c4d5e6f7a8b9c0d1",
    ranked: [
      { kind: "preferGroup", value: { courseCode: "  ", groupNumber: 3 }, priority: 1 },
      { kind: "preferGroup", value: { groupNumber: 4 }, priority: 2 },
    ],
  });
  assert.equal(parsed.success, true);
  if (!parsed.success) return;
  for (const preference of parsed.data.ranked) {
    assert.equal(preference.kind, "preferGroup");
    if (preference.kind === "preferGroup") {
      assert.equal(preference.value.courseCode, undefined);
    }
  }
});

test("rejects a preferred group without a positive group number", () => {
  const parsed = updatePreferencesSchema.safeParse({
    termId: "6701a2b3c4d5e6f7a8b9c0d1",
    ranked: [{ kind: "preferGroup", value: { groupNumber: 0 }, priority: 1 }],
  });
  assert.equal(parsed.success, false);
});

test("creates a valid PDF from the transcript DTO", async () => {
  const transcript: TranscriptResponse = {
    student: {
      studentId: "64-12345",
      fullName: "Mariam Hassan",
      major: "CS",
      gpa: 1.5,
      gpaBasis: { source: "record" },
    },
    academicYear: "2025/2026",
    attendedYears: ["2025/2026"],
    seasons: groupTranscriptBySeason(
      attempts,
      "2025/2026",
      buildCourseMap(courses)
    ),
  };
  const pdf = await createTranscriptPdf(transcript);
  assert.equal(Buffer.from(pdf.subarray(0, 4)).toString(), "%PDF");
  assert.ok(pdf.length > 500);
  const parsed = await PDFDocument.load(pdf);
  assert.equal(parsed.getTitle(), "Transcript 64-12345 2025/2026");
  assert.equal(
    parsed.getSubject(),
    "Mariam Hassan academic transcript for 2025/2026"
  );
  const pdfText = [...parsed.context.enumerateIndirectObjects()]
    .map(([, obj]) => obj)
    .filter((obj): obj is PDFRawStream => obj instanceof PDFRawStream)
    .flatMap((stream) => {
      const filter = stream.dict.get(PDFName.of("Filter"));
      const raw = (
        filter?.toString() === "/FlateDecode"
          ? inflateSync(stream.contents)
          : Buffer.from(stream.contents)
      ).toString("latin1");
      return [...raw.matchAll(/<([0-9A-Fa-f]+)>\s*Tj/g)].map((match) =>
        Buffer.from(match[1], "hex").toString("latin1")
      );
    })
    .join("\n");
  assert.match(pdfText, /Cumulative GPA: 1\.50/);
});

test("creates one PDF covering every attended year and accepts academicYear=all", async () => {
  const years = [...new Set(attempts.map((attempt) => attempt.academicYear))].sort((a, b) => b.localeCompare(a));
  const pdf = await createTranscriptPdf({
    student: { studentId: "64-12345", fullName: "Mariam Hassan", major: "CS", gpa: 1.5, gpaBasis: { source: "record" } },
    attendedYears: years,
    years: years.map((academicYear) => ({ academicYear, seasons: groupTranscriptBySeason(attempts, academicYear, buildCourseMap(courses)) })),
  });
  const parsed = await PDFDocument.load(pdf);
  assert.equal(parsed.getTitle(), "Transcript 64-12345 all years");
  assert.equal(transcriptQuerySchema.safeParse({ academicYear: "all" }).success, true);
  assert.equal(transcriptPdfQuerySchema.safeParse({ academicYear: "all" }).success, true);
  assert.equal(transcriptQuerySchema.safeParse({ academicYear: "everything" }).success, false);
});

const advisingActor = {
  _id: "6701a2b3c4d5e6f7a8b9c201",
  fullName: "Student One",
  email: "student.one@student.guc.edu.eg",
  role: "advisingStudent",
  accountStatus: "active",
  studentId: "64-11111",
} as unknown as IUserDocument;

const otherStudent = {
  ...advisingActor,
  _id: "6701a2b3c4d5e6f7a8b9c202",
  fullName: "Student Two",
  email: "student.two@student.guc.edu.eg",
  studentId: "64-22222",
} as unknown as IUserDocument;

test("prevents an advising student from reading another student's history", async () => {
  const service = new AcademicHistoryService(
    {
      findByStudentId: async () => otherStudent,
    } as never,
    {} as never,
    {} as never,
    {} as never
  );

  await assert.rejects(
    service.getAcademicHistory("64-22222", advisingActor),
    AcademicAuthorizationError
  );
});

test("rejects preference updates after the advising deadline", async () => {
  const service = new AcademicHistoryService(
    {} as never,
    {} as never,
    {
      findById: async () => ({
        advisingDeadline: new Date("2026-01-01T00:00:00.000Z"),
      }),
    } as never,
    {} as never
  );

  await assert.rejects(
    service.updatePreferences(
      "64-11111",
      {
        termId: "6701a2b3c4d5e6f7a8b9c0d1",
        ranked: [],
        note: "",
      },
      advisingActor,
      new Date("2026-10-06T00:00:00.000Z")
    ),
    AcademicDeadlineError
  );
});

test("allows preference updates through the advising deadline day in Cairo", async () => {
  let didUpdate = false;
  const service = new AcademicHistoryService(
    {
      updatePreferences: async () => {
        didUpdate = true;
        return true;
      },
    } as never,
    {} as never,
    {
      findById: async () => ({
        advisingDeadline: new Date("2026-01-01T00:00:00.000Z"),
      }),
    } as never,
    {} as never
  );

  await service.updatePreferences(
    "64-11111",
    {
      termId: "6701a2b3c4d5e6f7a8b9c0d1",
      ranked: [],
      note: "",
    },
    advisingActor,
    new Date("2026-01-01T21:59:59.999Z")
  );
  assert.equal(didUpdate, true);
});

test("does not return preferences from a different academic term", async () => {
  const storedTerm = new Types.ObjectId("6701a2b3c4d5e6f7a8b9c0d1");
  const requestedTerm = new Types.ObjectId("6701a2b3c4d5e6f7a8b9c0d2");
  const target = {
    ...otherStudent,
    major: "CS",
    gpa: 2.7,
    currentSemester: 7,
    academicRecord: {
      completedHours: 90,
      completed: [],
      current: [],
      remaining: [],
      failed: [],
      unattended: [],
    },
    preferences: {
      term: storedTerm,
      ranked: [{ kind: "dayOff", value: "Thursday", priority: 1 }],
      note: "Old term",
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    },
  } as unknown as IUserDocument;
  const advisor = {
    ...advisingActor,
    role: "advisor",
    studentId: undefined,
    inAdvisingSystem: true,
  } as unknown as IUserDocument;
  const service = new AcademicHistoryService(
    {
      findByStudentId: async () => target,
    } as never,
    {} as never,
    {
      findById: async () => ({
        _id: requestedTerm,
        advisingDeadline: new Date("2027-01-01T00:00:00.000Z"),
      }),
    } as never,
    {} as never
  );

  const preferences = await service.getPreferences(
    "64-22222",
    advisor,
    requestedTerm.toString()
  );
  assert.deepEqual(preferences.ranked, []);
  assert.equal(preferences.note, "");
  assert.equal(preferences.updatedAt, null);
});

test("rejects an explicitly requested preference term that does not exist", async () => {
  const requestedTerm = "6701a2b3c4d5e6f7a8b9c0d2";
  const target = {
    ...otherStudent,
    major: "CS",
    gpa: 2.7,
    currentSemester: 7,
    academicRecord: {
      completedHours: 90,
      completed: [],
      current: [],
      remaining: [],
      failed: [],
      unattended: [],
    },
  } as unknown as IUserDocument;
  const advisor = {
    ...advisingActor,
    role: "advisor",
    studentId: undefined,
    inAdvisingSystem: true,
  } as unknown as IUserDocument;
  const service = new AcademicHistoryService(
    {
      findByStudentId: async () => target,
    } as never,
    {} as never,
    { findById: async () => null } as never,
    {} as never
  );

  await assert.rejects(
    service.getPreferences("64-22222", advisor, requestedTerm),
    AcademicNotFoundError
  );
});

test("does not apply removals from every term when no advising term exists", async () => {
  let queriedRemovals = false;
  const target = {
    ...otherStudent,
    major: "CS",
    gpa: 2.7,
    currentSemester: 7,
    assignedAdvisorId: null,
    academicRecord: {
      completedHours: 90,
      completed: [],
      current: [],
      remaining: [],
      failed: ["CSEN 601"],
      unattended: [],
    },
  } as unknown as IUserDocument;
  const advisor = {
    ...advisingActor,
    role: "advisor",
    studentId: undefined,
    inAdvisingSystem: true,
  } as unknown as IUserDocument;
  const service = new AcademicHistoryService(
    {
      findByStudentId: async () => target,
    } as never,
    { findByCodes: async () => [] } as never,
    { findAdvisingTerm: async () => null } as never,
    {
      findApprovedCourseCodes: async () => {
        queriedRemovals = true;
        return [];
      },
    } as never
  );

  const history = await service.getAcademicHistory("64-22222", advisor);
  assert.equal(queriedRemovals, false);
  assert.equal(history.mandatoryCandidates.length, 1);
});

test("paginates the requested course-history section on the server", async () => {
  const target = {
    ...otherStudent,
    major: "CS",
    gpa: 2.7,
    currentSemester: 7,
    assignedAdvisorId: null,
    academicRecord: {
      completedHours: 90,
      completed: Array.from({ length: 12 }, (_, index) => ({
        code: `CSEN ${300 + index}`,
        grade: "B",
        academicYear: "2025/2026",
        season: "Winter",
      })),
      current: ["CSEN 704"],
      remaining: ["CSEN 901"],
      failed: [],
      unattended: [],
    },
  } as unknown as IUserDocument;
  const advisor = {
    ...advisingActor,
    role: "advisor",
    studentId: undefined,
    inAdvisingSystem: true,
  } as unknown as IUserDocument;
  const service = new AcademicHistoryService(
    {
      findByStudentId: async () => target,
    } as never,
    { findByCodes: async () => [] } as never,
    { findAdvisingTerm: async () => null } as never,
    {} as never
  );

  const history = await service.getAcademicHistory(
    "64-22222",
    advisor,
    undefined,
    2,
    10,
    "completed"
  );
  assert.equal(history.completed.length, 2);
  assert.equal(history.current.length, 0);
  assert.equal(history.remaining.length, 0);
  assert.deepEqual(history.counts, {
    current: 1,
    completed: 12,
    remaining: 1,
  });
  assert.deepEqual(history.pagination, {
    section: "completed",
    page: 2,
    pageSize: 10,
    totalItems: 12,
    totalPages: 2,
  });
});

test("allows a normal student to view their own academic history and transcript, but not preferences or other students", async () => {
  const normalActor = {
    ...advisingActor,
    role: "normalStudent",
    studentId: "64-33333",
    major: "CS",
    gpa: 2.5,
    currentSemester: 7,
    assignedAdvisorId: null,
    academicRecord: {
      completedHours: 110,
      completed: [
        { code: "CSEN 601", grade: "A", academicYear: "2025/2026", season: "Winter" },
      ],
      current: ["CSEN 704"],
      remaining: ["CSEN 901"],
      failed: [],
      unattended: [],
    },
  } as unknown as IUserDocument;
  const service = new AcademicHistoryService(
    {
      findByStudentId: async (id: string) =>
        id === "64-33333" ? normalActor : otherStudent,
    } as never,
    { findByCodes: async () => [] } as never,
    { findAdvisingTerm: async () => null } as never,
    {} as never
  );

  const history = await service.getAcademicHistory("64-33333", normalActor);
  assert.equal(history.student.studentId, "64-33333");
  assert.equal(history.counts.completed, 1);

  const transcript = await service.getTranscript("64-33333", "2025/2026", normalActor);
  assert.equal(transcript.academicYear, "2025/2026");
  assert.equal(transcript.seasons.Winter.length, 1);

  await assert.rejects(
    service.getAcademicHistory("64-22222", normalActor),
    AcademicAuthorizationError
  );
  await assert.rejects(
    service.getPreferences("64-33333", normalActor),
    AcademicNotFoundError
  );
});

test("allows staff to read an advising student's preferences even when academicRecord is incomplete", async () => {
  const incompleteTarget = {
    ...otherStudent,
    major: undefined,
    gpa: undefined,
    currentSemester: undefined,
    academicRecord: undefined,
    preferences: { ranked: [], note: "", updatedAt: null },
  } as unknown as IUserDocument;
  const advisor = {
    ...advisingActor,
    role: "advisor",
    studentId: undefined,
    inAdvisingSystem: true,
  } as unknown as IUserDocument;
  const service = new AcademicHistoryService(
    { findByStudentId: async () => incompleteTarget } as never,
    {} as never,
    { findAdvisingTerm: async () => null } as never,
    {} as never
  );

  const prefs = await service.getPreferences("64-22222", advisor);
  assert.equal(prefs.studentId, "64-22222");
  assert.deepEqual(prefs.ranked, []);
});


test("calculates a credit-weighted GUC GPA from grades, counting only the latest attempt of a repeated course", () => {
  const map = buildCourseMap([
    { code: "CSEN 102", title: "A", creditHours: 6, prerequisites: [], offeringSeasons: [] },
    { code: "CSEN 202", title: "B", creditHours: 6, prerequisites: [], offeringSeasons: [] },
    { code: "CSEN 401", title: "C", creditHours: 4, prerequisites: [], offeringSeasons: [] },
    { code: "MATH 501", title: "D", creditHours: 4, prerequisites: [], offeringSeasons: [] },
  ]);
  const result = calculateCumulativeGpa([
    { code: "CSEN 102", grade: "A", academicYear: "2023/2024", season: "Winter" },
    { code: "CSEN 202", grade: "A-", academicYear: "2023/2024", season: "Spring" },
    { code: "CSEN 401", grade: "B+", academicYear: "2024/2025", season: "Spring" },
    { code: "MATH 501", grade: "F", academicYear: "2024/2025", season: "Winter" },
    { code: "MATH 501", grade: "C", academicYear: "2024/2025", season: "firstMakeup" },
    { code: "UNKNOWN 1", grade: "A", academicYear: "2024/2025", season: "Winter" },
    { code: "CSEN 102", grade: "Pass", academicYear: "2022/2023", season: "Winter" },
  ], map);
  // (1.0*6 + 1.3*6 + 1.7*4 + 3.0*4) / 20 = 32.6 / 20 = 1.63
  assert.deepEqual(result, { gpa: 1.63, hours: 20, courses: 4 });
  assert.equal(gradePoints("a+"), 0.7);
  assert.equal(gradePoints("FA"), 5);
  assert.equal(gradePoints("2.3"), 2.3);
  assert.equal(gradePoints("Pass"), null);
  assert.equal(calculateCumulativeGpa([], map), null);
});
