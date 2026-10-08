import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import dns from "node:dns/promises";

// Explicitly invoked development fixture creation; existing accounts are preserved.
if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is required");
const password = process.env.AUTH_SEED_PASSWORD;
if (!password || password.length < 8 || password.length > 72 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
  throw new Error("AUTH_SEED_PASSWORD must have 8–72 characters, a letter and a number");
}
dns.setServers(["8.8.8.8", "8.8.4.4"]);
const accounts = [
  ["coordinator", "Demo Coordinator", "demo.coordinator@guc.edu.eg"],
  ...[1, 2, 3].map((n) => ["advisor", `Demo Advisor ${n}`, `demo.advisor${n}@guc.edu.eg`]),
  ...[1, 2, 3, 4, 5, 6].map((n) => ["advisingStudent", `Demo Student ${n}`, `demo.student${n}@student.guc.edu.eg`, `99-9100${n}`]),
];
try {
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 15000 });
  const users = mongoose.connection.db.collection("users");
  const passwordHash = await bcrypt.hash(password, 10);
  for (const [role, fullName, email, studentId] of accounts) {
    if (await users.findOne({ email })) {
      console.log(`Preserved existing account: ${email}`);
      continue;
    }
    if (studentId && await users.findOne({ studentId })) throw new Error(`Student ID already exists: ${studentId}`);
    const now = new Date();
    await users.insertOne({
      fullName, email, role, passwordHash, accountStatus: "active",
      resetOtp: null, passwordChangedAt: null, assignedAdvisorId: null,
      advisorHistory: [], advisorRevision: 0, inAdvisingSystem: role === "advisor",
      walletBalance: 0, createdAt: now, updatedAt: now,
      ...(studentId ? {
        studentId, faculty: "MET", major: Number(studentId.slice(-1)) > 3 ? "DMET" : "CS",
        currentSemester: 7, studyGroup: 1, academicStanding: "good", gpa: 2,
        advisingReason: "transfer", workflowStatus: "notStarted", blockingStep: null,
        workflowUpdatedAt: now,
        academicRecord: { completedHours: 0, completed: [], current: [], remaining: [], failed: [], unattended: [] },
      } : {}),
    });
    const saved = await users.findOne({ email });
    if (!saved || !await bcrypt.compare(password, saved.passwordHash)) throw new Error(`Verification failed: ${email}`);
    console.log(`Created and verified ${role}: ${email}${studentId ? ` (${studentId})` : ""}`);
  }
} finally {
  await mongoose.disconnect();
}
