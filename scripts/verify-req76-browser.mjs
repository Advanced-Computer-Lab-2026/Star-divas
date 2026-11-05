import { chromium } from "playwright";
import assert from "node:assert/strict";
import mongoose from "mongoose";

const BASE_URL = "http://localhost:3000";
const MONGODB_URI = process.env.MONGODB_URI?.trim();
if (!MONGODB_URI) throw new Error("MONGODB_URI is required. Load the root .env.local before running this verification script.");
const TEST_STUDENT_ID = "64-10004";
const TERM_ID = "6ae4beb7e943ef3b1b133976";

async function resetTestSchedule() {
  console.log(`[Setup] Resetting test schedule for student ${TEST_STUDENT_ID}...`);
  await mongoose.connect(MONGODB_URI);
  const termObjectId = new mongoose.Types.ObjectId(TERM_ID);

  // Find if student has assigned slots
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

  // Delete the schedule document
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
  await resetTestSchedule();

  const browser = await chromium.launch({ channel: "msedge", headless: true });

  console.log("=================================================");
  console.log("=== REQUIREMENT 76 BROWSER E2E VERIFICATION ===");
  console.log("=================================================");

  try {
    // -------------------------------------------------------------------------
    // 1. Advisor Role Testing (Requirement 76 Slot Assignment)
    // -------------------------------------------------------------------------
    console.log("\n>>> TEST SUITE 1: Advisor Role (advisor@guc.edu.eg) <<<");
    const advisorContext = await browser.newContext();
    const advisorPage = await advisorContext.newPage();
    await login(advisorPage, "advisor@guc.edu.eg", "Password1", "**/advisor/students**");

    const workspaceUrl = `${BASE_URL}/advising/students/${TEST_STUDENT_ID}/schedule?termId=${TERM_ID}`;
    console.log(`[Advisor] Navigating to student schedule workspace: ${workspaceUrl}`);
    await advisorPage.goto(workspaceUrl, { waitUntil: "networkidle" });

    // Wait for the dynamic sections to render
    await advisorPage.waitForSelector("text=Course slots & remaining capacities", { timeout: 10000 });
    console.log("[Advisor] Verified 'Course slots & remaining capacities' panel rendered.");

    await advisorPage.waitForSelector("text=Assign CSEN 701", { timeout: 10000 });
    console.log("[Advisor] Assign CSEN 701 form is active. Selecting component slots...");

    // Select Lecture slot
    const lectureRadio = advisorPage.locator('[role="radiogroup"][aria-label="Select lecture slot"] button[role="radio"]').first();
    await lectureRadio.click();
    await advisorPage.waitForTimeout(300);
    console.log("[Advisor] Selected Lecture slot Group 1");

    // Select Tutorial slot
    const tutorialRadio = advisorPage.locator('[role="radiogroup"][aria-label="Select tutorial slot"] button[role="radio"]').first();
    await tutorialRadio.click();
    await advisorPage.waitForTimeout(300);
    console.log("[Advisor] Selected Tutorial slot Group 1");

    // Select Lab slot
    const labRadio = advisorPage.locator('[role="radiogroup"][aria-label="Select lab slot"] button[role="radio"]').first();
    await labRadio.click();
    await advisorPage.waitForTimeout(300);
    console.log("[Advisor] Selected Lab slot Group 1");

    // Verify assign button is enabled
    const assignBtn = advisorPage.locator('button:has-text("Assign slots to student")');
    const isEnabled = await assignBtn.isEnabled();
    assert(isEnabled, "Assign button must be enabled when all components are selected");
    console.log("[Advisor] Verified 'Assign slots to student' button is enabled.");

    // Click assign slots
    await assignBtn.click();
    console.log("[Advisor] Clicked 'Assign slots to student'");

    // Verify success notification or assigned banner
    await advisorPage
      .locator("text=Slots Assigned")
      .or(advisorPage.locator("text=Already assigned"))
      .or(advisorPage.locator("text=Successfully assigned"))
      .first()
      .waitFor({ timeout: 10000 });
    console.log("[Advisor] Confirmed successful slot assignment alert!");

    // Wait for schedule state to refresh and confirm "Already assigned" banner
    await advisorPage.waitForTimeout(1000);
    const updatedContent = await advisorPage.content();
    assert(
      updatedContent.includes("Already assigned") || updatedContent.includes("is already scheduled"),
      "Course CSEN 701 should now be marked as already assigned"
    );
    console.log("[Advisor] Confirmed course reflects as already scheduled in the UI!");

    await advisorContext.close();

    // -------------------------------------------------------------------------
    // 2. Coordinator Role Testing
    // -------------------------------------------------------------------------
    console.log("\n>>> TEST SUITE 2: Coordinator Role (coordinator@guc.edu.eg) <<<");
    const coordContext = await browser.newContext();
    const coordPage = await coordContext.newPage();
    await login(coordPage, "coordinator@guc.edu.eg", "Password1", "**/coordinator/students**");

    console.log(`[Coordinator] Navigating to advising workspace: ${workspaceUrl}`);
    await coordPage.goto(workspaceUrl, { waitUntil: "networkidle" });

    await coordPage.waitForSelector("text=Course slots & remaining capacities", { timeout: 10000 });
    console.log("[Coordinator] Verified course slots workspace accessible for coordinator.");

    // Verify course is already assigned from Advisor's action
    const coordContent = await coordPage.content();
    assert(
      coordContent.includes("CSEN 701") &&
      (coordContent.includes("Already assigned") || coordContent.includes("is already scheduled")),
      "Coordinator should see CSEN 701 is already scheduled for student"
    );
    console.log("[Coordinator] Confirmed schedule reflection and already-assigned protection!");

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
    // 4. Advising Student Role Testing (Access Controls)
    // -------------------------------------------------------------------------
    console.log("\n>>> TEST SUITE 4: Advising Student Role (advisingstudent2@student.guc.edu.eg) <<<");
    const advisingStudentContext = await browser.newContext();
    const advisingStudentPage = await advisingStudentContext.newPage();
    await login(advisingStudentPage, "advisingstudent2@student.guc.edu.eg", "Password1", "**/student/**");

    // Student navigating to staff advising schedule workspace URL directly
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

    // -------------------------------------------------------------------------
    // 5. Normal Student Role Testing (Access Controls)
    // -------------------------------------------------------------------------
    console.log("\n>>> TEST SUITE 5: Normal Student Role (normalstudent@student.guc.edu.eg) <<<");
    const normalStudentContext = await browser.newContext();
    const normalStudentPage = await normalStudentContext.newPage();
    await login(normalStudentPage, "normalstudent@student.guc.edu.eg", "Password1", "**/student/**");

    // Normal student trying to access staff advising schedule workspace
    console.log(`[Normal Student] Attempting access to staff URL: ${workspaceUrl}`);
    await normalStudentPage.goto(workspaceUrl, { waitUntil: "networkidle" });
    const normalStaffContent = await normalStudentPage.content();
    assert(
      normalStaffContent.includes("Schedule access restricted") ||
      normalStaffContent.includes("You do not have access") ||
      normalStudentPage.url() !== workspaceUrl,
      "Normal student must not have access to staff schedule editing workspace"
    );
    console.log("[Normal Student] Confirmed normal student blocked from staff workspace!");

    await normalStudentContext.close();

    console.log("\n=================================================");
    console.log("=== ALL BROWSER E2E ROLE & WORKFLOW TESTS PASSED! ===");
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
