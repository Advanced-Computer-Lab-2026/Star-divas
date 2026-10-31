import { chromium } from "playwright";
import assert from "node:assert/strict";
import mongoose from "mongoose";

const BASE_URL = "http://localhost:3000";
const MONGODB_URI = process.env.MONGODB_URI?.trim();
if (!MONGODB_URI) throw new Error("MONGODB_URI is required. Load the root .env.local before running this verification script.");
const TEST_STUDENT_ID = "64-10004";
const TERM_ID = "6ae4beb7e943ef3b1b133976";

async function setupTestSchedule() {
  console.log(`[Setup] Resetting test schedule for student ${TEST_STUDENT_ID}...`);
  await mongoose.connect(MONGODB_URI);
  const termObjectId = new mongoose.Types.ObjectId(TERM_ID);

  const sched = await mongoose.connection.collection("schedules").findOne({
    studentId: TEST_STUDENT_ID,
    term: termObjectId,
  });

  if (sched && sched.assignedSlots && sched.assignedSlots.length > 0) {
    for (const slot of sched.assignedSlots) {
      await mongoose.connection.collection("course_offerings").updateOne(
        { term: termObjectId, courseCode: slot.courseCode },
        {
          $inc: {
            "slots.$[s].assignedCount": -1,
            "slots.$[s].remainingCapacity": 1,
          },
        },
        { arrayFilters: [{ "s.slotId": slot.slotId }] }
      );
    }
  }

  await mongoose.connection.collection("schedules").deleteOne({
    studentId: TEST_STUDENT_ID,
    term: termObjectId,
  });

  await mongoose.connection.collection("slot_change_requests").deleteMany({
    studentId: TEST_STUDENT_ID,
  });

  await mongoose.connection.collection("extra_hours_requests").deleteMany({
    studentId: TEST_STUDENT_ID,
  });

  await mongoose.connection.collection("users").updateOne(
    { studentId: TEST_STUDENT_ID },
    {
      $set: {
        role: "advisingStudent",
        accountStatus: "active",
        workflowStatus: "notStarted",
      },
    }
  );

  console.log(`[Setup] Reset complete for ${TEST_STUDENT_ID}.`);
}

async function login(page, email, password, expectedUrlPattern) {
  console.log(`\n[Login] Logging in as ${email}...`);
  await page.goto(`${BASE_URL}/login`, { waitUntil: "networkidle" });
  await page.locator("#login-email").fill(email);
  await page.locator("#login-password").fill(password);
  await page.locator('button[type="submit"]').click();
  if (expectedUrlPattern) {
    await page.waitForURL(expectedUrlPattern, { timeout: 10000 });
  } else {
    await page.waitForTimeout(2000);
  }
  console.log(`[Login] Current URL: ${page.url()}`);
}

async function runBrowserTests() {
  await setupTestSchedule();

  const browser = await chromium.launch({ channel: "msedge", headless: true });

  console.log("=================================================");
  console.log("=== REQUIREMENT 82 BROWSER E2E VERIFICATION ===");
  console.log("=================================================");

  try {
    const advisorContext = await browser.newContext();
    const advisorPage = await advisorContext.newPage();

    advisorPage.on("console", (msg) => console.log(`[Advisor Console ${msg.type()}]`, msg.text()));
    advisorPage.on("pageerror", (err) => console.log(`[Advisor Page Error]`, err));

    await login(advisorPage, "advisor@guc.edu.eg", "Password1", "**/advisor/students**");

    const workspaceUrl = `${BASE_URL}/advising/students/${TEST_STUDENT_ID}/schedule?termId=${TERM_ID}`;
    console.log(`\n[Advisor] Navigating to student schedule workspace: ${workspaceUrl}`);
    await advisorPage.goto(workspaceUrl, { waitUntil: "networkidle" });

    // Step 1: Assign CSEN 701 slots and mark ready for review, then process
    console.log("\n[Advisor] Assigning all required slots for CSEN 701...");
    await advisorPage.waitForSelector("text=Assign CSEN 701", { timeout: 10000 });

    await advisorPage.locator('[role="radiogroup"][aria-label="Select lecture slot"] button[role="radio"]').first().click();
    await advisorPage.waitForTimeout(200);

    await advisorPage.locator('[role="radiogroup"][aria-label="Select tutorial slot"] button[role="radio"]').first().click();
    await advisorPage.waitForTimeout(200);

    await advisorPage.locator('[role="radiogroup"][aria-label="Select lab slot"] button[role="radio"]').first().click();
    await advisorPage.waitForTimeout(200);

    const assignBtn = advisorPage.locator('button:has-text("Assign slots to student")');
    await assignBtn.click();
    console.log("[Advisor] Clicked 'Assign slots to student'");

    await advisorPage.waitForSelector("text=is scheduled for this student", { timeout: 10000 });
    console.log("[Advisor] CSEN 701 slots assigned successfully.");

    // Mark Ready for Student Review
    const markReadyBtn = advisorPage.locator('button:has-text("Mark ready for student review")').first();
    await markReadyBtn.waitFor({ state: "visible", timeout: 10000 });
    const [readyResponse] = await Promise.all([
      advisorPage.waitForResponse((res) => res.url().includes("/ready-for-review"), { timeout: 10000 }),
      markReadyBtn.click(),
    ]);
    assert.equal(readyResponse.status(), 200);
    console.log("[Advisor] Schedule successfully moved to 'readyForStudentReview'.");

    // Process Schedule
    const processBtn = advisorPage.locator('button:has-text("Process schedule")').first();
    await processBtn.waitFor({ state: "visible", timeout: 10000 });
    const [processResponse] = await Promise.all([
      advisorPage.waitForResponse((res) => res.url().includes("/process"), { timeout: 10000 }),
      processBtn.click(),
    ]);
    assert.equal(processResponse.status(), 200);
    await advisorPage.waitForSelector("text=Schedule successfully processed", { timeout: 10000 });
    console.log("[Advisor] Schedule successfully processed.");

    // Step 2: Student logs in and verifies schedule is visible
    console.log("\n--- Student Verification Before Reopen ---");
    const studentContext = await browser.newContext();
    const studentPage = await studentContext.newPage();
    await login(studentPage, "advisingstudent2@student.guc.edu.eg", "Password1", "**/student**");

    await studentPage.goto(`${BASE_URL}/student/schedule`, { waitUntil: "networkidle" });
    const studentProcessedBadge = studentPage.locator('span:has-text("Processed")').first();
    await studentProcessedBadge.waitFor({ state: "visible", timeout: 5000 });
    console.log("✓ Advising student can view processed schedule.");

    // Step 3: Advisor reopens the schedule with a reason
    console.log("\n--- Advisor Reopens Processed Schedule ---");
    await advisorPage.bringToFront();

    const reopenBtn = advisorPage.locator('button:has-text("Reopen schedule")').first();
    await reopenBtn.waitFor({ state: "visible", timeout: 5000 });
    console.log("[Advisor] Clicking 'Reopen schedule' button...");
    await reopenBtn.click();

    // Reason prompt should appear
    const reasonInput = advisorPage.locator('#reopen-reason-input, #form-reopen-reason-input').first();
    await reasonInput.waitFor({ state: "visible", timeout: 5000 });
    console.log("[Advisor] Entering reopen reason...");
    const TEST_REASON = "Course swap approved by coordinator";
    await reasonInput.fill(TEST_REASON);

    const confirmBtn = advisorPage.locator('button:has-text("Confirm reopen")').first();
    await confirmBtn.waitFor({ state: "visible", timeout: 5000 });
    const [reopenResponse] = await Promise.all([
      advisorPage.waitForResponse((res) => res.url().includes("/reopen"), { timeout: 10000 }),
      confirmBtn.click(),
    ]);
    assert.equal(reopenResponse.status(), 200);
    console.log(`[Advisor] Reopen API responded with status ${reopenResponse.status()}`);

    // Verify UI reflects "Reopened"
    await advisorPage.waitForSelector("text=Schedule successfully reopened", { timeout: 10000 });
    const reopenedBadge = advisorPage.locator('span:has-text("Reopened")').first();
    await reopenedBadge.waitFor({ state: "visible", timeout: 5000 });
    console.log("✓ Advisor UI shows schedule status is now 'Reopened'.");

    // Step 4: Verify Database State
    console.log("\n--- Database Verification ---");
    const termObjectId = new mongoose.Types.ObjectId(TERM_ID);
    const dbSched = await mongoose.connection.collection("schedules").findOne({
      studentId: TEST_STUDENT_ID,
      term: termObjectId,
    });

    assert.equal(dbSched.status, "reopened", "Schedule status in DB must be 'reopened'");
    assert.equal(dbSched.reopenReason, TEST_REASON, "reopenReason in DB must match entered reason");
    assert.equal(dbSched.validationStatus?.isValid, false, "validationStatus.isValid must be reset to false");

    const dbUser = await mongoose.connection.collection("users").findOne({
      studentId: TEST_STUDENT_ID,
    });
    assert.equal(dbUser.workflowStatus, "reopened", "User workflowStatus must be 'reopened'");
    console.log("✓ Database documents correctly updated to 'reopened' with reason and invalid validationStatus.");

    // Step 5: Advising student visits schedule -> must now be hidden!
    console.log("\n--- Student Verification After Reopen ---");
    await studentPage.bringToFront();
    await studentPage.reload({ waitUntil: "networkidle" });
    await studentPage.waitForTimeout(1500);

    const hiddenNotice = studentPage.locator('text=Your schedule is not available for viewing yet');
    const isHidden = await hiddenNotice.isVisible();
    assert.ok(isHidden, "Student must see 'not available for viewing yet' once schedule is reopened!");
    console.log("✓ Schedule is strictly hidden from student once reopened!");

    // Step 6: Security Verification: Student cannot call reopen endpoint
    console.log("\n--- Security Verification: Student Calling Reopen Endpoint ---");
    const studentFetchRes = await studentPage.evaluate(async (tid) => {
      const res = await fetch("/api/schedules/advising/reopen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: "64-10004",
          termId: tid,
          reason: "Malicious student reopening",
        }),
      });
      return { status: res.status, body: await res.json() };
    }, TERM_ID);

    console.log(`[Student Direct Call] Status: ${studentFetchRes.status}`);
    assert.equal(studentFetchRes.status, 403, "Student must receive 403 Forbidden");
    console.log("✓ Security verified: student cannot reopen schedule.");

    console.log("\n=================================================");
    console.log("=== ALL REQUIREMENT 82 TESTS PASSED! ===");
    console.log("=================================================");
  } finally {
    await browser.close();
    await mongoose.disconnect();
  }
}

runBrowserTests().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
