import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import path from "node:path";
import { createRequire } from "node:module";
import { chromium, type Browser, type BrowserContext, type Page, type Route } from "playwright";

interface Fixture { people: { email: string }[]; password: string; studentId: string; otherStudentId: string; creditStudentId: string }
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
    async function inspect(page: Page, name: string, modalOpen = false) {
      for (const width of [1280, 900, 390]) {
        await page.setViewportSize({ width, height: 900 });
        if (!modalOpen && width === 1280) {
          const topNavigation = page.getByRole("navigation", { name: "Main Navigation", exact: true });
          await topNavigation.waitFor({ state: "visible" });
          await topNavigation.getByRole("link", { name: /Graduation plan/ }).waitFor({ state: "visible" });
          for (const link of await topNavigation.getByRole("link").all()) {
            assert.equal(await link.isVisible(), true, `${name}: every desktop navigation link must be visible`);
          }
          assert.equal(await page.getByRole("button", { name: "Open navigation menu", exact: true }).isVisible(), false);
        }
        if (!modalOpen && width < 1280) {
          assert.equal(await page.getByRole("button", { name: "Open navigation menu", exact: true }).isVisible(), true, `${name}: preserve the existing mobile menu`);
        }
        if (modalOpen) {
          const bounds = await page.getByRole("dialog").boundingBox();
          assert.ok(bounds && bounds.width >= Math.min(600, width - 34), "Deletion confirmation must be a comfortably sized dialog");
        }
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
    await advisor.goto("/advisor/graduation-plans");
    await advisor.getByRole("link", { name: "Create graduation plan", exact: true }).click();
    await advisor.waitForURL(`${base}/advisor/graduation-plans/new`);
    const picker = advisor.getByRole("region", { name: "Choose a student", exact: true });
    await picker.getByRole("link").first().waitFor();
    await inspect(advisor, "graduation-student-picker");
    await picker.getByLabel("Search students", { exact: true }).fill("no-matching-student-xyz");
    await picker.getByText("No advising students match your search.", { exact: true }).waitFor();
    await picker.getByLabel("Search students", { exact: true }).fill(fixture.studentId);
    const studentChoice = picker.locator(`a[href$="studentId=${fixture.studentId}"]`);
    await studentChoice.waitFor();
    assert.equal(await picker.getByRole("link").count(), 1);
    await studentChoice.click();
    await advisor.getByRole("combobox", { name: "Term for CSEN 701", exact: true }).waitFor();
    assert.equal(await advisor.getByRole("button", { name: "Load student", exact: true }).count(), 0);
    await advisor.getByRole("combobox", { name: "Term for CSEN 701", exact: true }).click();
    const termOptions = advisor.getByRole("listbox", { name: "Term for CSEN 701", exact: true }).getByRole("option");
    await termOptions.first().waitFor();
    assert.deepEqual(await termOptions.allTextContents(), ["Unassigned", "Winter 2026/2027", "Spring 2026/2027", "Summer 2026/2027"]);
    await advisor.keyboard.press("Escape");
    await inspect(advisor, "new-plan");
    await advisor.getByRole("button", { name: "Save private draft", exact: true }).click();
    await advisor.waitForURL(/\/advising\/graduation-plans\/[a-f\d]{24}$/);
    const planId = advisor.url().split("/").at(-1)!;
    await advisor.getByRole("button", { name: "Submit plan", exact: true }).waitFor();
    await advisor.getByRole("button", { name: "Saved", exact: true }).waitFor();
    await advisor.getByRole("button", { name: "Save private draft", exact: true }).waitFor();
    await inspect(advisor, "private-draft");
    await advisor.goto(`/advisor/graduation-plans/new?studentId=${fixture.studentId}`);
    await advisor.waitForURL(`${base}/advising/graduation-plans/${planId}`);
    await advisor.getByRole("button", { name: "Submit plan", exact: true }).waitFor();
    const duplicate = await advisor.context().request.post("/api/graduation-plans", { headers: { origin: base }, data: { studentId: fixture.studentId, terms: [], exitExamRequestId: null } });
    assert.equal(duplicate.status(), 409, "Opening a student again must not create another plan");
    await advisor.goto("/advisor/graduation-plans");
    await advisor.getByLabel("Search student ID, name or GUC email", { exact: true }).fill(fixture.studentId.slice(-3));
    assert.equal(await advisor.getByRole("button", { name: "Apply filters", exact: true }).count(), 0);
    const existingLink = advisor.getByRole("link", { name: "Open plan", exact: true });
    await existingLink.waitFor();
    assert.equal(await existingLink.getAttribute("href"), `/advising/graduation-plans/${planId}`);
    await existingLink.click();
    for (const page of [otherAdvisor, coordinator, student, otherStudent]) {
      assert.equal((await page.context().request.get(`/api/graduation-plans/${planId}`)).status(), 404);
    }
    await advisor.getByRole("button", { name: "Submit plan", exact: true }).click();
    await advisor.getByRole("alert").filter({ hasText: "needs corrections" }).waitFor();
    await advisor.getByRole("button", { name: "Submit failed", exact: true }).waitFor();
    const failedShownAt = Date.now();
    await advisor.getByRole("button", { name: "Submit plan", exact: true }).waitFor();
    assert.ok(Date.now() - failedShownAt >= 1500, "Submission failure feedback must remain visible for a couple of seconds");
    await choose(advisor, "Term for CSEN 701", "Winter 2026/2027");
    await choose(advisor, "Term for CSEN 702", "Spring 2026/2027");
    await choose(advisor, "Term for CSEN 703", "Summer 2026/2027");
    assert.equal(await advisor.getByRole("button", { name: "Submit plan", exact: true }).isDisabled(), false, "Unsaved selections must be submittable");
    const beforeAutoSave = (await (await advisor.context().request.get(`/api/graduation-plans/${planId}`)).json()).data.plan;
    assert.equal(beforeAutoSave.terms.flatMap((term: { courses: string[] }) => term.courses).length, 0, "Selections are still unsaved before Submit");
    await advisor.getByRole("button", { name: "Submit plan", exact: true }).click();
    await advisor.getByText("Submitted plans are read-only while awaiting the Coordinator's decision.", { exact: true }).waitFor();
    await inspect(advisor, "submitted-plan");
    const submitted = (await (await advisor.context().request.get(`/api/graduation-plans/${planId}`)).json()).data.plan;
    assert.deepEqual(submitted.terms.flatMap((term: { courses: string[] }) => term.courses).sort(), ["CSEN 701", "CSEN 702", "CSEN 703"], "Submit must persist the current selections");
    for (const method of ["PATCH", "DELETE"]) {
      const response = await advisor.context().request.fetch(`/api/graduation-plans/${planId}`, { method, headers: { origin: base }, data: method === "DELETE" ? { version: submitted.version } : { version: submitted.version, terms: [], exitExamRequestId: null } });
      assert.equal(response.status(), 422);
    }
    await coordinator.goto("/coordinator/graduation-plans"); await coordinator.getByRole("link", { name: "Open plan", exact: true }).waitFor();
    await inspect(coordinator, "coordinator-list");
    await coordinator.getByLabel("Submitted from", { exact: true }).waitFor();
    await coordinator.getByLabel("Submitted through", { exact: true }).waitFor();
    const advisorOptions = (await (await coordinator.context().request.get("/api/advisors")).json()).data.advisors as { fullName: string; email: string }[];
    await coordinator.getByRole("combobox", { name: "Advisor", exact: true }).click();
    const advisorList = coordinator.getByRole("listbox", { name: "Advisor", exact: true });
    await advisorList.getByRole("option", { name: `${advisorOptions[0].fullName} · ${advisorOptions[0].email}`, exact: true }).waitFor();
    assert.deepEqual((await advisorList.getByRole("option").allTextContents()).sort(), ["All advisors", ...advisorOptions.map(option => `${option.fullName} · ${option.email}`)].sort());
    await coordinator.keyboard.press("Escape");
    await coordinator.getByLabel("Search student ID, Advisor name or GUC email", { exact: true }).fill(fixture.studentId.slice(0, 4));
    assert.equal(await coordinator.getByRole("button", { name: "Apply filters", exact: true }).count(), 0);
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

    await advisor.goto("/advisor/exit-exams");
    const eligibleStudents = advisor.getByRole("region", { name: "Eligible students", exact: true });
    await eligibleStudents.getByRole("button").first().waitFor();
    await inspect(advisor, "eligible-exit-students");
    const eligibleSearch = advisor.getByLabel("Search eligible students", { exact: true });
    await eligibleSearch.fill("no-match");
    await advisor.getByText(/No eligible students match your search/).waitFor();
    await eligibleSearch.fill(fixture.studentId.slice(-3));
    await eligibleStudents.getByRole("button", { name: new RegExp(fixture.studentId) }).click();
    assert.equal(await eligibleStudents.getByRole("button", { name: new RegExp(fixture.studentId) }).getAttribute("aria-expanded"), "true");
    await eligibleStudents.getByRole("region").getByLabel("Explain why this course cannot be repeated before graduation", { exact: true }).waitFor();
    assert.equal(await advisor.getByRole("button", { name: "Check eligibility", exact: true }).count(), 0);
    assert.equal(await advisor.getByRole("button", { name: "Apply filter", exact: true }).count(), 0);
    await advisor.getByLabel("Explain why this course cannot be repeated before graduation", { exact: true }).fill("Published summer placement cannot be used; Coordinator should assess the documented graduation restriction");
    await advisor.getByRole("button", { name: "Submit exit-exam request", exact: true }).click();
    await advisor.getByText("Exit-exam request submitted for Coordinator review.", { exact: true }).waitFor();
    await inspect(advisor, "advisor-exit-request");
    await advisor.getByRole("link", { name: "Active requests", exact: true }).click();
    await advisor.waitForURL(/\/advisor\/exit-exams\/requests$/);
    await advisor.getByRole("heading", { name: "Active exit-exam requests", exact: true }).waitFor();
    await advisor.getByRole("region", { name: "Exit-exam results", exact: true }).waitFor();
    await coordinator.goto("/coordinator/exit-exams");
    await coordinator.getByLabel(`Response note for CSEN 703, ${fixture.studentId}`, { exact: true }).fill("Use the published Summer offering");
    await inspect(coordinator, "coordinator-exit-review");
    await coordinator.getByRole("button", { name: "Reject exit exam", exact: true }).click();
    await coordinator.getByText("Use the published Summer offering", { exact: true }).waitFor();
    await student.goto("/student/exit-exams"); await student.getByText("Use the published Summer offering", { exact: true }).waitFor();
    await inspect(student, "student-exit-response");

    // Deleting a private draft frees the student's single plan slot; the dialog must stay readable on every width.
    await advisor.goto(`/advisor/graduation-plans/new?studentId=${fixture.otherStudentId}`);
    await advisor.getByRole("combobox", { name: "Term for CSEN 701", exact: true }).waitFor();
    await advisor.getByRole("button", { name: "Save private draft", exact: true }).click();
    await advisor.waitForURL(/\/advising\/graduation-plans\/[a-f\d]{24}$/);
    await advisor.getByRole("button", { name: "Delete draft", exact: true }).click();
    await advisor.getByRole("dialog").waitFor();
    await inspect(advisor, "delete-dialog", true);
    await advisor.keyboard.press("Escape");
    assert.equal(await advisor.getByRole("dialog").isVisible(), false);
    await advisor.getByRole("button", { name: "Delete draft", exact: true }).click();
    await advisor.getByRole("button", { name: "Confirm deletion", exact: true }).click();
    await advisor.waitForURL(/\/advisor\/graduation-plans$/);
    await advisor.getByText("Graduation plan deleted.", { exact: true }).waitFor();

    // Exercise approval and approved-exam placement through the live endpoints after the full UI rejection flow.
    const exits = await advisor.context().request.post("/api/exit-exam-requests", { headers: { origin: base }, data: { studentId: fixture.otherStudentId, courseCode: "CSEN 703", reason: "Alternative repeat placements cannot be used before graduation" } });
    assert.equal(exits.status(), 201); const exit = (await exits.json()).data;
    const approved = await coordinator.context().request.post(`/api/exit-exam-requests/${exit.id}/decision`, { headers: { origin: base }, data: { version: exit.version, decision: "approved", note: "Alternative exit exam approved" } });
    assert.equal(approved.status(), 200);
    await advisor.goto(`/advisor/graduation-plans/new?studentId=${fixture.otherStudentId}`);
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
    await otherStudent.goto(`/student/graduation-plan/${exitPlanId}`);
    await otherStudent.getByText("CSEN 703 is covered by an approved exit exam.", { exact: false }).waitFor();
    await inspect(otherStudent, "student-accepted-exit-plan");
    for (const page of [normal, admin]) {
      for (const endpoint of ["/api/graduation-plans", "/api/exit-exam-requests"]) assert.equal((await page.context().request.get(endpoint)).status(), 403);
    }

    // Check an attempted over-limit selection, freeing capacity, exact limits and submitting a brand-new unsaved plan.
    await advisor.goto(`/advisor/graduation-plans/new?studentId=${fixture.creditStudentId}`);
    await advisor.getByRole("combobox", { name: "Term for CSEN 704", exact: true }).waitFor();
    await choose(advisor, "Term for CSEN 701", "Winter 2026/2027");
    await choose(advisor, "Term for CSEN 704", "Winter 2026/2027");
    const heavy = advisor.getByRole("combobox", { name: "Term for CSEN 704", exact: true });
    await heavy.locator("..").getByText("Max credit hours reached", { exact: true }).waitFor();
    assert.match(await heavy.innerText(), /Unassigned/);
    await inspect(advisor, "credit-limit-guard");
    await choose(advisor, "Term for CSEN 701", "Unassigned");
    await choose(advisor, "Term for CSEN 704", "Winter 2026/2027");
    await choose(advisor, "Term for CSEN 701", "Winter 2026/2027");
    const small = advisor.getByRole("combobox", { name: "Term for CSEN 701", exact: true });
    await small.locator("..").getByText("Max credit hours reached", { exact: true }).waitFor();
    assert.match(await small.innerText(), /Unassigned/);
    await choose(advisor, "Term for CSEN 704", "Unassigned");
    await choose(advisor, "Term for CSEN 701", "Winter 2026/2027");
    await choose(advisor, "Term for CSEN 704", "Spring 2026/2027");
    let submitCalls = 0;
    advisor.on("request", request => { if (request.url().includes("/api/graduation-plans/") && request.url().endsWith("/submit")) submitCalls++; });
    const failSave = async (route: Route) => { if (route.request().method() === "POST") await route.abort("failed"); else await route.continue(); };
    await advisor.route("**/api/graduation-plans", failSave);
    await advisor.getByRole("button", { name: "Submit plan", exact: true }).click();
    await advisor.getByRole("button", { name: "Submit failed", exact: true }).waitFor();
    assert.equal(submitCalls, 0, "A failed save must stop submission");
    await advisor.unroute("**/api/graduation-plans", failSave);
    await advisor.getByRole("button", { name: "Submit plan", exact: true }).waitFor();
    await advisor.getByRole("button", { name: "Submit plan", exact: true }).click();
    await advisor.waitForURL(/\/advising\/graduation-plans\/[a-f\d]{24}$/);
    await advisor.getByText("Submitted plans are read-only while awaiting the Coordinator's decision.", { exact: true }).waitFor();
    assert.equal(submitCalls, 1);
    const fresh = (await (await advisor.context().request.get(`/api/graduation-plans/${advisor.url().split("/").at(-1)}`)).json()).data.plan;
    assert.equal(fresh.status, "submitted");
    assert.deepEqual(fresh.terms.map((term: { termHours: number }) => term.termHours), [6, 24, 0]);
    // Existing role features and shared navigation continue to render in the isolated fixture.
    for (const [page, route, name] of [[advisor, "/advisor/students", "advisor-existing-directory"], [coordinator, "/coordinator/students", "coordinator-existing-directory"], [student, "/student/academic-history", "student-existing-history"]] as const) {
      await page.goto(route); await page.locator("main h1").waitFor(); await inspect(page, name);
    }
    // Notification producers are exercised by the real submit/decision flows above.
    for (const [page, heading] of [[coordinator, "Graduation plan submitted"], [student, "Graduation plan accepted"]] as const) {
      await page.goto("/notifications"); await page.getByRole("heading", { name: heading, exact: true }).first().waitFor();
      await inspect(page, "notifications-" + heading.replaceAll(" ", "-"));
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
