import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import path from "node:path";
import { PDFDocument } from "pdf-lib";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";

interface BrowserFixture {
  people: Array<{ email: string; fullName: string; studentId?: string }>;
  password: string; term: string; losingStudent: string; losingRequest: string; normalPartnerIndex: number;
  setDeadlines: (closed: boolean) => Promise<void>;
}
export async function verifyScheduleRequestBrowser(fixture: BrowserFixture) {
  assert.match(new URL(process.env.MONGODB_URI!).pathname, /^\/acl_req_test_[a-f\d]{24}$/);
  const socket = createServer();
  await new Promise<void>(resolve => socket.listen(0, "127.0.0.1", resolve));
  const address = socket.address(); assert.ok(address && typeof address !== "string");
  const port = address.port;
  await new Promise<void>((resolve, reject) => socket.close(error => error ? reject(error) : resolve()));
  const base = `http://localhost:${port}`;
  const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(port)], {
    cwd: process.cwd(), windowsHide: true, stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, SESSION_SECRET: randomBytes(32).toString("hex"), SMTP_USER: "", SMTP_PASS: "", ADVISING_REMINDERS: "disabled", ADVISING_REMINDER_EMAILS: "disabled" },
  });
  let diagnostic = "";
  server.stderr.on("data", chunk => { diagnostic = (diagnostic + String(chunk)).slice(-4000); });
  server.stdout.on("data", () => {});
  const contexts: BrowserContext[] = [];
  let browser: Browser | undefined;
  const screenshots = path.resolve(".cache/schedule-request-qa");
  await mkdir(screenshots, { recursive: true });
  try {
    browser = await chromium.launch({ channel: "msedge", headless: true });
    let ready = false;
    for (let attempt = 0; attempt < 100; attempt++) {
      try { const response = await fetch(`${base}/login`); if (response.ok) { ready = true; break; } } catch {}
      if (server.exitCode !== null) throw new Error("Production test server exited before startup.");
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    assert.ok(ready, "Production test server did not become ready");
    const errors: string[] = [];
    async function signIn(index: number) {
      const context = await browser!.newContext({ baseURL: base, viewport: { width: 1280, height: 900 } });
      contexts.push(context);
      const response = await context.request.post("/api/auth/login", { data: { email: fixture.people[index].email, password: fixture.password }, headers: { origin: base } });
      assert.equal(response.status(), 200, "Fixture login must use the actual authentication API");
      const page = await context.newPage();
      page.on("pageerror", error => errors.push(error.message));
      return page;
    }
    async function visible(page: Page, text: string) { await page.getByText(text, { exact: true }).waitFor(); }
    async function responsive(page: Page, name: string) {
      for (const width of [1280, 900, 390]) {
        await page.setViewportSize({ width, height: 900 });
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({ path: path.join(screenshots, `${name}-${width}.png`), fullPage: true });
        const measured = await page.evaluate(() => ({ page: document.documentElement.scrollWidth, viewport: window.innerWidth }));
        assert.ok(measured.page <= measured.viewport + 1, `${name} page overflows at ${width}px (measured ${measured.page}px)`);
        const filters = page.getByRole("button", { name: /^Filters/ });
        if (await filters.count()) {
          if (await filters.getAttribute("aria-expanded") !== "true") await filters.click();
          const panel = page.getByRole("region", { name: "Filters", exact: true });
          const bounds = await panel.boundingBox();
          assert.ok(bounds && bounds.x >= 0 && bounds.x + bounds.width <= width + 1,
            `${name} filters leave the viewport at ${width}px`);
          await page.screenshot({ path: path.join(screenshots, `${name}-filters-${width}.png`), fullPage: true });
          await panel.getByRole("combobox").first().focus();
          await panel.getByRole("combobox").first().press("Escape");
          await panel.waitFor({ state: "hidden" });
          assert.ok(await filters.evaluate(element => document.activeElement === element), "Closing filters restores trigger focus");
        }
      }
      await page.setViewportSize({ width: 1280, height: 900 });
    }
    const normal = await signIn(0);
    await normal.goto(`/student/schedule?term=${fixture.term}`);
    await normal.getByRole("heading", { name: "Whole-schedule swaps", exact: true }).waitFor();
    const weekly = await normal.context().request.get(`/api/schedules/weekly?term=${fixture.term}`);
    const weeklyData = (await weekly.json()).data;
    assert.equal(weekly.status(), 200); assert.equal(weeklyData.slots.length, 3);
    assert.deepEqual(weeklyData.slots.map((slot: { type: string }) => slot.type).sort(), ["lab", "lecture", "tutorial"]);
    assert.deepEqual(weeklyData.daysOff, ["Tuesday", "Wednesday", "Thursday"]);
    assert.equal(weeklyData.totalRegisteredCreditHours, 6);
    assert.equal(weeklyData.registeredCourses[0].creditHours, 6);
    await normal.getByRole("list", { name: "Registered course list" }).getByRole("button", { name: /CSEN 901/ }).click();
    for (const type of ["Lectures", "Tutorials", "Labs"]) await normal.getByRole("heading", { name: type, exact: true }).waitFor();
    const pdf = await normal.context().request.get(`/api/schedules/weekly/pdf?term=${fixture.term}`);
    assert.equal(pdf.status(), 200); assert.match(pdf.headers()["content-type"], /application\/pdf/);
    assert.ok((await PDFDocument.load(await pdf.body())).getPageCount() > 0);
    await writeFile(path.join(screenshots, "normal-schedule.pdf"), await pdf.body());
    const download = normal.waitForEvent("download");
    await normal.getByRole("button", { name: "Download schedule as PDF", exact: true }).click();
    assert.match((await download).suggestedFilename(), /\.pdf$/);
    const preview = normal.getByRole("tablist", { name: "Destination groups", exact: true });
    await preview.getByRole("tab", { name: "Group 3", exact: true }).click();
    await normal.getByRole("heading", { name: "Group 3 weekly schedule", exact: true }).waitFor();
    await normal.getByRole("group", { name: "Desired destination groups" }).getByRole("button", { name: /Group 3/ }).click();
    await normal.getByRole("button", { name: "Submit swap request", exact: true }).click();
    await visible(normal, "Swap request submitted.");
    await normal.getByRole("button", { name: "Withdraw request", exact: true }).click();
    await visible(normal, "Swap request withdrawn.");
    const partner = await signIn(fixture.normalPartnerIndex);
    await partner.goto(`/student/schedule?term=${fixture.term}`);
    await partner.getByRole("group", { name: "Desired destination groups" }).getByRole("button", { name: /Group 2/ }).click();
    await partner.getByRole("button", { name: "Submit swap request", exact: true }).click();
    await visible(partner, "Swap request submitted.");
    await normal.getByRole("tab", { name: "Eligible open swaps", exact: true }).click();
    await normal.getByRole("button", { name: "Complete swap into group 1", exact: true }).click();
    await visible(normal, "Swap completed. Your schedule has been updated.");
    await responsive(normal, "normal-swaps");

    const studentIndex = fixture.people.findIndex(person => person.studentId === fixture.losingStudent);
    assert.ok(studentIndex >= 0);
    const student = await signIn(studentIndex);
    await student.goto(`/student/slot-changes?term=${fixture.term}`);
    await student.getByRole("button", { name: "View request details", exact: true }).first().waitFor();
    const otherStudentIds = fixture.people.flatMap(person => person.studentId && person.studentId !== fixture.losingStudent ? [person.studentId] : []);
    for (const card of await student.locator("article").all()) {
      const cardText = await card.innerText();
      for (const otherStudentId of otherStudentIds) assert.doesNotMatch(cardText, new RegExp(otherStudentId), "Student history must remain self-only");
    }
    assert.equal(await student.getByRole("link", { name: "Back to schedule", exact: true }).getAttribute("href"), `/student/schedule?term=${fixture.term}`);
    await responsive(student, "student-requests");

    const advisor = await signIn(5);
    let failOptions = true;
    await advisor.route("**/api/advisors", route => failOptions ? route.fulfill({ status: 503, contentType: "text/html", body: "Unavailable" }) : route.continue());
    await advisor.goto(`/advising/slot-changes?term=${fixture.term}`);
    await advisor.getByRole("button", { name: /^Filters/ }).click();
    await advisor.getByRole("button", { name: "Retry Advisor options", exact: true }).waitFor();
    failOptions = false;
    await advisor.getByRole("button", { name: "Retry Advisor options", exact: true }).click();
    await advisor.getByLabel("Search requests", { exact: true }).fill(fixture.losingStudent);
    await advisor.getByRole("combobox", { name: "Request status", exact: true }).click();
    await advisor.getByRole("option", { name: "Pending", exact: true }).click();
    await advisor.getByLabel("Course code", { exact: true }).fill("CSEN 901");
    await advisor.getByRole("combobox", { name: "Advisor", exact: true }).click();
    await advisor.getByRole("option", { name: /Request Test Advisor/ }).click();
    await advisor.getByRole("button", { name: "Apply", exact: true }).click();
    let failDetails = true;
    await advisor.route("**/api/slot-change-requests/*", route => failDetails && route.request().method() === "GET"
      ? route.fulfill({ status: 503, contentType: "text/html", body: "Unavailable" }) : route.continue());
    await advisor.getByRole("button", { name: "View request details", exact: true }).click();
    await advisor.getByRole("button", { name: "Retry request details", exact: true }).waitFor();
    failDetails = false;
    await advisor.getByRole("button", { name: "Retry request details", exact: true }).click();
    await advisor.getByRole("combobox", { name: "Exact replacement meeting", exact: true }).click();
    await advisor.getByRole("option", { name: /REQUEST-L4/ }).click();
    await advisor.getByLabel("Response note (optional)", { exact: true }).fill("Browser-approved replacement");
    await advisor.waitForTimeout(350);
    await responsive(advisor, "staff-comparison");
    await advisor.route("**/api/slot-change-requests/*", async route => {
      if (route.request().method() === "PATCH") await new Promise(resolve => setTimeout(resolve, 500));
      await route.continue();
    });
    await advisor.getByRole("button", { name: "Approve replacement", exact: true }).click();
    assert.ok(await advisor.getByRole("button", { name: "Back to results", exact: true }).isDisabled(), "Pending decisions must prevent switching results");
    await visible(advisor, "Slot-change request approved. The student's timetable has been updated.");
    await advisor.getByText("Approved replacement: REQUEST-L4", { exact: true }).first().waitFor();
    await advisor.getByRole("button", { name: "Back to results", exact: true }).click();
    assert.equal(await advisor.getByLabel("Search requests", { exact: true }).inputValue(), fixture.losingStudent);
    await student.reload();
    await visible(student, "Approved replacement: REQUEST-L4");
    await student.goto(`/student/schedule?term=${fixture.term}`);
    await student.getByRole("combobox", { name: "Meeting to change", exact: true }).click();
    assert.equal(await student.getByRole("button", { name: "Download schedule as PDF", exact: true }).count(), 0, "Review-ready schedules cannot download a final PDF");
    assert.equal((await student.context().request.get(`/api/schedules/weekly/pdf?term=${fixture.term}`)).status(), 404);
    await student.getByRole("option", { name: /CSEN 901 · lecture/ }).click();
    await student.getByLabel("Preference note (optional)", { exact: true }).fill("Browser request then withdrawal");
    await advisor.goto("/notifications");
    const submissionResponse = student.waitForResponse(response => response.url().includes("/api/slot-change-requests") && response.request().method() === "POST");
    await student.getByRole("button", { name: "Submit slot-change request", exact: true }).click();
    await visible(student, "Request submitted. Your timetable stays unchanged until staff approval.");
    const newRequestId = (await (await submissionResponse).json()).data.id;
    const submittedNotice = advisor.locator("li").filter({ has: advisor.getByRole("heading", { name: "Slot-change request submitted", exact: true }) }).filter({ hasText: newRequestId });
    await submittedNotice.waitFor({ timeout: 20000 });
    await submittedNotice.getByRole("button", { name: "Mark as read: Slot-change request submitted", exact: true }).click();
    await submittedNotice.getByRole("button", { name: "Mark as read: Slot-change request submitted", exact: true }).waitFor({ state: "hidden" });
    assert.equal(await submittedNotice.getByText("Unread", { exact: true }).count(), 0);
    await student.goto(`/student/slot-changes?term=${fixture.term}`);
    await student.getByRole("button", { name: "Withdraw request", exact: true }).click();
    await student.locator("article").getByText("Withdrawn", { exact: true }).first().waitFor();
    await visible(student, "Your pending slot-change request was withdrawn.");
    const withdrawnNotice = advisor.locator("li").filter({ has: advisor.getByRole("heading", { name: "Slot-change request withdrawn", exact: true }) }).filter({ hasText: newRequestId });
    await withdrawnNotice.waitFor({ timeout: 20000 });
    await submittedNotice.getByRole("button", { name: "Mark as read: Slot-change request submitted", exact: true }).waitFor({ state: "hidden" });
    assert.equal(await submittedNotice.getByText("Unread", { exact: true }).count(), 0);
    await responsive(advisor, "advisor-slot-notifications");
    await withdrawnNotice.getByRole("link", { name: "View details: Slot-change request withdrawn", exact: true }).click();
    await advisor.getByRole("heading", { name: "Slot-change requests", exact: true }).waitFor();
    assert.equal(new URL(advisor.url()).searchParams.get("term"), fixture.term);
    const advisorFeed = await advisor.context().request.get("/api/notifications?limit=50");
    const advisorItems = (await advisorFeed.json()).data.items;
    assert.equal(advisorItems.find((item: { title: string; message: string }) => item.title === "Slot-change request submitted" && item.message.includes(newRequestId))?.isRead, true);
    assert.equal(advisorItems.filter((item: { title: string; message: string }) => item.title === "Slot-change request withdrawn" && item.message.includes(newRequestId)).length, 1);
    const studentFeed = await student.context().request.get("/api/notifications?limit=50");
    assert.ok(!(await studentFeed.json()).data.items.some((item: { message: string }) => item.message.includes(newRequestId)));
    await student.goto(`/student/schedule?term=${fixture.term}`);
    await student.getByRole("combobox", { name: "Meeting to change", exact: true }).click();
    await student.getByRole("option", { name: /CSEN 901 · tutorial/ }).click();
    await student.getByLabel("Preference note (optional)", { exact: true }).fill("Browser rejection case");
    await student.getByRole("button", { name: "Submit slot-change request", exact: true }).click();
    await visible(student, "Request submitted. Your timetable stays unchanged until staff approval.");
    const coordinator = await signIn(6);
    await coordinator.goto(`/advising/slot-changes?term=${fixture.term}`);
    await coordinator.getByRole("heading", { name: "Slot-change requests", exact: true }).waitFor();
    await coordinator.setViewportSize({ width: 900, height: 900 });
    await coordinator.getByRole("button", { name: "Open navigation menu", exact: true }).click();
    await coordinator.getByRole("dialog", { name: "Navigation menu", exact: true }).getByRole("link", { name: "Pending work", exact: true }).waitFor();
    await coordinator.getByRole("button", { name: "Close navigation menu", exact: true }).click();
    await coordinator.setViewportSize({ width: 1280, height: 900 });
    await coordinator.getByRole("button", { name: "View request details", exact: true }).first().waitFor();
    await responsive(coordinator, "coordinator-requests");
    await coordinator.getByRole("button", { name: /^Filters/ }).click();
    await coordinator.getByRole("combobox", { name: "Request status", exact: true }).click();
    await coordinator.getByRole("option", { name: "Pending", exact: true }).click();
    await coordinator.getByRole("button", { name: "Apply", exact: true }).click();
    await coordinator.getByRole("button", { name: "View request details", exact: true }).click();
    await coordinator.getByRole("combobox", { name: "Exact replacement meeting", exact: true }).waitFor();
    assert.ok(await coordinator.getByRole("button", { name: "Approve replacement", exact: true }).isDisabled());
    await coordinator.getByLabel("Response note (optional)", { exact: true }).fill("Keep the assigned tutorial.");
    await coordinator.getByRole("button", { name: "Reject request", exact: true }).click();
    await visible(coordinator, "Slot-change request rejected. The student's timetable is unchanged.");
    await student.goto(`/student/slot-changes?term=${fixture.term}`);
    await student.getByText("Keep the assigned tutorial.", { exact: true }).waitFor();
    assert.equal((await coordinator.context().request.get("/api/slot-change-requests")).status(), 200);
    assert.equal((await normal.context().request.get("/api/slot-change-requests")).status(), 403);
    assert.equal((await advisor.context().request.get(`/api/schedule-swaps?term=${fixture.term}`)).status(), 403);
    // Closing the windows must disable both student forms, preserve history,
    // and enforce the same deadline through direct HTTP requests.
    await fixture.setDeadlines(true);
    try {
      await normal.goto(`/student/schedule?term=${fixture.term}`);
      await normal.getByText(/The deadline has passed, but your request history is still available below/).waitFor();
      assert.ok(await normal.getByRole("button", { name: "Submit swap request", exact: true }).isDisabled());
      assert.equal((await normal.context().request.post("/api/schedule-swaps", { data: { term: fixture.term, desiredGroups: [3] }, headers: { origin: base } })).status(), 409);
      await student.goto(`/student/schedule?term=${fixture.term}`);
      await student.getByText(/The deadline has passed, but your request history remains available/).waitFor();
      assert.ok(await student.getByRole("button", { name: "Submit slot-change request", exact: true }).isDisabled());
      await responsive(student, "closed-advising-window");
    } finally { await fixture.setDeadlines(false); }
    const admin = await signIn(7);
    await admin.goto(`/admin/students/${fixture.losingStudent}/schedule?term=${fixture.term}`);
    await admin.getByRole("heading", { name: "Student schedule", exact: true }).waitFor();
    await admin.getByRole("heading", { name: "Weekly timetable", exact: true }).waitFor();
    for (const action of ["Mark ready for student review", "Process schedule", "Reopen schedule", "Assign slots"]) {
      assert.equal(await admin.getByRole("button", { name: action, exact: true }).count(), 0, "Administrators must have read-only schedule controls");
    }
    for (const action of ["assign-slots", "change-slot", "remove-slot", "ready-for-review", "process", "reopen"]) {
      assert.equal((await admin.context().request.post(`/api/schedules/advising/${action}`, { data: {}, headers: { origin: base } })).status(), 403, `Admin cannot ${action}`);
      assert.equal((await admin.context().request.post(`/api/schedules/${action}`, { data: {}, headers: { origin: base } })).status(), 403, `Admin cannot use the ${action} alias`);
    }
    await responsive(admin, "admin-read-only");
    assert.equal((await admin.context().request.get(`/api/schedule-templates?term=${fixture.term}`)).status(), 200, "Admin retains template read access");
    assert.equal((await admin.context().request.get("/api/schedule-templates?meta=terms")).status(), 200, "Admin retains term lookups");
    assert.equal((await admin.context().request.post("/api/schedules/assign-group", { data: {}, headers: { origin: base } })).status(), 403);
    const templates = (await (await admin.context().request.get(`/api/schedule-templates?term=${fixture.term}`)).json()).data;
    assert.ok(templates.length > 0);
    const templateId = templates[0].id;
    const details = await admin.context().request.get(`/api/schedule-templates/${templateId}`);
    assert.equal(details.status(), 200);
    const template = (await details.json()).data;
    assert.equal((await admin.context().request.post("/api/schedule-templates", { data: { ...template, term: fixture.term }, headers: { origin: base } })).status(), 403);
    assert.equal((await admin.context().request.patch(`/api/schedule-templates/${templateId}`, { data: { isPublished: true }, headers: { origin: base } })).status(), 403);
    assert.equal((await admin.context().request.delete(`/api/schedule-templates/${templateId}`, { headers: { origin: base } })).status(), 403);
    await admin.goto(`/students/${fixture.losingStudent}/schedule?term=${fixture.term}`);
    await admin.getByRole("heading", { name: "Weekly timetable", exact: true }).waitFor();
    assert.equal(await admin.getByRole("button", { name: "Process schedule", exact: true }).count(), 0, "Shared schedule route also respects read-only access");
    await admin.goto("/admin/students");
    await admin.getByRole("link", { name: /^Open student/ }).first().waitFor();
    assert.equal(await admin.getByRole("button", { name: /^(Assign|Reassign) group$/ }).count(), 0, "Admin directory has no assignment actions");
    if (process.env.UI_UPGRADE_QA === "1") {
      const { verifyUiUpgradeBrowser } = await import("./uiUpgradeBrowser");
      await verifyUiUpgradeBrowser({ browser, base, signIn, fixture });
    }
    assert.deepEqual(errors, [], "Browser must have no uncaught client errors");
  } catch (error) {
    // Keep connection strings/passwords out of test output, including server diagnostics.
    if (diagnostic.includes("EADDRINUSE")) throw new Error("The test server port was claimed by another process.");
    throw error;
  } finally {
    for (const context of contexts) await context.close();
    await browser?.close();
    server.kill();
    if (server.exitCode === null) await new Promise<void>(resolve => {
      server.once("exit", () => resolve()); setTimeout(resolve, 5000);
    });
  }
}
