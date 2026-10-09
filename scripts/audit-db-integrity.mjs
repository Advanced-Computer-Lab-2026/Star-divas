import mongoose from "mongoose";

const uri = process.env.MONGODB_URI?.trim();
if (!uri) throw new Error("MONGODB_URI is required");

await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000 });
try {
  const database = mongoose.connection.db;
  const ids = async (collection) => database.collection(collection).distinct("_id");
  const duplicateCount = async (collection, key, match = null) => {
    const result = await database.collection(collection).aggregate([
      ...(match ? [{ $match: match }] : []),
      { $group: { _id: key, count: { $sum: 1 } } },
      { $match: { count: { $gt: 1 } } },
      { $count: "count" },
    ]).toArray();
    return result[0]?.count ?? 0;
  };

  const report = {
    danglingReferences: {
      offeringTerms: await database.collection("course_offerings").countDocuments({ term: { $nin: await ids("terms") } }),
      offeringCourses: await database.collection("course_offerings").countDocuments({ courseId: { $nin: await ids("courses") } }),
      templateTerms: await database.collection("schedule_templates").countDocuments({ term: { $nin: await ids("terms") } }),
      scheduleTerms: await database.collection("schedules").countDocuments({ term: { $nin: await ids("terms") } }),
      assignedAdvisors: await database.collection("users").countDocuments({
        assignedAdvisorId: { $ne: null, $nin: await ids("users") },
      }),
    },
    duplicateBusinessKeys: {
      emails: await duplicateCount("users", "$email"),
      studentIds: await duplicateCount("users", "$studentId", { studentId: { $type: "string" } }),
      terms: await duplicateCount("terms", { academicYear: "$academicYear", season: "$season" }),
      offerings: await duplicateCount("course_offerings", { term: "$term", courseCode: "$courseCode" }),
      templates: await duplicateCount("schedule_templates", {
        term: "$term", major: "$major", semester: "$semester", studyGroup: "$studyGroup",
      }),
      schedules: await duplicateCount("schedules", { term: "$term", studentId: "$studentId" }),
    },
    invalidDocuments: {
      offeringCapacity: await database.collection("course_offerings").countDocuments({
        $expr: {
          $anyElementTrue: {
            $map: {
              input: "$slots",
              as: "slot",
              in: { $or: [
                { $lt: ["$$slot.assignedCount", 0] },
                { $gt: ["$$slot.assignedCount", "$$slot.maxCapacity"] },
                { $ne: ["$$slot.remainingCapacity", { $subtract: ["$$slot.maxCapacity", "$$slot.assignedCount"] }] },
              ] },
            },
          },
        },
      }),
      usersMissingCoreFields: await database.collection("users").countDocuments({ $or: [
        { fullName: { $exists: false } }, { email: { $exists: false } },
        { role: { $exists: false } }, { accountStatus: { $exists: false } },
      ] }),
      termsMissingDates: await database.collection("terms").countDocuments({ $or: [
        { termStart: { $exists: false } }, { termEnd: { $exists: false } },
        { teachingStart: { $exists: false } }, { teachingEnd: { $exists: false } },
        { advisingDeadline: { $exists: false } }, { swapDeadline: { $exists: false } },
      ] }),
      coursesMissingCoreFields: await database.collection("courses").countDocuments({ $or: [
        { code: { $exists: false } }, { title: { $exists: false } },
        { creditHours: { $exists: false } }, { courseType: { $exists: false } },
        { faculty: { $exists: false } }, { placements: { $exists: false } },
        { offeringSeasons: { $exists: false } }, { prerequisites: { $exists: false } },
      ] }),
    },
  };
  const termIds = await ids("terms");
  const courseIds = await ids("courses");
  report.danglingOfferingRows = (await database.collection("course_offerings").find({ $or: [
    { term: { $nin: termIds } }, { courseId: { $nin: courseIds } },
  ] }, { projection: { courseCode: 1, academicYear: 1, season: 1, term: 1, courseId: 1, slots: 1 } }).toArray())
    .map(row => ({
      id: String(row._id), courseCode: row.courseCode, academicYear: row.academicYear,
      season: row.season, term: String(row.term), courseId: String(row.courseId),
      assignedCount: (row.slots ?? []).reduce((sum, slot) => sum + (slot.assignedCount ?? 0), 0),
    }));
  for (const row of report.danglingOfferingRows) {
    row.templateReferences = await database.collection("schedule_templates").countDocuments({
      term: new mongoose.Types.ObjectId(row.term), "slots.courseCode": row.courseCode,
    });
    row.scheduleReferences = await database.collection("schedules").countDocuments({
      term: new mongoose.Types.ObjectId(row.term), "assignedSlots.courseCode": row.courseCode,
    });
  }

  const offerings = await database.collection("course_offerings").find({}, {
    projection: { term: 1, courseCode: 1, slots: 1 },
  }).toArray();
  const schedules = await database.collection("schedules").find({}, {
    projection: { studentId: 1, term: 1, studentType: 1, studyGroup: 1, assignedSlots: 1 },
  }).toArray();
  const templates = await database.collection("schedule_templates").find({}, {
    projection: { term: 1, studyGroup: 1, slots: 1 },
  }).toArray();
  const slotKey = (term, courseCode, slotId) => `${String(term)}\u0000${courseCode}\u0000${slotId}`;
  const offeringSlots = new Map();
  for (const offering of offerings) {
    for (const slot of offering.slots ?? []) {
      offeringSlots.set(slotKey(offering.term, offering.courseCode, slot.slotId), {
        offeringId: String(offering._id), term: String(offering.term),
        courseCode: offering.courseCode, slotId: slot.slotId,
        maxCapacity: slot.maxCapacity, storedAssignedCount: slot.assignedCount ?? 0,
      });
    }
  }
  const actualAssignments = new Map();
  const brokenScheduleSlots = [];
  for (const schedule of schedules) {
    for (const slot of schedule.assignedSlots ?? []) {
      const key = slotKey(schedule.term, slot.courseCode, slot.slotId);
      actualAssignments.set(key, (actualAssignments.get(key) ?? 0) + 1);
      if (!offeringSlots.has(key)) {
        brokenScheduleSlots.push({
          scheduleId: String(schedule._id), studentId: schedule.studentId,
          term: String(schedule.term), courseCode: slot.courseCode, slotId: slot.slotId,
        });
      }
    }
  }
  const brokenTemplateSlots = [];
  for (const template of templates) {
    for (const slot of template.slots ?? []) {
      if (!offeringSlots.has(slotKey(template.term, slot.courseCode, slot.slotId))) {
        brokenTemplateSlots.push({
          templateId: String(template._id), studyGroup: template.studyGroup,
          term: String(template.term), courseCode: slot.courseCode, slotId: slot.slotId,
        });
      }
    }
  }
  const capacityMismatches = [];
  for (const [key, slot] of offeringSlots) {
    const actualAssignedCount = actualAssignments.get(key) ?? 0;
    if (slot.storedAssignedCount !== actualAssignedCount || actualAssignedCount > slot.maxCapacity) {
      capacityMismatches.push({
        ...slot, actualAssignedCount, overCapacity: actualAssignedCount > slot.maxCapacity,
      });
    }
  }
  report.crossCollectionIntegrity = {
    brokenScheduleSlots,
    brokenTemplateSlots,
    capacityMismatches,
    advisingUsersWithStudyGroup: await database.collection("users").countDocuments({
      role: "advisingStudent", studyGroup: { $type: "number" },
    }),
    advisingSchedulesWithStudyGroup: await database.collection("schedules").countDocuments({
      studentType: "advisingStudent", studyGroup: { $type: "number" },
    }),
    normalSchedulesWithoutStudyGroup: await database.collection("schedules").countDocuments({
      studentType: "normalStudent", studyGroup: null,
    }),
  };
  console.log(JSON.stringify(report, null, 2));
} finally {
  await mongoose.disconnect();
}
