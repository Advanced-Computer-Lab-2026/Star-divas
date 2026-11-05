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
  console.log("=== REQUIREMENT 81 BROWSER E2E VERIFICATION ===");
  console.log("=================================================");

  try {
    const advisorContext = await browser.newContext();
    const advisorPage = await advisorContext.newPage();

    advisorPage.on("console", (msg) => console.log(`[Advisor Console ${msg.type()}]`, msg.text()));
    advisorPage.on("pageerror", (err) => console.log(`[Advisor Page Error]`, err));

    advisorPage.on("response", async (res) => {
      if (res.url().includes("/api/schedules/")) {
        console.log(`[Advisor API] ${res.url()} status: ${res.status()}`);
      }
    });

    await login(advisorPage, "advisor@guc.edu.eg", "Password1", "**/advisor/students**");

    const workspaceUrl = `${BASE_URL}/advising/students/${TEST_STUDENT_ID}/schedule?termId=${TERM_ID}`;
    console.log(`[Advisor] Navigating to student schedule workspace: ${workspaceUrl}`);
    await advisorPage.goto(workspaceUrl, { waitUntil: "networkidle" });

    // 1. Assign all slots for CSEN 701
    await advisorPage.waitForSelector("text=Assign CSEN 701", { timeout: 10000 });
    console.log("[Advisor] Assigning all required slots for CSEN 701...");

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

    // 2. Mark Ready for Student Review
    const markReadyBtn = advisorPage.locator('button:has-text("Mark ready for student review")').first();
    await markReadyBtn.waitFor({ state: "visible", timeout: 10000 });
    const [readyResponse] = await Promise.all([
      advisorPage.waitForResponse((res) => res.url().includes("/ready-for-review"), { timeout: 10000 }),
      markReadyBtn.click(),
    ]);
    console.log(`[Advisor] Ready-for-review response: status ${readyResponse.status()}`);
    assert.equal(readyResponse.status(), 200);

    await advisorPage.waitForSelector("text=Schedule successfully marked as Ready for Student Review", { timeout: 10000 });
    console.log("[Advisor] Schedule successfully moved to 'readyForStudentReview'.");

    // 3. Test Blocking Constraint: insert pending slot change request
    console.log("\n>>> TEST SUITE 1: Process blocked when slot change is pending <<<");
    const termObjectId = new mongoose.Types.ObjectId(TERM_ID);
    await mongoose.connection.collection("slot_change_requests").insertOne({
      studentId: TEST_STUDENT_ID,
      term: termObjectId,
      status: "pending",
      courseCode: "CSEN 701",
      submittedAt: new Date(),
    });
    console.log("[DB] Inserted mock pending slot_change_request.");

    // Click "Process schedule"
    const processBtn = advisorPage.locator('button:has-text("Process schedule")').first();
    await processBtn.waitFor({ state: "visible", timeout: 10000 });

    const [blockedResponse] = await Promise.all([
      advisorPage.waitForResponse((res) => res.url().includes("/process"), { timeout: 10000 }),
      processBtn.click(),
    ]);
    console.log(`[Advisor] Blocked response status: ${blockedResponse.status()}`);
    assert.equal(blockedResponse.status(), 400);

    // Verify error alert appears in the UI
    await advisorPage.waitForSelector("text=Cannot process schedule while 1 slot-change request(s) remain pending.", { timeout: 10000 });
    console.log("[Advisor] UI properly rendered blocking error message!");

    // Clean up pending request
    await mongoose.connection.collection("slot_change_requests").deleteMany({
      studentId: TEST_STUDENT_ID,
    });
    console.log("[DB] Cleaned up pending slot_change_requests.");

    // 4. Successful Processing
    console.log("\n>>> TEST SUITE 2: Process schedule successfully <<<");
    const [processSuccessResponse] = await Promise.all([
      advisorPage.waitForResponse((res) => res.url().includes("/process"), { timeout: 10000 }),
      processBtn.click(),
    ]);
    console.log(`[Advisor] Process response status: ${processSuccessResponse.status()}`);
    assert.equal(processSuccessResponse.status(), 200);

    await advisorPage.waitForSelector("text=Schedule successfully processed and finalized.", { timeout: 10000 });
    console.log("[Advisor] UI successfully rendered processing success alert!");

    // Wait for schedule status badge in header to show "Processed"
    await advisorPage.waitForSelector("text=Processed", { timeout: 10000 });
    console.log("[Advisor] Status badge updated to 'Processed' in the UI.");

    // 5. Database Verification
    console.log("\n>>> TEST SUITE 3: Database Verification <<<");
    const updatedSchedule = await mongoose.connection.collection("schedules").findOne({
      studentId: TEST_STUDENT_ID,
      term: termObjectId,
    });

    console.log(`[DB] Schedule status: ${updatedSchedule?.status}`);
    console.log(`[DB] Schedule version: ${updatedSchedule?.version}`);
    assert.equal(updatedSchedule?.status, "processed");
    assert.equal(updatedSchedule?.validationStatus?.isValid, true);
    assert.ok(updatedSchedule?.version >= 3);

    const updatedUser = await mongoose.connection.collection("users").findOne({
      studentId: TEST_STUDENT_ID,
    });
    console.log(`[DB] User workflowStatus: ${updatedUser?.workflowStatus}`);
    assert.equal(updatedUser?.workflowStatus, "processed");

    // 6. Advising Student Views Processed Schedule & Download Action
    console.log("\n>>> TEST SUITE 4: Advising Student views processed schedule & download <<<");
    const studentContext = await browser.newContext();
    const studentPage = await studentContext.newPage();

    await login(studentPage, "advisingstudent2@student.guc.edu.eg", "Password1", "**/student**");

    await studentPage.goto(`${BASE_URL}/student/schedule`, { waitUntil: "networkidle" });
    await studentPage.waitForSelector("text=Processed", { timeout: 10000 });
    console.log("[Student] Verified 'Processed' status badge is visible on student schedule screen.");

    const downloadBtn = studentPage.locator('button:has-text("Download schedule PDF")');
    await downloadBtn.waitFor({ state: "visible", timeout: 10000 });
    console.log("[Student] Verified 'Download schedule PDF' button is available for processed schedule!");

    // 7. Security Check: Advising Student cannot directly process schedules
    console.log("\n>>> TEST SUITE 5: Student cannot call process API directly <<<");
    const studentApiRes = await studentPage.request.post(`${BASE_URL}/api/schedules/advising/process`, {
      data: {
        studentId: TEST_STUDENT_ID,
        termId: TERM_ID,
      },
    });
    console.log(`[Security] Student direct POST response status: ${studentApiRes.status()}`);
    assert.equal(studentApiRes.status(), 403, "Student must receive 403 Forbidden");

    console.log("\n=================================================");
    console.log("=== ALL REQUIREMENT 81 E2E BROWSER TESTS PASSED! ===");
    console.log("=================================================\n");

  } finally {
    await browser.close();
    await mongoose.disconnect();
  }
}

runBrowserTests().catch((err) => {
  console.error("FATAL BROWSER TEST ERROR:", err);
  process.exit(1);
});
