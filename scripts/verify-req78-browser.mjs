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
  console.log("=== REQUIREMENT 78 BROWSER E2E VERIFICATION ===");
  console.log("=================================================");

  try {
    // -------------------------------------------------------------------------
    // 1. Advisor Role Testing (Assign slots then Remove Lab Slot)
    // -------------------------------------------------------------------------
    console.log("\n>>> TEST SUITE 1: Advisor Role (advisor@guc.edu.eg) <<<");
    const advisorContext = await browser.newContext();
    const advisorPage = await advisorContext.newPage();

    advisorPage.on("response", async (res) => {
      if (res.url().includes("/remove-slot")) {
        console.log(`[API Remove-Slot] status: ${res.status()}`);
        try {
          const body = await res.text();
          console.log(`[API Remove-Slot] body: ${body}`);
        } catch {}
      }
    });

    await login(advisorPage, "advisor@guc.edu.eg", "Password1", "**/advisor/students**");

    const workspaceUrl = `${BASE_URL}/advising/students/${TEST_STUDENT_ID}/schedule?termId=${TERM_ID}`;
    console.log(`[Advisor] Navigating to student schedule workspace: ${workspaceUrl}`);
    await advisorPage.goto(workspaceUrl, { waitUntil: "networkidle" });

    await advisorPage.waitForSelector("text=Course slots & remaining capacities", { timeout: 10000 });
    console.log("[Advisor] Verified 'Course slots & remaining capacities' panel rendered.");

    // Initial assignment: Select Lecture, Tutorial, Lab for CSEN 701
    await advisorPage.waitForSelector("text=Assign CSEN 701", { timeout: 10000 });
    console.log("[Advisor] Assigning initial slots for CSEN 701...");

    await advisorPage.locator('[role="radiogroup"][aria-label="Select lecture slot"] button[role="radio"]').first().click();
    await advisorPage.waitForTimeout(200);

    await advisorPage.locator('[role="radiogroup"][aria-label="Select tutorial slot"] button[role="radio"]').first().click();
    await advisorPage.waitForTimeout(200);

    await advisorPage.locator('[role="radiogroup"][aria-label="Select lab slot"] button[role="radio"]').first().click();
    await advisorPage.waitForTimeout(200);

    const assignBtn = advisorPage.locator('button:has-text("Assign slots to student")');
    await assignBtn.click();
    console.log("[Advisor] Clicked 'Assign slots to student'");

    await advisorPage
      .locator("text=Slots Assigned")
      .or(advisorPage.locator("text=Already assigned"))
      .first()
      .waitFor({ timeout: 10000 });
    console.log("[Advisor] Confirmed initial slot assignment completed!");

    // Verify assigned slots cards exist with Remove buttons
    const removeButtons = advisorPage.locator('button:has-text("Remove")');
    const removeCount = await removeButtons.count();
    assert(removeCount >= 3, "Each of the 3 assigned slots must have a Remove action button");
    console.log(`[Advisor] Confirmed ${removeCount} assigned slots have Remove buttons.`);

    // Find the lab slot card (the 3rd slot) and test cancellation prompt first
    const labRemoveBtn = advisorPage.locator('button:has-text("Remove")').last();
    await labRemoveBtn.click();
    console.log("[Advisor] Clicked 'Remove' on lab slot");

    await advisorPage.waitForSelector("text=Remove this lab slot? The seat will be released immediately.", { timeout: 5000 });
    console.log("[Advisor] Confirmed inline confirmation prompt displayed.");

    // Test Cancel on prompt
    const cancelPromptBtn = advisorPage.locator('button:has-text("Cancel")').last();
    await cancelPromptBtn.click();
    await advisorPage.waitForTimeout(300);
    const isCancelled = !(await advisorPage.locator("text=Remove this lab slot? The seat will be released immediately.").isVisible());
    assert(isCancelled, "Clicking Cancel must dismiss removal prompt");
    console.log("[Advisor] Confirmed Cancel dismissed removal prompt.");

    // Click Remove again and Confirm removal
    await labRemoveBtn.click();
    const confirmRemoveBtn = advisorPage.locator('button:has-text("Confirm removal")');
    await confirmRemoveBtn.click();
    console.log("[Advisor] Clicked 'Confirm removal'");

    // Wait for the slot removal to take effect
    await advisorPage.waitForTimeout(1500);

    // Verify only 2 slots remain in the assigned card (Lecture and Tutorial)
    const remainingRemoveButtons = advisorPage.locator('button:has-text("Remove")');
    const newCount = await remainingRemoveButtons.count();
    assert.equal(newCount, 2, "Exactly 2 slots should remain assigned after removing the lab slot");
    console.log("[Advisor] Verified exactly 2 slots remain on the student schedule!");

    await advisorContext.close();

    // -------------------------------------------------------------------------
    // 2. Coordinator Role Testing (Verify Reflection & Consistency)
    // -------------------------------------------------------------------------
    console.log("\n>>> TEST SUITE 2: Coordinator Role (coordinator@guc.edu.eg) <<<");
    const coordContext = await browser.newContext();
    const coordPage = await coordContext.newPage();
    await login(coordPage, "coordinator@guc.edu.eg", "Password1", "**/coordinator/students**");

    console.log(`[Coordinator] Navigating to advising workspace: ${workspaceUrl}`);
    await coordPage.goto(workspaceUrl, { waitUntil: "networkidle" });

    await coordPage.waitForSelector("text=Course slots & remaining capacities", { timeout: 10000 });
    const coordRemoveButtons = coordPage.locator('button:has-text("Remove")');
    const coordCount = await coordRemoveButtons.count();
    assert.equal(coordCount, 2, "Coordinator should also see exactly 2 remaining slots");
    console.log("[Coordinator] Confirmed schedule reflection and remaining slots for coordinator!");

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
    console.log("=== ALL REQUIREMENT 78 BROWSER E2E TESTS PASSED! ===");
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
