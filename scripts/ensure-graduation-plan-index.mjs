import { MongoClient } from "mongodb";

// Provision the one-plan-per-student invariant without changing or removing any plan.
const apply = process.argv.includes("--apply");
if (!process.env.MONGODB_URI) throw new Error("Provide MONGODB_URI, for example using --env-file=.env.local.");
if (apply && process.env.GRADUATION_PLAN_INDEX_CONFIRM !== "one-plan-per-student") {
  throw new Error("Set GRADUATION_PLAN_INDEX_CONFIRM=one-plan-per-student to provision the unique index.");
}
const client = new MongoClient(process.env.MONGODB_URI);
try {
  await client.connect();
  const plans = client.db().collection("graduation_plans");
  const duplicates = await plans.aggregate([
    { $group: { _id: "$studentId", count: { $sum: 1 } } }, { $match: { count: { $gt: 1 } } }, { $limit: 1 },
  ]).toArray();
  if (duplicates.length) throw new Error("Existing duplicate plans need manual review. No records or indexes were changed.");
  if (apply) {
    await plans.createIndex({ studentId: 1 }, { unique: true, name: "graduation_plan_student_unique" });
    console.log("One-plan-per-student unique index provisioned. Existing plan records were preserved.");
  } else console.log("No duplicate student plans found. Use --apply with the confirmation variable to provision the unique index.");
} finally { await client.close(); }
