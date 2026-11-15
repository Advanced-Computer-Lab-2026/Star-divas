import { MongoClient, ObjectId } from "mongodb";

const apply = process.argv.includes("--apply");
const fixtureTag = "graduation-planning-v1";
const studentId = "64-10001";
const academicYear = "2026/2027";
if (!process.env.MONGODB_URI) throw new Error("Provide MONGODB_URI, for example using --env-file=.env.local.");
if (apply && process.env.GRADUATION_FIXTURE_CONFIRM !== "graduation-planning") {
  throw new Error("Set GRADUATION_FIXTURE_CONFIRM=graduation-planning before applying this fixture.");
}

const offeringSeasons = ["Winter", "Spring", "SummerRound1"];
const courseDefinitions = [
  { code: "GPLN 701", title: "Graduation test: Systems Foundations", creditHours: 3, offeringSeasons: ["Winter"], prerequisites: [] },
  { code: "GPLN 702", title: "Graduation test: Research Foundations", creditHours: 3, offeringSeasons, prerequisites: [] },
  { code: "GPLN 703", title: "Graduation test: Design Foundations", creditHours: 3, offeringSeasons, prerequisites: [] },
  { code: "GPLN 704", title: "Graduation test: Project Foundations", creditHours: 4, offeringSeasons: ["Winter"], prerequisites: [] },
  { code: "GPLN 801", title: "Graduation test: Systems Development", creditHours: 3, offeringSeasons, prerequisites: ["GPLN 701"] },
  { code: "GPLN 802", title: "Graduation test: Research Development", creditHours: 3, offeringSeasons: ["Spring"], prerequisites: ["GPLN 702"] },
  { code: "GPLN 803", title: "Graduation test: Design Development", creditHours: 4, offeringSeasons, prerequisites: ["GPLN 703"] },
  { code: "GPLN 804", title: "Graduation test: Project Development", creditHours: 4, offeringSeasons: ["Spring"], prerequisites: ["GPLN 704"] },
];
const baseSeasons = {
  "CSEN 704": offeringSeasons,
  "DMET 706": offeringSeasons,
  "MATH 501": offeringSeasons,
};
const roadmap = [
  { season: "Winter", courses: ["CSEN 704", "MATH 501", "GPLN 701", "GPLN 702", "GPLN 703", "GPLN 704"] },
  { season: "Spring", courses: ["DMET 706", "GPLN 801", "GPLN 802", "GPLN 803", "GPLN 804"] },
  { season: "Summer", courses: [] },
];
const expectedCodes = roadmap.flatMap(term => term.courses);
const date = value => new Date(`${value}T00:00:00.000Z`);
const dateOnly = value => new Date(value).toISOString().slice(0, 10);
const serves = (seasons, season) => seasons.some(value => value === season || (season === "Summer" && value.startsWith("Summer")));

const client = new MongoClient(process.env.MONGODB_URI);
try {
  await client.connect();
  const db = client.db();
  async function inspect(session) {
    const options = session ? { session } : {};
    const student = await db.collection("users").findOne({ studentId, role: "advisingStudent", accountStatus: "active" },
      { ...options, projection: { studentId: 1, academicRecord: 1 } });
    if (!student?.academicRecord) throw new Error(`The existing advising student ${studentId} must have an academic record.`);
    const record = student.academicRecord;
    const fixtureCodes = courseDefinitions.map(course => course.code);
    if ((record.current ?? []).some(code => fixtureCodes.includes(code)) || (record.completed ?? []).some(attempt => fixtureCodes.includes(attempt.code))) {
      throw new Error("This student has started or completed fixture courses. Review their progress before reseeding; no records were changed.");
    }
    const remaining = [...new Set([...(record.remaining ?? []), ...(record.failed ?? []), ...(record.unattended ?? [])])];
    if (remaining.some(code => !expectedCodes.includes(code))) {
      throw new Error("The student's remaining courses changed. Review them before extending this fixture; no records were changed.");
    }
    for (const code of Object.keys(baseSeasons)) {
      if (!remaining.includes(code)) throw new Error(`Expected ${code} among this student's remaining/failed courses. No academic history was changed.`);
    }
    const courses = await db.collection("courses").find({ code: { $in: expectedCodes } }, options).toArray();
    for (const code of Object.keys(baseSeasons)) {
      const course = courses.find(row => row.code === code);
      if (!course || course.creditHours !== 4) throw new Error(`Expected a four-hour catalogue entry for ${code}. Existing catalogue data was preserved.`);
      if (course.offeringSeasons?.length && !baseSeasons[code].every(season => course.offeringSeasons.includes(season))) {
        throw new Error(`${code} has nonempty offering-season settings that differ from this fixture. They were not overwritten.`);
      }
    }
    for (const definition of courseDefinitions) {
      const existing = courses.find(row => row.code === definition.code);
      if (existing && existing.fixtureTag !== fixtureTag) throw new Error(`${definition.code} already exists outside this fixture. It was preserved.`);
    }
    const terms = await db.collection("terms").find({ academicYear }, options).toArray();
    const winter = terms.find(term => term.season === "Winter"), spring = terms.find(term => term.season === "Spring");
    if (!winter || !spring) throw new Error("Configure the existing Winter and Spring 2026/2027 terms first.");
    if (dateOnly(winter.termStart) !== "2026-10-01" || dateOnly(spring.termEnd) > "2027-06-30") {
      throw new Error("The configured dates differ from this fixture's one-year planning window. Existing term dates were preserved.");
    }
    const summer = terms.find(term => term.season === "Summer");
    if (summer && (dateOnly(summer.termStart) <= dateOnly(spring.termEnd) || dateOnly(summer.termEnd) >= "2027-10-01")) {
      throw new Error("The existing Summer term does not fit the planning window. It was preserved.");
    }
    if (!summer) {
      const overlap = await db.collection("terms").findOne({ termStart: { $lte: new Date("2027-09-30T23:59:59Z") }, termEnd: { $gte: date("2027-07-01") } }, options);
      if (overlap) throw new Error("Another term overlaps the proposed Summer dates. No term was changed.");
    }
    const offerings = await db.collection("course_offerings").find({ term: { $in: terms.map(term => term._id) }, courseCode: { $in: expectedCodes } }, options).toArray();
    for (const term of terms) for (const course of [...courseDefinitions, ...Object.entries(baseSeasons).map(([code, offeringSeasons]) => ({ code, offeringSeasons }))]) {
      if (!serves(course.offeringSeasons, term.season)) continue;
      const existing = offerings.find(row => row.courseCode === course.code && String(row.term) === String(term._id));
      if (existing && !existing.isPublished) throw new Error(`An unpublished ${course.code} offering already exists for ${term.season}. It was not overwritten or published.`);
    }
    return { student, courses, terms, offerings };
  }

  const before = await inspect();
  console.log(JSON.stringify({ mode: apply ? "apply" : "preview", studentId, newCourses: courseDefinitions.filter(course => !before.courses.some(row => row.code === course.code)).length,
    fillEmptyOfferingSeasons: Object.keys(baseSeasons).filter(code => !before.courses.find(course => course.code === code)?.offeringSeasons?.length),
    addSummerTerm: !before.terms.some(term => term.season === "Summer"), remainingCoursesToAdd: courseDefinitions.filter(course => !before.student.academicRecord.remaining?.includes(course.code)).map(course => course.code),
    samplePlan: roadmap.map(term => ({ ...term, creditHours: term.courses.reduce((total, code) => total + (courseDefinitions.find(course => course.code === code)?.creditHours ?? 4), 0) })) }, null, 2));

  if (apply) {
    const session = client.startSession();
    let counts;
    try {
      await session.withTransaction(async () => {
        const current = await inspect(session);
        const now = new Date();
        counts = { coursesCreated: 0, catalogueSeasonsFilled: 0, offeringsCreated: 0, termsCreated: 0, studentUpdated: false };
        let summer = current.terms.find(term => term.season === "Summer");
        if (!summer) {
          summer = { _id: new ObjectId(), academicYear, season: "Summer", termStart: date("2027-07-01"), termEnd: date("2027-09-30"),
            teachingStart: date("2027-07-04"), teachingEnd: date("2027-09-15"), advisingDeadline: date("2027-07-03"), swapDeadline: date("2027-07-10"),
            fixtureTag, createdAt: now, updatedAt: now };
          await db.collection("terms").insertOne(summer, { session }); counts.termsCreated++;
        }
        const terms = [...current.terms.filter(term => term.season !== "Summer"), summer];
        const courses = [...current.courses];
        for (const definition of courseDefinitions) {
          if (courses.some(course => course.code === definition.code)) continue;
          const course = { _id: new ObjectId(), ...definition, lectureHours: 2, tutorialHours: definition.creditHours - 2, labHours: 0, totalHours: definition.creditHours,
            courseType: "core", faculty: "MET", placements: [{ major: "CS", semester: Number(definition.code.slice(-3, -2)) }, { major: "DMET", semester: Number(definition.code.slice(-3, -2)) }],
            fixtureTag, createdAt: now, updatedAt: now };
          await db.collection("courses").insertOne(course, { session }); courses.push(course); counts.coursesCreated++;
        }
        for (const [code, seasons] of Object.entries(baseSeasons)) {
          const course = courses.find(course => course.code === code);
          if (course.offeringSeasons?.length) continue;
          await db.collection("courses").updateOne({ _id: course._id, $or: [{ offeringSeasons: { $size: 0 } }, { offeringSeasons: { $exists: false } }, { offeringSeasons: null }] },
            { $set: { offeringSeasons: seasons, updatedAt: now } }, { session });
          course.offeringSeasons = seasons; counts.catalogueSeasonsFilled++;
        }
        const days = ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"];
        const times = [["08:15", "09:45"], ["10:00", "11:30"], ["12:00", "13:30"], ["14:00", "15:30"]];
        for (const term of terms) {
          let ordinal = 0;
          for (const course of courses.filter(course => serves(course.offeringSeasons ?? [], term.season))) {
            const position = ordinal++;
            if (current.offerings.some(row => row.courseCode === course.code && String(row.term) === String(term._id))) continue;
            const components = [["lecture", course.lectureHours], ["tutorial", course.tutorialHours], ["lab", course.labHours]].filter(([, hours]) => hours > 0);
            const [startTime, endTime] = times[position % times.length];
            const slots = components.map(([type], index) => ({ slotId: `GPLAN-${term.season}-${course.code.replaceAll(" ", "")}-${type}-91`, type, groupNumber: 91,
              day: days[(Math.floor(position / times.length) * 2 + index) % days.length], startTime, endTime,
              room: `Graduation test ${course.code} ${type}`, maxCapacity: 30, assignedCount: 0, remainingCapacity: 30 }));
            await db.collection("course_offerings").insertOne({ _id: new ObjectId(), term: term._id, academicYear, season: term.season,
              courseId: course._id, courseCode: course.code, isPublished: true, slots,
              instructors: [`Graduation test instructor ${course.code}`], eligibleCohorts: ["CS", "DMET"].flatMap(major => [7, 8, 9, 10].map(semester => ({ major, semester }))),
              fixtureTag, createdAt: now, updatedAt: now }, { session }); counts.offeringsCreated++;
          }
        }
        const missing = courseDefinitions.map(course => course.code).filter(code => !current.student.academicRecord.remaining?.includes(code));
        if (missing.length) {
          await db.collection("users").updateOne({ _id: current.student._id, role: "advisingStudent" },
            { $addToSet: { "academicRecord.remaining": { $each: missing } }, $set: { updatedAt: now } }, { session }); counts.studentUpdated = true;
        }
      });
    } finally { await session.endSession(); }
    console.log(JSON.stringify({ applied: true, ...counts, studentId, fixtureTag }));
  }
} finally { await client.close(); }
