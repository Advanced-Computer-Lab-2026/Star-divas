import mongoose from "mongoose";

const uri = process.env.MONGODB_URI?.trim();
if (!uri) throw new Error("MONGODB_URI is required");
if (process.env.DB_INTEGRITY_REPAIR_CONFIRM !== "repair-schedule-integrity") {
  throw new Error(
    "Refusing to change the database. Set DB_INTEGRITY_REPAIR_CONFIRM=repair-schedule-integrity.",
  );
}

await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000 });
const session = await mongoose.startSession();
try {
  const database = mongoose.connection.db;
  const summary = await session.withTransaction(async () => {
    const collections = {
      courses: database.collection("courses"),
      terms: database.collection("terms"),
      offerings: database.collection("course_offerings"),
      templates: database.collection("schedule_templates"),
      schedules: database.collection("schedules"),
      users: database.collection("users"),
    };
    const [courses, terms, offerings] = await Promise.all([
      collections.courses.find({}, { session }).toArray(),
      collections.terms.find({}, { session }).toArray(),
      collections.offerings.find({}, { session }).toArray(),
    ]);
    const courseIds = new Set(courses.map((row) => String(row._id)));
    const termIds = new Set(terms.map((row) => String(row._id)));
    const coursesByCode = new Map(courses.map((row) => [row.code, row]));

    const repairedOfferingIds = [];
    const invalidOfferings = [];
    for (const offering of offerings) {
      const missingTerm = !termIds.has(String(offering.term));
      const missingCourse = !courseIds.has(String(offering.courseId));
      const canonicalCourse = coursesByCode.get(offering.courseCode);
      if (!missingTerm && missingCourse && canonicalCourse) {
        await collections.offerings.updateOne(
          { _id: offering._id },
          { $set: { courseId: canonicalCourse._id } },
          { session },
        );
        repairedOfferingIds.push(String(offering._id));
      } else if (missingTerm || missingCourse) {
        invalidOfferings.push(offering);
      }
    }

    const invalidPairs = invalidOfferings.map((offering) => ({
      term: offering.term,
      courseCode: offering.courseCode,
    }));
    const dependencyQuery = invalidPairs.length
      ? { $or: invalidPairs.map((pair) => ({ term: pair.term, "slots.courseCode": pair.courseCode })) }
      : null;
    const scheduleDependencyQuery = invalidPairs.length
      ? { $or: invalidPairs.map((pair) => ({ term: pair.term, "assignedSlots.courseCode": pair.courseCode })) }
      : null;
    const invalidTemplates = dependencyQuery
      ? await collections.templates.find(dependencyQuery, { session }).toArray()
      : [];
    const invalidSchedules = scheduleDependencyQuery
      ? await collections.schedules.find(scheduleDependencyQuery, { session }).toArray()
      : [];
    const affectedStudentIds = [...new Set(invalidSchedules.map((row) => row.studentId))];

    if (invalidTemplates.length) {
      await collections.templates.deleteMany(
        { _id: { $in: invalidTemplates.map((row) => row._id) } },
        { session },
      );
    }
    if (invalidSchedules.length) {
      await collections.schedules.deleteMany(
        { _id: { $in: invalidSchedules.map((row) => row._id) } },
        { session },
      );
    }
    if (invalidOfferings.length) {
      await collections.offerings.deleteMany(
        { _id: { $in: invalidOfferings.map((row) => row._id) } },
        { session },
      );
    }

    for (const studentId of affectedStudentIds) {
      const fallback = await collections.schedules.findOne(
        { studentId, studentType: "normalStudent", status: "processed", studyGroup: { $type: "number" } },
        { session, sort: { updatedAt: -1 } },
      );
      if (fallback) {
        await collections.users.updateOne(
          { studentId, role: "normalStudent" },
          { $set: {
            studyGroup: fallback.studyGroup,
            workflowStatus: "scheduleAssigned",
            workflowUpdatedAt: fallback.updatedAt ?? new Date(),
          } },
          { session },
        );
      } else {
        await collections.users.updateOne(
          { studentId, role: "normalStudent" },
          { $unset: { studyGroup: "", workflowStatus: "", workflowUpdatedAt: "" } },
          { session },
        );
      }
    }

    const advisingUsers = await collections.users.updateMany(
      { role: "advisingStudent", studyGroup: { $exists: true } },
      { $unset: { studyGroup: "" } },
      { session },
    );
    const advisingSchedules = await collections.schedules.updateMany(
      { studentType: "advisingStudent", studyGroup: { $ne: null } },
      { $set: { studyGroup: null } },
      { session },
    );

    const remainingOfferings = await collections.offerings.find({}, { session }).toArray();
    const remainingSchedules = await collections.schedules.find({}, { session }).toArray();
    const slotKey = (term, courseCode, slotId) => `${String(term)}\u0000${courseCode}\u0000${slotId}`;
    const availableSlots = new Set();
    for (const offering of remainingOfferings) {
      for (const slot of offering.slots ?? []) {
        availableSlots.add(slotKey(offering.term, offering.courseCode, slot.slotId));
      }
    }
    const actualAssignments = new Map();
    for (const schedule of remainingSchedules) {
      for (const slot of schedule.assignedSlots ?? []) {
        const key = slotKey(schedule.term, slot.courseCode, slot.slotId);
        if (!availableSlots.has(key)) {
          throw new Error(
            `Schedule ${schedule._id} references missing offering slot ${slot.courseCode}/${slot.slotId}.`,
          );
        }
        actualAssignments.set(key, (actualAssignments.get(key) ?? 0) + 1);
      }
    }

    let reconciledSlots = 0;
    for (const offering of remainingOfferings) {
      const slots = (offering.slots ?? []).map((slot) => {
        const assignedCount = actualAssignments.get(
          slotKey(offering.term, offering.courseCode, slot.slotId),
        ) ?? 0;
        if (assignedCount > slot.maxCapacity) {
          throw new Error(
            `${offering.courseCode}/${slot.slotId} has ${assignedCount} assignments but capacity ${slot.maxCapacity}.`,
          );
        }
        if (slot.assignedCount !== assignedCount
          || slot.remainingCapacity !== slot.maxCapacity - assignedCount) {
          reconciledSlots += 1;
        }
        return {
          ...slot,
          assignedCount,
          remainingCapacity: slot.maxCapacity - assignedCount,
        };
      });
      await collections.offerings.updateOne(
        { _id: offering._id },
        { $set: { slots } },
        { session },
      );
    }

    return {
      repairedOfferingIds,
      deletedOfferings: invalidOfferings.map((row) => `${row.courseCode}:${row._id}`),
      deletedTemplateIds: invalidTemplates.map((row) => String(row._id)),
      deletedSchedules: invalidSchedules.map((row) => ({
        id: String(row._id), studentId: row.studentId,
      })),
      resetStudentIds: affectedStudentIds,
      advisingUsersCorrected: advisingUsers.modifiedCount,
      advisingSchedulesCorrected: advisingSchedules.modifiedCount,
      reconciledSlots,
    };
  });
  console.log(JSON.stringify(summary, null, 2));
} finally {
  await session.endSession();
  await mongoose.disconnect();
}
