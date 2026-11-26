import { MongoClient } from "mongodb";
if (process.env.EXTRA_HOURS_PAYMENT_INDEX_CONFIRM !== "payment-indexes") throw new Error("Set EXTRA_HOURS_PAYMENT_INDEX_CONFIRM=payment-indexes after checking the target database.");
if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is required.");
const client = new MongoClient(process.env.MONGODB_URI);
try {
  await client.connect();
  const db = client.db();
  await db.collection("financial_records").createIndex({ referenceNumber: 1 }, { unique: true });
  await db.collection("extra_hours_payment_attempts").createIndex({ orderId: 1 }, { unique: true, partialFilterExpression: { orderId: { $type: "number" } } });
  await db.collection("extra_hours_payment_attempts").createIndex({ requestId: 1, createdAt: -1 });
  await db.collection("university_installments").createIndex({ studentIds: 1, active: 1, dueAt: 1, _id: 1 });
  await db.collection("extra_hours_choice_history").createIndex({ requestId: 1, version: 1 }, { unique: true });
  await db.collection("extra_hours_choice_history").createIndex({ studentId: 1, requestId: 1, at: 1, _id: 1 });
  console.log("Payment indexes provisioned. No records or balances changed.");
} finally { await client.close(); }
