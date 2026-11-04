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
  console.log("=== REQUIREMENT 80 BROWSER E2E VERIFICATION ===");
  console.log("=================================================");

  try {
    // -------------------------------------------------------------------------
    // 1. Advising Student Check Before Schedule is Ready for Review
    // -------------------------------------------------------------------------
    console.log("\n>>> TEST SUITE 1: Advising Student before Ready for Review <<<");
    const studentContext = await browser.newContext();
    const studentPage = await studentContext.newPage();

    await login(studentPage, "advisingstudent2@student.guc.edu.eg", "Password1", "**/student**");

    console.log("[Student] Visiting /student/schedule before schedule is ready...");
    await studentPage.goto(`${BASE_URL}/student/schedule`, { waitUntil: "networkidle" });
    await studentPage.waitForTimeout(1000);

    const alertContent = await studentPage.locator("body").innerText();
    const isHiddenBeforeReview = alertContent.includes("not available for viewing yet") || alertContent.includes("Schedule not available");
    console.log(`[Student] Schedule properly hidden before review: ${isHiddenBeforeReview}`);
    assert.ok(isHiddenBeforeReview, "Advising student schedule must be hidden before being marked ready for review.");

    // -------------------------------------------------------------------------
    // 2. Advisor Role: Assign slots and Mark Ready for Student Review
    // -------------------------------------------------------------------------
    console.log("\n>>> TEST SUITE 2: Advisor marks schedule Ready for Student Review <<<");
    const advisorContext = await browser.newContext();
    const advisorPage = await advisorContext.newPage();

    advisorPage.on("console", (msg) => console.log(`[Browser Console ${msg.type()}]`, msg.text()));
    advisorPage.on("pageerror", (err) => console.log(`[Browser Page Error]`, err));

    advisorPage.on("response", async (res) => {
      if (res.url().includes("/api/")) {
        console.log(`[Advisor API] ${res.url()} status: ${res.status()}`);
        try {
          const body = await res.text();
          console.log(`[Advisor API body] ${body.slice(0, 300)}`);
        } catch {}
      }
    });

    await login(advisorPage, "advisor@guc.edu.eg", "Password1", "**/advisor/students**");

    const workspaceUrl = `${BASE_URL}/advising/students/${TEST_STUDENT_ID}/schedule?termId=${TERM_ID}`;
    console.log(`[Advisor] Navigating to student schedule workspace: ${workspaceUrl}`);
    await advisorPage.goto(workspaceUrl, { waitUntil: "networkidle" });

    await advisorPage.waitForSelector("text=Course slots & remaining capacities", { timeout: 10000 });
    console.log("[Advisor] Verified 'Course slots & remaining capacities' panel rendered.");

    // Assign CSEN 701: Lecture, Tutorial, Lab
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

    // Wait for slot assignment confirmation
    await advisorPage.waitForSelector("text=is scheduled for this student", { timeout: 10000 });
    console.log("[Advisor] CSEN 701 slots assigned successfully. Schedule is in Draft.");

    // Verify "Mark ready for student review" button is present
    const markReadyBtn = advisorPage.locator('button:has-text("Mark ready for student review")').first();
    await markReadyBtn.waitFor({ state: "visible", timeout: 10000 });
    console.log("[Advisor] Verified 'Mark ready for student review' button is visible.");

    // Click "Mark ready for student review" and wait for response
    const [readyResponse] = await Promise.all([
      advisorPage.waitForResponse((res) => res.url().includes("/ready-for-review"), { timeout: 10000 }),
      markReadyBtn.click(),
    ]);
    console.log(`[Advisor] Received ready-for-review response: status ${readyResponse.status()}`);
    const readyJson = await readyResponse.json().catch(() => null);
    console.log(`[Advisor] ready-for-review response body:`, JSON.stringify(readyJson));

    // Wait for the status badge or alert to update to "Ready for student review"
    await advisorPage.waitForSelector("text=Schedule successfully marked as Ready for Student Review", { timeout: 10000 });
    console.log("[Advisor] Schedule status successfully updated to 'Ready for student review' in the UI!");

    // -------------------------------------------------------------------------
    // 3. Database Verification
    // -------------------------------------------------------------------------
    console.log("\n>>> TEST SUITE 3: Database Verification <<<");
    const termObjectId = new mongoose.Types.ObjectId(TERM_ID);
    const updatedSchedule = await mongoose.connection.collection("schedules").findOne({
      studentId: TEST_STUDENT_ID,
      term: termObjectId,
    });

    console.log(`[DB] Schedule status: ${updatedSchedule?.status}`);
    console.log(`[DB] Schedule validationStatus:`, updatedSchedule?.validationStatus);
    console.log(`[DB] Schedule version: ${updatedSchedule?.version}`);
    console.log(`[DB] Schedule totalCreditHours: ${updatedSchedule?.totalCreditHours}`);

    assert.equal(updatedSchedule?.status, "readyForStudentReview");
    assert.equal(updatedSchedule?.validationStatus?.isValid, true);
    assert.equal(updatedSchedule?.validationStatus?.issues?.length, 0);
    assert.ok(updatedSchedule?.version >= 2);

    const updatedUser = await mongoose.connection.collection("users").findOne({
      studentId: TEST_STUDENT_ID,
    });
    console.log(`[DB] User workflowStatus: ${updatedUser?.workflowStatus}`);
    assert.equal(updatedUser?.workflowStatus, "readyForStudentReview");

    // -------------------------------------------------------------------------
    // 4. Advising Student View After Schedule is Marked Ready for Review
    // -------------------------------------------------------------------------
    console.log("\n>>> TEST SUITE 4: Advising Student view access after Ready for Review <<<");
    await studentPage.goto(`${BASE_URL}/student/schedule`, { waitUntil: "networkidle" });
    const badgeCount = await studentPage.locator('text="Ready for student review"').count();
    assert.equal(badgeCount, 0, "Student should not see 'Ready for student review' badge");
    console.log("[Student] Verified 'Ready for student review' badge is hidden from student.");

    await studentPage.waitForSelector("text=This completed schedule is ready for review.", { timeout: 10000 });
    console.log("[Student] Verified review notice alert is visible.");

    await studentPage.waitForSelector("text=CSEN 701", { timeout: 10000 });
    console.log("[Student] Verified assigned course CSEN 701 is rendered on timetable!");

    // -------------------------------------------------------------------------
    // 5. Security & Access Control Check
    // -------------------------------------------------------------------------
    console.log("\n>>> TEST SUITE 5: Student cannot directly call ready-for-review API <<<");
    const studentApiRes = await studentPage.request.post(`${BASE_URL}/api/schedules/advising/ready-for-review`, {
      data: {
        studentId: TEST_STUDENT_ID,
        termId: TERM_ID,
      },
    });
    console.log(`[Security] Student direct POST response status: ${studentApiRes.status()}`);
    assert.equal(studentApiRes.status(), 403, "Student must receive 403 Forbidden");

    console.log("\n=================================================");
    console.log("=== ALL REQUIREMENT 80 E2E BROWSER TESTS PASSED! ===");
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
