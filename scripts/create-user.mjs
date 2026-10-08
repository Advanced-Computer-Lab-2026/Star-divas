import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import dns from "node:dns/promises";
import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline/promises";

// Interactive helper that adds one account to the `users` collection with a
// bcrypt password, so it can log in straight away. There is no sign-up in the
// app (requirement 1); this is a developer tool, run with `npm run create-user`.

dns.setServers(["8.8.8.8", "8.8.4.4"]);

const ROLES = ["normalStudent", "advisingStudent", "advisor", "coordinator", "administrator"];
const STUDENT_EMAIL = /^[a-z0-9.]+@student\.guc\.edu\.eg$/;
const STAFF_EMAIL = /^[a-z0-9.]+@guc\.edu\.eg$/;
const STUDENT_ID = /^\d{2}-\d{4,5}$/;

const uri = process.env.MONGODB_URI;
if (!uri) throw new Error("MONGODB_URI is required (run through npm run create-user)");

const prompt = createInterface({ input: stdin, output: stdout });

/** Asks until the answer passes `check`, which returns an error message or null. */
async function ask(question, check = () => null) {
  for (;;) {
    const answer = (await prompt.question(`${question}: `)).trim();
    const problem = answer ? check(answer) : "This is required";
    if (!problem) return answer;
    console.log(`  ${problem}`);
  }
}

try {
  const role = await ask(`Role (${ROLES.join(" / ")})`, (value) =>
    ROLES.includes(value) ? null : "Type one of the roles exactly as shown"
  );
  const isStudent = role === "normalStudent" || role === "advisingStudent";
  const fullName = await ask("Full name");
  const email = (
    await ask(`GUC email (${isStudent ? "@student.guc.edu.eg" : "@guc.edu.eg"})`, (value) =>
      (isStudent ? STUDENT_EMAIL : STAFF_EMAIL).test(value.toLowerCase())
        ? null
        : "Use lowercase letters, digits and dots, ending in the domain shown"
    )
  ).toLowerCase();
  const password = await ask("Password (8+ characters, a letter and a number)", (value) =>
    value.length >= 8 && value.length <= 72 && /[A-Za-z]/.test(value) && /\d/.test(value)
      ? null
      : "Use 8 to 72 characters with at least one letter and one number"
  );

  const student = {};
  if (isStudent) {
    student.studentId = await ask("Student ID (for example 64-12345)", (value) =>
      STUDENT_ID.test(value) ? null : "Use the format 64-12345"
    );
    student.faculty = "MET";
    student.major = await ask("Major (CS / DMET)", (value) =>
      ["CS", "DMET"].includes(value) ? null : "Type CS or DMET"
    );
    student.currentSemester = Number(
      await ask("Current semester (1-10)", (value) =>
        /^([1-9]|10)$/.test(value) ? null : "Type a number from 1 to 10"
      )
    );
    student.academicStanding = "good";
    student.academicRecord = {
      completedHours: 0,
      completed: [],
      current: [],
      remaining: [],
      failed: [],
      unattended: [],
    };
  }

  await mongoose.connect(uri);
  const users = mongoose.connection.db.collection("users");
  if (await users.findOne({ email })) {
    throw new Error(`An account with ${email} already exists`);
  }
  if (student.studentId && (await users.findOne({ studentId: student.studentId }))) {
    throw new Error(`Student ID ${student.studentId} is already used`);
  }

  const now = new Date();
  await users.insertOne({
    fullName,
    email,
    passwordHash: await bcrypt.hash(password, 10),
    role,
    accountStatus: "active",
    resetOtp: null,
    passwordChangedAt: null,
    ...student,
    assignedAdvisorId: null,
    advisorHistory: [],
    advisorRevision: 0,
    inAdvisingSystem: role === "advisor",
    walletBalance: 0,
    createdAt: now,
    updatedAt: now,
  });
  console.log(`Created ${role} account ${email}. It can log in now.`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  prompt.close();
  await mongoose.disconnect();
}
