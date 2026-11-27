import { createHash } from "node:crypto";
import dns from "node:dns/promises";
import { MongoClient, ObjectId } from "mongodb";
dns.setServers(["8.8.8.8", "8.8.4.4"]);
if (process.env.INSTALLMENT_MEETING_CONFIRM !== "installment-meeting") throw new Error("Set INSTALLMENT_MEETING_CONFIRM=installment-meeting after checking the target.");
if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is required.");
const apply = process.argv.includes("--apply"), cleanup = process.argv.includes("--cleanup");
if (apply === cleanup) throw new Error("Choose --apply or --cleanup.");
const fixtureTag = "omar-meeting-installment-92-20261110";
const client = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 15000 });
try {
  await client.connect(); const db = client.db(), session = client.startSession();
  await db.collection("university_installments").createIndex({ studentIds: 1, active: 1, dueAt: 1, _id: 1 });
  try {
    const result = await session.withTransaction(async () => {
      const student = await db.collection("users").findOne({ email: "advisingstudent@student.guc.edu.eg", role: "advisingStudent", accountStatus: "active" }, { session });
      if (student?.studentId !== "64-10001") throw new Error("Expected designated test student is required.");
      const id = new ObjectId(createHash("sha256").update(fixtureTag + student.studentId).digest("hex").slice(0, 24));
      const source = db.collection("university_installments");
      const existing = await source.findOne({ _id: id }, { session });
      if (existing && (existing.fixtureTag !== fixtureTag || existing.studentIds?.length !== 1 || existing.studentIds[0] !== student.studentId)) throw new Error("Fixture collision; refusing changes.");
      if (cleanup) {
        if (!existing) return { removed: 0 };
        if (existing.version !== 0 || await db.collection("financial_records").findOne({ installmentId: id }, { session })) throw new Error("Installment has been used; refusing deletion of confirmation history.");
        await source.deleteOne({ _id: id, fixtureTag, version: 0 }, { session }); return { removed: 1 };
      }
      if (existing) return { operation: "alreadyExists", id: String(id), label: existing.label, dueAt: existing.dueAt, walletUnchanged: true };
      const dueAt = new Date("2026-12-01T10:00:00.000Z");
      if (dueAt <= new Date()) throw new Error("Meeting date has passed; do not invent a new university installment date.");
      if (await source.findOne({ active: true, studentIds: student.studentId, dueAt: { $gt: new Date(), $lte: dueAt } }, { session })) throw new Error("Another next installment is already configured. Preserve it and review instead of overriding.");
      const now = new Date(), label = "MEETING DEMO — December 2026 installment (synthetic)";
      await source.insertOne({ _id: id, fixtureTag, studentIds: [student.studentId], label, dueAt, active: true, version: 0, createdAt: now, updatedAt: now }, { session });
      return { operation: "apply", id: String(id), label, dueAt, studentId: student.studentId, walletUnchanged: true };
    });
    console.log(JSON.stringify(result, null, 2));
  } finally { await session.endSession(); }
} finally { await client.close(); }
