import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { hash } from "bcryptjs";
import mongoose from "mongoose";
import { chromium, type Page } from "playwright";
import { connectToDatabase } from "@/lib/db";
import { Term } from "@/models/Term";
import { User } from "@/models/User";
import { UserProfile } from "@/models/UserProfile";
import { cairoDateString } from "@/utils/termDates";

const uri = new URL(process.env.MONGODB_URI ?? "mongodb://invalid");
const baseURL = new URL(process.env.ADVISING_BROWSER_URL ?? "http://127.0.0.1:37118");
const screenshots = resolve(process.env.ADVISING_BROWSER_SCREENSHOTS ?? "/tmp/star-divas-advising-screenshots");
const password = `Isolated-${randomUUID()}`;
const dateIn = (days: number) => cairoDateString(new Date(Date.now() + days * 86_400_000));
const meetingDate = dateIn(2);
const studentId = "98-48001";
const people = {
  advisor: { fullName: "Dr. Lina Hassan", email: "lina.hassan@guc.edu.eg", role: "advisor" },
  student: { fullName: "Nour Ali", email: "nour.ali@student.guc.edu.eg", role: "advisingStudent" },
  classmate: { fullName: "Karim Salem", email: "karim.salem@student.guc.edu.eg", role: "advisingStudent" },
  coordinator: { fullName: "Mariam Hamdy", email: "mariam.hamdy@guc.edu.eg", role: "coordinator" },
} as const;

async function seed() {
  assert.equal(process.env.ADVISING_BROWSER_CONFIRM, "empty-local-replica-set");
  assert.equal(uri.protocol, "mongodb:");
  assert.equal(uri.hostname, "127.0.0.1");
  assert.match(uri.pathname, /^\/advising_browser_[a-z0-9_]+$/);
  assert.equal(baseURL.hostname, "127.0.0.1");
  const { connection } = await connectToDatabase();
  const db = connection.db!;
  try {
    assert.equal(db.databaseName, uri.pathname.slice(1));
    assert.ok((await db.admin().command({ hello: 1 })).setName, "A replica set is required.");
    for (const { name } of await db.listCollections().toArray()) {
      assert.equal(await db.collection(name).estimatedDocumentCount(), 0, `Test database has existing data in ${name}`);
    }

    await Term.create({
      academicYear: "2026/2027", season: "Winter",
      termStart: dateIn(-20), termEnd: dateIn(40),
      teachingStart: dateIn(-15), teachingEnd: dateIn(35),
      advisingDeadline: dateIn(30), swapDeadline: dateIn(32),
    });
    const passwordHash = await hash(password, 4);
    const common = { passwordHash, accountStatus: "active" } as const;
    const advisor = await User.create({ ...people.advisor, ...common, inAdvisingSystem: true });
    await UserProfile.create({ userId: advisor._id, roomNumber: "C7.203" });
    await User.insertMany([{
      ...people.student, ...common, studentId, assignedAdvisorId: advisor._id,
      faculty: "MET", major: "CS", currentSemester: 7,
    }, {
      ...people.classmate, ...common, studentId: "98-48002", assignedAdvisorId: advisor._id,
      faculty: "MET", major: "CS", currentSemester: 7,
    }, { ...people.coordinator, ...common }]);
  } finally {
    await mongoose.disconnect();
  }
}

async function capture(page: Page, name: string) {
  await page.evaluate(() => new Promise<void>((ready) => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    requestAnimationFrame(() => ready());
  }));
  await page.screenshot({ path: resolve(screenshots, `${name}.png`), fullPage: true, animations: "disabled" });
}

async function run() {
  await seed();
  await mkdir(screenshots, { recursive: true });
  const browser = await chromium.launch();
  const errors: string[] = [];
  try {
    async function login(role: keyof typeof people, width = 1280) {
      const context = await browser.newContext({ baseURL: baseURL.origin, viewport: { width, height: 900 } });
      const page = await context.newPage();
      page.on("pageerror", (error) => errors.push(`${role}: ${error.message}`));
      await page.goto("/login");
      await page.getByLabel("GUC email").fill(people[role].email);
      await page.getByLabel("Password", { exact: true }).fill(password);
      await page.getByRole("button", { name: "Log in" }).click();
      await page.waitForURL(/\/(student\/schedule|advisor\/students|coordinator\/students)$/);
      return page;
    }

    const [advisor, student, coordinator, classmate] = await Promise.all([
      login("advisor"), login("student"), login("coordinator"), login("classmate", 390),
    ]);

    async function openFromDrawer(page: Page, name: string) {
      await page.getByRole("button", { name: "Open navigation menu" }).click();
      await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name, exact: true }).click();
    }
    async function publish() {
      const button = advisor.getByRole("button", { name: "Publish availability", exact: true });
      const invalid = await button.evaluate((element) =>
        [...((element as HTMLButtonElement).form?.querySelectorAll("input:invalid") ?? [])].map((input) =>
          [(input as HTMLInputElement).type, (input as HTMLInputElement).value, (input as HTMLInputElement).validationMessage]));
      assert.deepEqual(invalid, [], "Publish form must be valid before submission");
      const response = advisor.waitForResponse((response) =>
        response.url().endsWith("/api/advising/availability") && response.request().method() === "POST", { timeout: 8000 });
      await button.click();
      const result = await response;
      assert.equal(result.status(), 201, await result.text());
      await advisor.getByText("Availability published.", { exact: true }).waitFor();
    }

    await openFromDrawer(advisor, "Office hours");
    await advisor.getByLabel("Date", { exact: true }).fill(meetingDate);
    await advisor.getByLabel("Start time (Cairo)", { exact: true }).fill("10:00");
    await publish();
    await advisor.getByRole("button", { name: /withdraw/i }).first().waitFor();
    await capture(advisor, "01-advisor-publishes");

    await openFromDrawer(student, "Meet your advisor");
    const book = student.getByRole("button", { name: /^Book appointment on /i }).first();
    await book.waitFor();
    await capture(student, "02-student-available-slot");
    await book.click();
    const bookingDialog = student.getByRole("dialog", { name: "Book appointment" });
    await bookingDialog.waitFor();
    await capture(student, "03-student-confirms-booking");
    await bookingDialog.getByRole("button", { name: "Confirm booking" }).click();
    await student.getByText("Appointment booked.", { exact: true }).waitFor();
    await student.getByRole("button", { name: /^Cancel appointment with /i }).waitFor();
    await capture(student, "04-student-booked");

    await advisor.goto("/notifications");
    await advisor.getByText(/appointment booked|office.hours booked/i).first().waitFor();
    await capture(advisor, "05-advisor-notification");
    await advisor.getByRole("link", { name: /view details: .*booked/i }).click();
    await advisor.waitForURL(/\/advisor\/office-hours(?:[?#].*)?$/);
    await advisor.getByText(people.student.fullName, { exact: true }).waitFor();
    await capture(advisor, "05b-advisor-sees-appointment");

    const composer = (page: Page) => page.getByRole("textbox", { name: /message/i });
    const send = async (page: Page, text: string) => {
      await composer(page).fill(text);
      await page.getByRole("button", { name: /^(send|send message)$/i }).click();
      await page.getByRole("log", { name: "Advising messages" }).getByText(text, { exact: true }).waitFor();
    };
    const question = "Could we discuss my elective options at our appointment?";
    const reply = "Yes. Bring the two courses you are considering and we can compare them.";
    await send(student, question);
    await capture(student, "06-student-sends-message");

    await advisor.goto(`/advisor/students/${studentId}`);
    await advisor.getByRole("link", { name: "Advising chat" }).click();
    await advisor.getByText(question, { exact: true }).waitFor();
    await send(advisor, reply);
    await capture(advisor, "07-advisor-replies");

    await student.getByText(reply, { exact: true }).waitFor({ timeout: 20_000 });
    await capture(student, "08-student-receives-reply");
    await student.reload();
    await student.getByText(reply, { exact: true }).waitFor();

    await coordinator.goto(`/coordinator/students/${studentId}`);
    await coordinator.getByRole("link", { name: "Advising chat" }).click();
    await coordinator.getByText(question, { exact: true }).waitFor();
    await coordinator.getByText(reply, { exact: true }).waitFor();
    assert.equal(await composer(coordinator).count(), 0, "Coordinator must not be able to compose");
    await capture(coordinator, "09-coordinator-read-only");

    const endpoint = `/api/advising/students/${studentId}/messages`;
    assert.equal((await classmate.request.get(endpoint)).status(), 403);
    const thread = await (await student.request.get(endpoint)).json();
    const { termId, assignmentToken } = thread.data ?? thread;
    const posted = await coordinator.request.post(endpoint, {
      headers: { Origin: baseURL.origin }, data: { termId, assignmentToken, text: "Cannot write" },
    });
    assert.equal(posted.status(), 403);
    await classmate.goto("/student/advising");
    await classmate.getByRole("heading", { name: "Meet your advisor" }).waitFor();
    await classmate.getByText(people.advisor.fullName, { exact: false }).first().waitFor();
    await classmate.getByText("No open slots", { exact: true }).waitFor();
    assert.equal(await classmate.getByRole("button", { name: /^Book appointment on /i }).count(), 0);
    assert.ok(await classmate.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));

    await advisor.goto("/advisor/office-hours");
    await advisor.getByRole("combobox", { name: "Repeat", exact: true }).click();
    await advisor.getByRole("option", { name: "Weekly", exact: true }).click();
    await advisor.getByLabel("First date", { exact: true }).fill(meetingDate);
    await advisor.getByLabel("Start time (Cairo)", { exact: true }).fill("10:30");
    await advisor.getByLabel("Repeat until", { exact: true }).fill(dateIn(9));
    await publish();
    await advisor.getByRole("button", { name: /^Withdraw slot on .*, 10:30/ }).nth(1).waitFor();
    await capture(advisor, "10a-advisor-publishes-weekly-slots");
    await student.getByRole("button", { name: "Refresh availability" }).click();
    await student.getByRole("button", { name: /^Reschedule appointment with / }).click();
    const reschedule = student.getByRole("dialog", { name: "Reschedule appointment" });
    await reschedule.getByRole("group", { name: "New time (Cairo)" }).getByRole("button", { name: /, 10:30/ }).first().click();
    await reschedule.getByRole("button", { name: "Confirm reschedule" }).click();
    await student.getByText("Appointment rescheduled.", { exact: true }).waitFor();
    await student.getByRole("button", { name: /^Cancel appointment with .*, 10:30/ }).waitFor();
    await capture(student, "10-student-reschedules");
    await student.getByRole("button", { name: /^Cancel appointment with .*, 10:30/ }).click();
    await student.getByRole("button", { name: "Confirm cancellation" }).click();
    await student.getByText("Appointment cancelled.", { exact: true }).waitFor();
    await student.getByRole("button", { name: /^Book appointment on .*, 10:30/ }).first().waitFor();
    await capture(student, "11-student-cancels");
    await advisor.goto("/notifications");
    await advisor.getByText(/appointment rescheduled|office.hours rescheduled/i).first().waitFor();
    await advisor.getByText(/appointment cancelled|office.hours cancelled/i).first().waitFor();
    await capture(advisor, "12-advisor-receives-changes");

    await advisor.goto("/advisor/office-hours");
    const withdraw = advisor.getByRole("button", { name: /^Withdraw slot on .*, 10:30/ });
    await withdraw.nth(1).waitFor();
    const withdrawnLabel = await withdraw.last().getAttribute("aria-label");
    assert.ok(withdrawnLabel);
    const selectedSlot = advisor.getByRole("button", { name: withdrawnLabel, exact: true });
    await selectedSlot.click();
    await advisor.getByRole("button", { name: "Confirm withdrawal" }).click();
    await advisor.getByText("Availability withdrawn.", { exact: true }).waitFor();
    await selectedSlot.waitFor({ state: "hidden" });
    await withdraw.first().waitFor();
    assert.equal(await withdraw.count(), 1);
    await capture(advisor, "13-advisor-withdraws-slot");

    assert.deepEqual(errors, [], "Uncaught browser errors");
    console.log(`Advising browser walkthrough passed; screenshots: ${screenshots}`);
  } finally {
    await browser.close();
  }
}

run().catch((error: unknown) => { console.error(error); process.exitCode = 1; });
