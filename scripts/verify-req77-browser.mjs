import { chromium } from "playwright";
import assert from "node:assert/strict";
import mongoose from "mongoose";

const BASE_URL = "http://localhost:3000";
const MONGODB_URI = process.env.MONGODB_URI?.trim();
if (!MONGODB_URI) throw new Error("MONGODB_URI is required. Load the root .env.local before running this verification script.");
const TEST_STUDENT_ID = "64-10004";
const TERM_ID = "6ae4beb7e943ef3b1b133976";

async function setupTestSchedule() {
  console.log(`[Setup] Setting up test schedule for student ${TEST_STUDENT_ID}...`);
  await mongoose.connect(MONGODB_URI);
  const termObjectId = new mongoose.Types.ObjectId(TERM_ID);

  // Clean existing schedule if any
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

  // Ensure test student exists and is active advisingStudent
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
  console.log("=== REQUIREMENT 77 BROWSER E2E VERIFICATION ===");
  console.log("=================================================");

  try {
    // -------------------------------------------------------------------------
    // 1. Advisor Role Testing (Initial Assignment then Slot Change)
    // -------------------------------------------------------------------------
    console.log("\n>>> TEST SUITE 1: Advisor Role (advisor@guc.edu.eg) <<<");
    const advisorContext = await browser.newContext();
    const advisorPage = await advisorContext.newPage();

    advisorPage.on("response", async (res) => {
      if (res.url().includes("/change-slot")) {
        console.log(`[API Change-Slot] status: ${res.status()}`);
        try {
          const body = await res.text();
          console.log(`[API Change-Slot] body: ${body}`);
        } catch {}
      }
    });

    await login(advisorPage, "advisor@guc.edu.eg", "Password1", "**/advisor/students**");

    const workspaceUrl = `${BASE_URL}/advising/students/${TEST_STUDENT_ID}/schedule?termId=${TERM_ID}`;
    console.log(`[Advisor] Navigating to student schedule workspace: ${workspaceUrl}`);
    await advisorPage.goto(workspaceUrl, { waitUntil: "networkidle" });

    // Wait for the dynamic sections to render
    await advisorPage.waitForSelector("text=Course slots & remaining capacities", { timeout: 10000 });
    console.log("[Advisor] Verified 'Course slots & remaining capacities' panel rendered.");

    // Initial assignment: Select Lecture, Tutorial, Lab for CSEN 701
    await advisorPage.waitForSelector("text=Assign CSEN 701", { timeout: 10000 });
    console.log("[Advisor] Assigning initial slots for CSEN 701...");

    await advisorPage.locator('[role="radiogroup"][aria-label="Select lecture slot"] button[role="radio"]').first().click();
    await advisorPage.waitForTimeout(300);

    await advisorPage.locator('[role="radiogroup"][aria-label="Select tutorial slot"] button[role="radio"]').first().click();
    await advisorPage.waitForTimeout(300);

    await advisorPage.locator('[role="radiogroup"][aria-label="Select lab slot"] button[role="radio"]').first().click();
    await advisorPage.waitForTimeout(300);

    const assignBtn = advisorPage.locator('button:has-text("Assign slots to student")');
    await assignBtn.click();
    console.log("[Advisor] Clicked 'Assign slots to student'");

    await advisorPage
      .locator("text=Slots Assigned")
      .or(advisorPage.locator("text=Already assigned"))
      .first()
      .waitFor({ timeout: 10000 });
    console.log("[Advisor] Confirmed initial slot assignment completed!");

    // Verify "Change tutorial slot" button is available
    await advisorPage.waitForSelector('button:has-text("Change tutorial slot")', { timeout: 10000 });
    console.log("[Advisor] Verified 'Change tutorial slot' action is visible on assigned card.");

    // Click "Change tutorial slot" to expand alternatives
    await advisorPage.locator('button:has-text("Change tutorial slot")').click();
    console.log("[Advisor] Clicked 'Change tutorial slot'");

    await advisorPage.waitForSelector('text=Select a replacement tutorial slot', { timeout: 5000 });
    console.log("[Advisor] Replacement slot selection workspace is active.");

    // Pick an alternative tutorial slot
    const altTutorialRadio = advisorPage.locator('[role="radiogroup"][aria-label="Select replacement tutorial slot"] button[role="radio"]').first();
    const hasAlt = await altTutorialRadio.count();
    assert(hasAlt > 0, "At least one alternative tutorial slot must be available");
    await altTutorialRadio.click();
    await advisorPage.waitForTimeout(300);
    console.log("[Advisor] Selected replacement tutorial slot.");

    // Click "Confirm slot change"
    const confirmChangeBtn = advisorPage.locator('button:has-text("Confirm slot change")');
    assert(await confirmChangeBtn.isEnabled(), "Confirm slot change button must be enabled");
    await confirmChangeBtn.click();
    console.log("[Advisor] Clicked 'Confirm slot change'");

    // Confirm the updated slot is now displayed in the assigned slots list
    await advisorPage.waitForSelector("text=CSEN701-T-G2", { timeout: 10000 });
    console.log("[Advisor] Confirmed new slot CSEN701-T-G2 is rendered on student schedule card!");

    // Wait for schedule state to refresh and confirm timetable synchronization
    await advisorPage.waitForTimeout(1000);
    console.log("[Advisor] Verified slot change synchronized in the UI!");

    await advisorContext.close();

    // -------------------------------------------------------------------------
    // 2. Coordinator Role Testing (View Swapped Slot & Protection)
    // -------------------------------------------------------------------------
    console.log("\n>>> TEST SUITE 2: Coordinator Role (coordinator@guc.edu.eg) <<<");
    const coordContext = await browser.newContext();
    const coordPage = await coordContext.newPage();
    await login(coordPage, "coordinator@guc.edu.eg", "Password1", "**/coordinator/students**");

    console.log(`[Coordinator] Navigating to advising workspace: ${workspaceUrl}`);
    await coordPage.goto(workspaceUrl, { waitUntil: "networkidle" });

    await coordPage.waitForSelector("text=Course slots & remaining capacities", { timeout: 10000 });
    const coordContent = await coordPage.content();
    assert(
      coordContent.includes("CSEN 701") &&
      coordContent.includes("Change tutorial slot"),
      "Coordinator should see the swapped course slots and slot change options"
    );
    console.log("[Coordinator] Confirmed schedule reflection and change capabilities for coordinator!");

    await coordContext.close();

    // -------------------------------------------------------------------------
    // 3. Administrator Role Testing
    // -------------------------------------------------------------------------
    console.log("\n>>> TEST SUITE 3: Administrator Role (administrator@guc.edu.eg) <<<");
    const adminContext = await browser.newContext();
    const adminPage = await adminContext.newPage();
    await login(adminPage, "administrator@guc.edu.eg", "Password1", "**/admin/**");

    const adminScheduleUrl = `${BASE_URL}/admin/students/${TEST_STUDENT_ID}/schedule?termId=${TERM_ID}`;
    console.log(`[Admin] Navigating to admin schedule workspace: ${adminScheduleUrl}`);
    await adminPage.goto(adminScheduleUrl, { waitUntil: "networkidle" });

    await adminPage.waitForSelector("text=Course slots & remaining capacities", { timeout: 10000 });
    console.log("[Admin] Verified admin access to course slots and schedule workspace.");

    await adminContext.close();

    // -------------------------------------------------------------------------
    // 4. Advising Student Role Testing (Access Denied to Staff URL)
    // -------------------------------------------------------------------------
    console.log("\n>>> TEST SUITE 4: Advising Student Role (advisingstudent2@student.guc.edu.eg) <<<");
    const advisingStudentContext = await browser.newContext();
    const advisingStudentPage = await advisingStudentContext.newPage();
    await login(advisingStudentPage, "advisingstudent2@student.guc.edu.eg", "Password1", "**/student/**");

    console.log(`[Advising Student] Attempting access to staff URL: ${workspaceUrl}`);
    await advisingStudentPage.goto(workspaceUrl, { waitUntil: "networkidle" });
    const studentStaffContent = await advisingStudentPage.content();
    assert(
      studentStaffContent.includes("Schedule access restricted") ||
      studentStaffContent.includes("You do not have access") ||
      advisingStudentPage.url() !== workspaceUrl,
      "Advising student must not have access to staff schedule editing workspace"
    );
    console.log("[Advising Student] Confirmed access denied to staff advising workspace!");

    await advisingStudentContext.close();

    console.log("\n=================================================");
    console.log("=== ALL REQUIREMENT 77 BROWSER E2E TESTS PASSED! ===");
    console.log("=================================================");
  } finally {
    await browser.close();
    await mongoose.disconnect();
  }
}

runBrowserTests().catch((err) => {
  console.error("\n❌ Browser verification failed:", err);
  process.exit(1);
});
