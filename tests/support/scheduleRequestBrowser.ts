import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { createServer } from "node:net";
import path from "node:path";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";

interface BrowserFixture {
  people: Array<{ email: string; fullName: string; studentId?: string }>;
  password: string; term: string; losingStudent: string; losingRequest: string; normalPartnerIndex: number;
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
    env: { ...process.env, SESSION_SECRET: randomBytes(32).toString("hex"), SMTP_USER: "", SMTP_PASS: "" },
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
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${name} page overflows at ${width}px`);
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({ path: path.join(screenshots, `${name}-${width}.png`), fullPage: true });
      }
      await page.setViewportSize({ width: 1280, height: 900 });
    }
    const normal = await signIn(0);
    await normal.goto(`/student/schedule?term=${fixture.term}`);
    await normal.getByRole("heading", { name: "Whole-schedule swaps", exact: true }).waitFor();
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
    await normal.getByRole("button", { name: "Eligible open swaps", exact: true }).click();
    await normal.getByRole("button", { name: "Complete swap into group 1", exact: true }).click();
    await visible(normal, "Swap completed. Your schedule has been updated.");
    await responsive(normal, "normal-swaps");

    const studentIndex = fixture.people.findIndex(person => person.studentId === fixture.losingStudent);
    assert.ok(studentIndex >= 0);
    const student = await signIn(studentIndex);
    await student.goto(`/student/slot-changes?term=${fixture.term}`);
    await student.getByRole("button", { name: "View request details", exact: true }).first().waitFor();
    assert.equal(await student.locator("article").count(), 1, "Student history must remain self-only");
    await responsive(student, "student-requests");

    const advisor = await signIn(5);
    await advisor.goto(`/advising/slot-changes?term=${fixture.term}`);
    await advisor.getByLabel("Search by student ID, student name or course code", { exact: true }).fill(fixture.losingStudent);
    await advisor.getByRole("button", { name: "Apply filters", exact: true }).click();
    await advisor.getByRole("button", { name: "View request details", exact: true }).click();
    await advisor.getByRole("combobox", { name: "Exact replacement meeting", exact: true }).click();
    await advisor.getByRole("option", { name: /REQUEST-L4/ }).click();
    await advisor.getByLabel("Response note (optional)", { exact: true }).fill("Browser-approved replacement");
    await responsive(advisor, "staff-comparison");
    await advisor.getByRole("button", { name: "Approve replacement", exact: true }).click();
    await advisor.getByText("Approved replacement: REQUEST-L4", { exact: true }).first().waitFor();
    await advisor.getByRole("button", { name: "Back to results", exact: true }).click();
    assert.equal(await advisor.getByLabel("Search by student ID, student name or course code", { exact: true }).inputValue(), fixture.losingStudent);
    await student.reload();
    await visible(student, "Approved replacement: REQUEST-L4");
    await student.goto(`/student/schedule?term=${fixture.term}`);
    await student.getByRole("combobox", { name: "Assigned meeting", exact: true }).click();
    await student.getByRole("option", { name: /CSEN 901/ }).click();
    await student.getByLabel("Preference note (optional)", { exact: true }).fill("Browser request then withdrawal");
    await student.getByRole("button", { name: "Submit slot-change request", exact: true }).click();
    await visible(student, "Request submitted. Your timetable stays unchanged until staff approval.");
    await student.goto(`/student/slot-changes?term=${fixture.term}`);
    await student.getByRole("button", { name: "Withdraw request", exact: true }).click();
    await student.locator("article").getByText("Withdrawn", { exact: true }).first().waitFor();
    const coordinator = await signIn(6);
    await coordinator.goto(`/advising/slot-changes?term=${fixture.term}`);
    await coordinator.getByRole("heading", { name: "Slot-change requests", exact: true }).waitFor();
    await coordinator.getByRole("button", { name: "Open navigation menu", exact: true }).click();
    await coordinator.getByRole("dialog", { name: "Navigation menu", exact: true }).getByRole("link", { name: "Pending work", exact: true }).waitFor();
    await coordinator.getByRole("button", { name: "Close navigation menu", exact: true }).click();
    await coordinator.getByRole("button", { name: "View request details", exact: true }).first().waitFor();
    await responsive(coordinator, "coordinator-requests");
    assert.equal((await coordinator.context().request.get("/api/slot-change-requests")).status(), 200);
    assert.equal((await normal.context().request.get("/api/slot-change-requests")).status(), 403);
    assert.equal((await advisor.context().request.get(`/api/schedule-swaps?term=${fixture.term}`)).status(), 403);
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
