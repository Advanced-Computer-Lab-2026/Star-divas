import mongoose from "mongoose";
import { MET_DMET_CURRICULUM } from "@/data/metDmetCurriculum";
import { calculateTotalCourseHours } from "@/utils/course.utils";
import { validateCurriculumImport } from "@/validators/courseCurriculum.validator";

function requireMongoUri(): string {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) throw new Error("MONGODB_URI is required to import the curriculum");
  return uri;
}

const uri = requireMongoUri();
if (process.env.COURSE_CURRICULUM_IMPORT_CONFIRM !== "met-dmet-curriculum") {
  throw new Error(
    "Set COURSE_CURRICULUM_IMPORT_CONFIRM=met-dmet-curriculum to confirm the target database may be updated"
  );
}

const validation = validateCurriculumImport(MET_DMET_CURRICULUM);
if (validation.errors.length > 0) {
  console.error("Curriculum import rejected; no rows were written:");
  for (const error of validation.errors) console.error(`- ${error}`);
  throw new Error(`${validation.errors.length} curriculum validation error(s)`);
}

for (const warning of validation.warnings) {
  console.warn(`Curriculum source warning: ${warning}`);
}

async function importCurriculum(): Promise<void> {
  await mongoose.connect(uri);
  try {
    const database = mongoose.connection.db;
    if (!database) throw new Error("MongoDB connection did not expose a database");
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const timestamp = new Date();
        await database.collection("courses").bulkWrite(
          validation.rows.map((row) => ({
            updateOne: {
              filter: { code: row.code },
              update: {
                $set: {
                  code: row.code,
                  title: row.title,
                  lectureHours: row.lectureHours,
                  tutorialHours: row.tutorialHours,
                  labHours: row.labHours,
                  totalHours: calculateTotalCourseHours(row),
                  creditHours: row.creditHours,
                  courseType: row.courseType,
                  faculty: row.faculty,
                  placements: row.placements,
                  offeringSeasons: row.offeringSeasons,
                  prerequisites: row.prerequisites,
                  updatedAt: timestamp,
                },
                $setOnInsert: { createdAt: timestamp },
              },
              upsert: true,
            },
          })),
          { ordered: true, session }
        );
      });
    } finally {
      await session.endSession();
    }

    const savedCourses = await database
      .collection("courses")
      .find({ code: { $in: validation.rows.map(({ code }) => code) } })
      .toArray();
    const savedByCode = new Map(savedCourses.map((course) => [course.code, course]));
    const mismatches = validation.rows.flatMap((row) => {
      const saved = savedByCode.get(row.code);
      if (!saved) return [`${row.code}: missing after import`];

      const actual = {
        title: saved.title,
        lectureHours: saved.lectureHours,
        tutorialHours: saved.tutorialHours,
        labHours: saved.labHours,
        totalHours: saved.totalHours,
        creditHours: saved.creditHours,
        courseType: saved.courseType,
        faculty: saved.faculty,
        placements: saved.placements.map(
          ({ major, semester, semesterEnd }: {
            major: string;
            semester: number;
            semesterEnd?: number;
          }) => ({
            major,
            semester,
            ...(semesterEnd === undefined ? {} : { semesterEnd }),
          })
        ),
        offeringSeasons: saved.offeringSeasons,
        prerequisites: saved.prerequisites,
      };
      const expected = {
        title: row.title,
        lectureHours: row.lectureHours,
        tutorialHours: row.tutorialHours,
        labHours: row.labHours,
        totalHours: calculateTotalCourseHours(row),
        creditHours: row.creditHours,
        courseType: row.courseType,
        faculty: row.faculty,
        placements: row.placements,
        offeringSeasons: row.offeringSeasons,
        prerequisites: row.prerequisites,
      };
      return JSON.stringify(actual) === JSON.stringify(expected)
        ? []
        : [`${row.code}: saved values do not match the validated curriculum`];
    });
    if (mismatches.length > 0) {
      throw new Error(`Database verification failed: ${mismatches.join("; ")}`);
    }
    console.log(`Verified ${savedCourses.length} imported course records.`);
  } finally {
    await mongoose.disconnect();
  }
  console.log(
    `Imported ${validation.rows.length} curriculum courses. Existing codes were updated without duplicates.`
  );
  console.log(
    "Credit hours are calculated from contact hours; offering seasons not specified in the curriculum remain unset."
  );
}

void importCurriculum();
