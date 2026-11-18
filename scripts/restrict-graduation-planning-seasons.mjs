import assert from "node:assert/strict";
import { MongoClient } from "mongodb";

const apply = process.argv.includes("--apply");
const fixtureTag = "graduation-planning-v1";
const seasons = { "GPLN 701": "Winter", "GPLN 704": "Winter", "GPLN 802": "Spring", "GPLN 804": "Spring" };
if (apply) assert.equal(process.env.GRADUATION_FIXTURE_CONFIRM, "graduation-planning");
const client = new MongoClient(process.env.MONGODB_URI);
try {
  await client.connect();
  const db = client.db(), session = client.startSession();
  try {
    await session.withTransaction(async () => {
      for (const [code, season] of Object.entries(seasons)) {
        const course = await db.collection("courses").findOne({ code }, { session });
        assert.equal(course?.fixtureTag, fixtureTag, `${code} must be a graduation test course`);
        const offerings = await db.collection("course_offerings").find({ courseCode: code, academicYear: "2026/2027" }, { session }).toArray();
        assert.ok(offerings.some(offering => offering.season === season && offering.isPublished));
        const restricted = offerings.filter(offering => offering.season !== season && offering.isPublished);
        for (const offering of restricted) {
          assert.equal(offering.fixtureTag, fixtureTag);
          assert.ok((offering.slots ?? []).every(slot => (slot.assignedCount ?? 0) === 0), "Assigned offerings must be preserved");
          assert.equal(await db.collection("schedules").countDocuments({ "assignedSlots.offeringId": offering._id }, { session }), 0);
        }
        if (apply) {
          await db.collection("courses").updateOne({ _id: course._id, fixtureTag }, { $set: { offeringSeasons: [season], updatedAt: new Date() } }, { session });
          if (restricted.length) await db.collection("course_offerings").updateMany({ _id: { $in: restricted.map(offering => offering._id) }, fixtureTag }, { $set: { isPublished: false, updatedAt: new Date() } }, { session });
        }
        console.log(JSON.stringify({ course: code, availableSeason: season, offeringsToUnpublish: restricted.length, applied: apply }));
      }
    });
  } finally { await session.endSession(); }
} finally { await client.close(); }
