import mongoose from "mongoose";

const uri = process.env.MONGODB_URI?.trim();
if (!uri) throw new Error("MONGODB_URI is required");
if (process.env.TERM_DATE_REPAIR_CONFIRM !== "repair-term-dates") {
  throw new Error("Set TERM_DATE_REPAIR_CONFIRM=repair-term-dates");
}

const repairs = [
  {
    id: "68df00000000000000000002",
    academicYear: "2026/2027",
    season: "Winter",
    dates: ["2026-09-13", "2027-01-21", "2026-09-20", "2027-01-07", "2026-09-18", "2026-09-25"],
  },
  {
    id: "6ac761fa88e083d9ef854c04",
    academicYear: "2027/2028",
    season: "Spring",
    dates: ["2028-02-01", "2028-07-15", "2028-02-08", "2028-06-30", "2028-02-06", "2028-02-15"],
  },
  {
    id: "6ac76f903871490d50208263",
    academicYear: "2028/2029",
    season: "Winter",
    dates: ["2028-09-17", "2029-01-25", "2028-09-24", "2029-01-10", "2028-09-22", "2028-10-01"],
  },
  {
    id: "6ac8f32f7c2414506990f1aa",
    academicYear: "2030/2031",
    season: "Winter",
    dates: ["2030-09-15", "2031-01-23", "2030-09-22", "2031-01-08", "2030-09-20", "2030-09-29"],
  },
];

const toDate = (value) => new Date(`${value}T00:00:00.000Z`);
const dateFields = [
  "termStart",
  "termEnd",
  "teachingStart",
  "teachingEnd",
  "advisingDeadline",
  "swapDeadline",
];

await mongoose.connect(uri, { serverSelectionTimeoutMS: 15_000 });
try {
  const database = mongoose.connection.db;
  const terms = database.collection("terms");
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      for (const repair of repairs) {
        const _id = new mongoose.Types.ObjectId(repair.id);
        const existing = await terms.findOne(
          { _id, academicYear: repair.academicYear, season: repair.season },
          { session },
        );
        if (!existing) {
          throw new Error(`Expected term not found: ${repair.academicYear} ${repair.season} (${repair.id})`);
        }
        const update = Object.fromEntries(
          dateFields.map((field, index) => [field, toDate(repair.dates[index])]),
        );
        await terms.updateOne(
          { _id },
          { $set: { ...update, updatedAt: new Date() } },
          { session },
        );
      }
    });
  } finally {
    await session.endSession();
  }

  const saved = await terms.find(
    { _id: { $in: repairs.map((repair) => new mongoose.Types.ObjectId(repair.id)) } },
    { projection: { academicYear: 1, season: 1, termStart: 1, termEnd: 1 } },
  ).sort({ termStart: 1 }).toArray();
  const overlaps = [];
  for (let left = 0; left < saved.length; left += 1) {
    for (let right = left + 1; right < saved.length; right += 1) {
      if (saved[left].termStart <= saved[right].termEnd && saved[left].termEnd >= saved[right].termStart) {
        overlaps.push([String(saved[left]._id), String(saved[right]._id)]);
      }
    }
  }
  const currentStart = new Date("2026-10-09T00:00:00.000Z");
  const currentEnd = new Date("2026-10-09T23:59:59.999Z");
  const current = saved.filter((term) => term.termStart <= currentEnd && term.termEnd >= currentStart);
  if (overlaps.length || current.length !== 1 || String(current[0]._id) !== repairs[0].id) {
    throw new Error(`Term repair verification failed: ${JSON.stringify({ overlaps, current: current.map((term) => String(term._id)) })}`);
  }
  console.log(JSON.stringify({
    repaired: saved.map((term) => ({
      id: String(term._id),
      academicYear: term.academicYear,
      season: term.season,
      termStart: term.termStart.toISOString().slice(0, 10),
      termEnd: term.termEnd.toISOString().slice(0, 10),
    })),
    currentTerm: `${current[0].academicYear} ${current[0].season}`,
    overlappingPairs: overlaps.length,
  }, null, 2));
} finally {
  await mongoose.disconnect();
}
