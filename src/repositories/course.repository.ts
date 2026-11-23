import { connectToDatabase } from "@/lib/db";
import { Course, type ICourseDocument } from "@/models/Course";
import {
  COURSE_CODE_ARRAY_REFERENCES,
  COURSE_CODE_FIELD_REFERENCES,
} from "@/utils/courseCodeReferences";
import type { CourseCatalogueInput, CourseCatalogueItem } from "@/types/course.types";
import { calculateTotalCourseHours } from "@/utils/course.utils";
import mongoose, { Types, type ClientSession } from "mongoose";

export type CourseDeleteResult =
  | { kind: "not-found" }
  | { kind: "deleted" }
  | { kind: "referenced"; references: string[] };

type CourseReadFields = Pick<
  ICourseDocument,
  | "code"
  | "title"
  | "lectureHours"
  | "tutorialHours"
  | "labHours"
  | "totalHours"
  | "creditHours"
  | "courseType"
  | "faculty"
  | "placements"
  | "offeringSeasons"
  | "prerequisites"
> & { _id: { toString(): string } };

const COURSE_CODE_REFERENCE_COLLECTIONS = [
  ...new Set([
    ...COURSE_CODE_ARRAY_REFERENCES.map(({ collection }) => collection),
    ...COURSE_CODE_FIELD_REFERENCES.map(({ collection }) => collection),
  ]),
];

async function existingCollections(
  database: NonNullable<typeof mongoose.connection.db>,
  names: string[]
): Promise<Set<string>> {
  const collections = await database
    .listCollections({}, { nameOnly: true })
    .toArray();
  const requested = new Set(names);
  return new Set(
    collections
      .map(({ name }) => name)
      .filter((name) => requested.has(name))
  );
}

function toCourseItem(course: CourseReadFields): CourseCatalogueItem {
  return {
    id: course._id.toString(),
    code: course.code,
    title: course.title,
    totalHours: course.totalHours,
    lectureHours: course.lectureHours,
    tutorialHours: course.tutorialHours,
    labHours: course.labHours,
    creditHours: course.creditHours,
    courseType: course.courseType,
    faculty: course.faculty,
    placements: course.placements.map(({ major, semester, semesterEnd }) => ({
      major,
      semester,
      ...(semesterEnd === undefined ? {} : { semesterEnd }),
    })),
    offeringSeasons: [...course.offeringSeasons],
    prerequisites: [...course.prerequisites],
  };
}

async function renameCourseCodeReferences(
  database: NonNullable<typeof mongoose.connection.db>,
  fromCode: string,
  toCode: string,
  session: ClientSession,
  collections: ReadonlySet<string>
): Promise<void> {
  for (const reference of COURSE_CODE_ARRAY_REFERENCES) {
    if (!collections.has(reference.collection)) continue;
    await database.collection(reference.collection).updateMany(
      { [reference.matchPath]: fromCode },
      { $set: { [reference.updatePath]: toCode } },
      {
        session,
        arrayFilters: [{ [reference.arrayFilterPath]: fromCode }],
      }
    );
  }

  for (const reference of COURSE_CODE_FIELD_REFERENCES) {
    if (!collections.has(reference.collection)) continue;
    await database.collection(reference.collection).updateMany(
      { [reference.matchPath]: fromCode },
      { $set: { [reference.updatePath]: toCode } },
      { session }
    );
  }
}

interface CourseReferenceCheck {
  label: string;
  collection: string;
  filter: Record<string, unknown>;
}

function courseReferenceChecks(
  id: Types.ObjectId,
  code: string
): CourseReferenceCheck[] {
  return [
    {
      label: "Course prerequisites",
      collection: "courses",
      filter: { _id: { $ne: id }, prerequisites: code },
    },
    {
      label: "Course offerings",
      collection: "course_offerings",
      filter: { $or: [{ courseId: id }, { courseCode: code }] },
    },
    {
      label: "Schedule templates",
      collection: "schedule_templates",
      filter: { "slots.courseCode": code },
    },
    {
      label: "Student schedules",
      collection: "schedules",
      filter: { $or: [{ "assignedSlots.courseCode": code }, { selectedCourses: code }, { "selectedCourses.courseCode": code }] },
    },
    {
      label: "Schedule swap requests",
      collection: "schedule_swap_requests",
      filter: { registeredCourseCodes: code },
    },
    {
      label: "Slot-change requests",
      collection: "slot_change_requests",
      filter: { courseCode: code },
    },
    {
      label: "Student academic records or preferences",
      collection: "users",
      filter: {
        $or: [
          { "academicRecord.completed.code": code },
          { "academicRecord.current": code },
          { "academicRecord.remaining": code },
          { "academicRecord.failed": code },
          { "academicRecord.unattended": code },
          { "preferences.ranked.value.courseCode": code },
        ],
      },
    },
    {
      label: "Mandatory-course removal requests",
      collection: "mandatory_course_removal_requests",
      filter: { $or: [{ courseId: id }, { courseCode: code }] },
    },
    {
      label: "Extra-hours requests",
      collection: "extra_hours_requests",
      filter: { $or: [{ "courses.courseId": id }, { "courses.code": code }] },
    },
    {
      label: "Graduation plans",
      collection: "graduation_plans",
      filter: { "terms.courses": code },
    },
    {
      label: "Exit-exam requests",
      collection: "exit_exam_requests",
      filter: { $or: [{ courseId: id }, { courseCode: code }] },
    },
  ];
}

export class CourseRepository {
  async findAll(): Promise<CourseCatalogueItem[]> {
    await connectToDatabase();
    const courses = await Course.find().sort({ code: 1 }).lean().exec();
    return courses.map(toCourseItem);
  }

  async findById(id: string): Promise<CourseCatalogueItem | null> {
    await connectToDatabase();
    if (!Types.ObjectId.isValid(id)) return null;
    const course = await Course.findById(id).lean().exec();
    return course ? toCourseItem(course) : null;
  }

  async findByCode(code: string, excludingId?: string): Promise<boolean> {
    await connectToDatabase();
    const filter: Record<string, unknown> = { code: code.trim() };
    if (excludingId && Types.ObjectId.isValid(excludingId)) {
      filter._id = { $ne: new Types.ObjectId(excludingId) };
    }
    return (await Course.exists(filter).exec()) !== null;
  }

  async findExistingCodes(codes: string[]): Promise<string[]> {
    await connectToDatabase();
    const normalizedCodes = [...new Set(codes.map((code) => code.trim()))];
    if (normalizedCodes.length === 0) return [];
    const courses = await Course.find({ code: { $in: normalizedCodes } })
      .select({ code: 1, _id: 0 })
      .lean()
      .exec();
    return courses.map((course) => course.code);
  }

  async create(input: CourseCatalogueInput): Promise<CourseCatalogueItem> {
    await connectToDatabase();
    const course = await Course.create({
      ...input,
      totalHours: calculateTotalCourseHours(input),
    });
    return toCourseItem(course);
  }

  async importMany(inputs: CourseCatalogueInput[]): Promise<void> {
    const connection = await connectToDatabase();
    const session = await connection.startSession();
    try {
      await session.withTransaction(async () => {
        await Course.bulkWrite(inputs.map(input => ({
          updateOne: {
            filter: { code: input.code },
            update: {
              $set: { ...input, totalHours: calculateTotalCourseHours(input) },
              $setOnInsert: { createdAt: new Date() },
            },
            upsert: true,
          },
        })), { ordered: true, session });
      });
    } finally {
      await session.endSession();
    }
  }

  async update(
    id: string,
    input: CourseCatalogueInput
  ): Promise<CourseCatalogueItem | null> {
    const connection = await connectToDatabase();
    if (!Types.ObjectId.isValid(id)) return null;
    const database = connection.connection.db;
    if (!database) throw new Error("MongoDB database handle is unavailable");
    const collections = await existingCollections(
      database,
      COURSE_CODE_REFERENCE_COLLECTIONS
    );
    const courseId = new Types.ObjectId(id);
    const session = await connection.startSession();

    try {
      return await session.withTransaction(async () => {
        const existing = await Course.findById(courseId).session(session).exec();
        if (!existing) return null;

        if (existing.code !== input.code) {
          await renameCourseCodeReferences(
            database,
            existing.code,
            input.code,
            session,
            collections
          );
        }

        const updated = await Course.findByIdAndUpdate(
          courseId,
          {
            $set: {
              ...input,
              totalHours: calculateTotalCourseHours(input),
            },
          },
          { new: true, runValidators: true, session }
        ).exec();
        return updated ? toCourseItem(updated) : null;
      });
    } finally {
      await session.endSession();
    }
  }

  async delete(id: string): Promise<CourseDeleteResult> {
    const connection = await connectToDatabase();
    if (!Types.ObjectId.isValid(id)) return { kind: "not-found" };
    const database = connection.connection.db;
    if (!database) throw new Error("MongoDB database handle is unavailable");
    const collections = await existingCollections(
      database,
      COURSE_CODE_REFERENCE_COLLECTIONS
    );
    const courseId = new Types.ObjectId(id);
    const session = await connection.startSession();

    try {
      const outcome = await session.withTransaction(async () => {
        const course = await Course.findById(courseId).session(session).exec();
        if (!course) return { kind: "not-found" } as const;

        const checks = courseReferenceChecks(courseId, course.code);
        const counts: number[] = [];
        for (const { collection, filter } of checks) {
          counts.push(
            collections.has(collection)
              ? await database
                  .collection(collection)
                  .countDocuments(filter, { session })
              : 0
          );
        }
        const references = checks
          .filter((_, index) => counts[index] > 0)
          .map(({ label }) => label);

        if (references.length > 0) {
          return { kind: "referenced", references } as const;
        }

        await Course.deleteOne({ _id: courseId }, { session }).exec();
        return { kind: "deleted" } as const;
      });
      return outcome ?? { kind: "not-found" };
    } finally {
      await session.endSession();
    }
  }

  async findByCodes(codes: string[]): Promise<ICourseDocument[]> {
    await connectToDatabase();
    const normalizedCodes = [...new Set(codes.map((code) => code.trim()))];
    if (normalizedCodes.length === 0) return [];
    return Course.find({ code: { $in: normalizedCodes } }).exec();
  }
}

export const courseRepository = new CourseRepository();
