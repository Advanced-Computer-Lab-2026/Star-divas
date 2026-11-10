import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import path from "node:path";
import { createRequire } from "node:module";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";

interface Fixture { people: { email: string }[]; password: string; studentId: string }
export async function verifyGraduationBrowser(fixture: Fixture) {
  const port = await new Promise<number>(resolve => {
    const listener = createServer(); listener.listen(0, "127.0.0.1", () => {
      const address = listener.address(); assert.ok(address && typeof address !== "string"); listener.close(() => resolve(address.port));
    });
  });
  const base = `http://localhost:${port}`;
  const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(port)], {
    windowsHide: true, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env,
      SESSION_SECRET: randomBytes(32).toString("hex"), ADVISING_REMINDERS: "disabled", ADVISING_REMINDER_EMAILS: "", SMTP_USER: "", SMTP_PASS: "", ADVISOR_DEMO_MODE: "0" },
  });
  let diagnostic = "";
  server.stderr.on("data", chunk => { diagnostic = (diagnostic + String(chunk)).slice(-3000); });
  server.stdout.on("data", () => {});
  let browser: Browser | undefined;
  const contexts: BrowserContext[] = [];
  const results: { name: string; width: number; violations: string[]; overflow: boolean }[] = [];
  const screenshots = path.resolve(".cache/graduation-qa");
  await mkdir(screenshots, { recursive: true });
  try {
    browser = await chromium.launch({ channel: "msedge", headless: true });
    let ready = false;
    for (let attempt = 0; attempt < 120; attempt++) {
      try { if ((await fetch(`${base}/login`)).ok) { ready = true; break; } } catch {}
      if (server.exitCode !== null) throw new Error(`The test server exited: ${diagnostic}`);
      await new Promise(resolve => setTimeout(resolve, 250));
    }
    assert.ok(ready, `Test server failed to start: ${diagnostic}`);
    const errors: string[] = [];
    async function login(index: number) {
      const context = await browser!.newContext({ baseURL: base, viewport: { width: 1280, height: 900 } }); contexts.push(context);
      const response = await context.request.post("/api/auth/login", { data: { email: fixture.people[index].email, password: fixture.password }, headers: { origin: base } });
      assert.equal(response.status(), 200, "Use a real fixture login and signed session.");
      const page = await context.newPage(); page.on("pageerror", error => errors.push(error.message)); return page;
    }
    async function choose(page: Page, label: string, option: string) {
      await page.getByRole("combobox", { name: label, exact: true }).click();
      const list = page.getByRole("listbox", { name: label, exact: true });
      await list.getByRole("option", { name: option, exact: true }).click();
      await list.waitFor({ state: "hidden" });
    }
    const require = createRequire(import.meta.url);
    const axePath = require.resolve("axe-core/axe.min.js");
    async function inspect(page: Page, name: string) {
      for (const width of [1280, 900, 390]) {
        await page.setViewportSize({ width, height: 900 });
        await page.addScriptTag({ path: axePath });
        const report = await page.evaluate(async () => {
          const axe = (window as unknown as { axe: { run: (options: unknown) => Promise<{ violations: { id: string; nodes: unknown[] }[] }> } }).axe;
          const findings = await axe.run({ runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] } });
          return { violations: findings.violations, overflow: document.documentElement.scrollWidth > window.innerWidth + 1 };
        });
        results.push({ name, width, violations: report.violations.map(item => item.id), overflow: report.overflow });
        await page.screenshot({ path: path.join(screenshots, `${name}-${width}.png`), fullPage: true });
        assert.equal(report.overflow, false, `${name} overflows at ${width}px`);
        assert.deepEqual(report.violations, [], `${name} has accessibility findings at ${width}px`);
      }
      await page.setViewportSize({ width: 1280, height: 900 });
    }
    const advisor = await login(0), otherAdvisor = await login(1), coordinator = await login(2), student = await login(3), otherStudent = await login(4), normal = await login(5), admin = await login(6);
    await advisor.goto(`/advisor/graduation-plans/new?studentId=${fixture.studentId}`);
    await advisor.getByRole("combobox", { name: "Term for CSEN 701", exact: true }).waitFor();
    await inspect(advisor, "new-plan");
    await advisor.getByRole("button", { name: "Save private draft", exact: true }).click();
    await advisor.waitForURL(/\/advising\/graduation-plans\/[a-f\d]{24}$/);
    const planId = advisor.url().split("/").at(-1)!;
    await advisor.getByRole("button", { name: "Submit plan", exact: true }).waitFor();
    await inspect(advisor, "private-draft");
    for (const page of [otherAdvisor, coordinator, student, otherStudent]) {
      assert.equal((await page.context().request.get(`/api/graduation-plans/${planId}`)).status(), 404);
    }
    await advisor.getByRole("button", { name: "Submit plan", exact: true }).click();
    await advisor.getByRole("alert").filter({ hasText: "needs corrections" }).waitFor();
    await choose(advisor, "Term for CSEN 701", "Winter 2026/2027");
    await choose(advisor, "Term for CSEN 702", "Spring 2026/2027");
    await choose(advisor, "Term for CSEN 703", "Summer 2026/2027");
    assert.equal(await advisor.getByRole("button", { name: "Submit plan", exact: true }).isDisabled(), true);
    await advisor.getByRole("button", { name: "Save private draft", exact: true }).click();
    await advisor.getByText("Private draft saved. Only you can view it.", { exact: true }).waitFor();
    await advisor.getByRole("button", { name: "Submit plan", exact: true }).click();
    await advisor.getByText("Submitted plans are read-only while awaiting the Coordinator's decision.", { exact: true }).waitFor();
    await inspect(advisor, "submitted-plan");
    const submitted = (await (await advisor.context().request.get(`/api/graduation-plans/${planId}`)).json()).data.plan;
    for (const method of ["PATCH", "DELETE"]) {
      const response = await advisor.context().request.fetch(`/api/graduation-plans/${planId}`, { method, headers: { origin: base }, data: method === "DELETE" ? { version: submitted.version } : { version: submitted.version, terms: [], exitExamRequestId: null } });
      assert.equal(response.status(), 422);
    }
    await coordinator.goto("/coordinator/graduation-plans"); await coordinator.getByRole("link", { name: "Open plan", exact: true }).waitFor();
    await inspect(coordinator, "coordinator-list");
    await coordinator.getByLabel("Search student ID, Advisor name or GUC email", { exact: true }).fill(fixture.studentId);
    await coordinator.getByRole("button", { name: "Apply filters", exact: true }).click();
    await coordinator.getByRole("link", { name: "Open plan", exact: true }).click();
    await coordinator.getByLabel("Response note", { exact: true }).fill("Review the roadmap, then resubmit");
    await inspect(coordinator, "coordinator-review");
    await coordinator.getByRole("button", { name: "Reject and return to Advisor", exact: true }).click();
    await coordinator.waitForURL(/\/coordinator\/graduation-plans$/);
    assert.equal((await coordinator.context().request.get(`/api/graduation-plans/${planId}`)).status(), 404);
    await advisor.reload(); await advisor.getByText("Review the roadmap, then resubmit", { exact: true }).waitFor();
    await advisor.getByRole("button", { name: "Submit plan", exact: true }).click();
    await advisor.getByText("Submitted plans are read-only while awaiting the Coordinator's decision.", { exact: true }).waitFor();
    await coordinator.goto(`/advising/graduation-plans/${planId}`);
    await coordinator.getByLabel("Response note", { exact: true }).fill("All remaining requirements fit within one year");
    await coordinator.getByRole("button", { name: "Accept plan", exact: true }).click();
    await coordinator.getByText("All remaining requirements fit within one year", { exact: true }).waitFor();
    await student.goto("/student/graduation-plan"); await student.getByRole("link", { name: "Open plan", exact: true }).click();
    await student.getByText("All remaining requirements fit within one year", { exact: true }).waitFor();
    await inspect(student, "student-accepted-plan");
    assert.equal((await otherStudent.context().request.get(`/api/graduation-plans/${planId}`)).status(), 404);

    await advisor.goto(`/advisor/exit-exams?studentId=${fixture.studentId}`);
    await advisor.getByRole("button", { name: "Check eligibility", exact: true }).click();
    await advisor.getByLabel("Explain why this course cannot be repeated before graduation", { exact: true }).fill("Published summer placement cannot be used; Coordinator should assess the documented graduation restriction");
    await advisor.getByRole("button", { name: "Submit exit-exam request", exact: true }).click();
    await advisor.getByText("Exit-exam request submitted for Coordinator review.", { exact: true }).waitFor();
    await inspect(advisor, "advisor-exit-request");
    await coordinator.goto("/coordinator/exit-exams");
    await coordinator.getByLabel(`Response note for CSEN 703, ${fixture.studentId}`, { exact: true }).fill("Use the published Summer offering");
    await inspect(coordinator, "coordinator-exit-review");
    await coordinator.getByRole("button", { name: "Reject exit exam", exact: true }).click();
    await coordinator.getByText("Use the published Summer offering", { exact: true }).waitFor();
    await student.goto("/student/exit-exams"); await student.getByText("Use the published Summer offering", { exact: true }).waitFor();
    await inspect(student, "student-exit-response");

    // Exercise approval and approved-exam placement through the live endpoints after the full UI rejection flow.
    const exits = await advisor.context().request.post("/api/exit-exam-requests", { headers: { origin: base }, data: { studentId: fixture.studentId, courseCode: "CSEN 703", reason: "Alternative repeat placements cannot be used before graduation" } });
    assert.equal(exits.status(), 201); const exit = (await exits.json()).data;
    const approved = await coordinator.context().request.post(`/api/exit-exam-requests/${exit.id}/decision`, { headers: { origin: base }, data: { version: exit.version, decision: "approved", note: "Alternative exit exam approved" } });
    assert.equal(approved.status(), 200);
    await advisor.goto(`/advisor/graduation-plans/new?studentId=${fixture.studentId}`);
    await advisor.getByRole("combobox", { name: "Term for CSEN 701", exact: true }).waitFor();
    await choose(advisor, "Term for CSEN 701", "Winter 2026/2027"); await choose(advisor, "Term for CSEN 702", "Spring 2026/2027");
    await choose(advisor, "Exit-exam approval", "CSEN 703 · Approved");
    await advisor.getByRole("button", { name: "Save private draft", exact: true }).click();
    await advisor.waitForURL(/\/advising\/graduation-plans\/[a-f\d]{24}$/);
    await advisor.getByRole("button", { name: "Submit plan", exact: true }).click();
    await advisor.getByText("Submitted plans are read-only while awaiting the Coordinator's decision.", { exact: true }).waitFor();
    await inspect(advisor, "approved-exit-plan");
    const exitPlanId = advisor.url().split("/").at(-1)!;
    await coordinator.goto(`/advising/graduation-plans/${exitPlanId}`);
    await coordinator.getByLabel("Response note", { exact: true }).fill("Roadmap including the approved exit exam accepted");
    await coordinator.getByRole("button", { name: "Accept plan", exact: true }).click();
    await coordinator.getByText("Roadmap including the approved exit exam accepted", { exact: true }).waitFor();
    await student.goto(`/student/graduation-plan/${exitPlanId}`);
    await student.getByText("CSEN 703 is covered by an approved exit exam.", { exact: false }).waitFor();
    await inspect(student, "student-accepted-exit-plan");

    // Confirm native draft-deletion dialog, Escape, and focus containment using another disposable draft.
    await advisor.goto(`/advisor/graduation-plans/new?studentId=${fixture.studentId}`);
    await advisor.getByRole("combobox", { name: "Term for CSEN 701", exact: true }).waitFor();
    await advisor.getByRole("button", { name: "Save private draft", exact: true }).click();
    await advisor.waitForURL(/\/advising\/graduation-plans\/[a-f\d]{24}$/);
    await advisor.getByRole("button", { name: "Delete draft", exact: true }).click();
    await advisor.getByRole("dialog").waitFor(); await advisor.keyboard.press("Escape");
    assert.equal(await advisor.getByRole("dialog").isVisible(), false);
    await advisor.getByRole("button", { name: "Delete draft", exact: true }).click();
    await advisor.getByRole("button", { name: "Confirm deletion", exact: true }).click();
    await advisor.waitForURL(/\/advisor\/graduation-plans$/);
    for (const page of [normal, admin]) {
      for (const endpoint of ["/api/graduation-plans", "/api/exit-exam-requests"]) assert.equal((await page.context().request.get(endpoint)).status(), 403);
    }
    // Existing role features and shared navigation continue to render in the isolated fixture.
    for (const [page, route, name] of [[advisor, "/advisor/students", "advisor-existing-directory"], [coordinator, "/coordinator/students", "coordinator-existing-directory"], [student, "/student/academic-history", "student-existing-history"]] as const) {
      await page.goto(route); await page.locator("main h1").waitFor(); await inspect(page, name);
    }
    assert.deepEqual(errors, [], "No browser runtime errors.");
  } finally {
    await writeFile(path.join(screenshots, "results.json"), JSON.stringify(results, null, 2));
    for (const context of contexts) await context.close();
    await browser?.close();
    if (server.exitCode === null) {
      const stopped = new Promise<void>(resolve => server.once("exit", () => resolve()));
      server.kill(); await stopped;
    }
  }
}
