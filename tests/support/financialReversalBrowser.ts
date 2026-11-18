import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createServer } from "node:net";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium, type Page } from "playwright";

export async function verifyFinancialReversalBrowser(fixture: {
  password: string; studentId: string;
  paid: { reference: string; id: string }; deferred: { reference: string; id: string }; direct: { reference: string; id: string };
}) {
  assert.match(new URL(process.env.MONGODB_URI!).pathname, /^\/acl_rv_qa_[a-f\d]{24}$/);
  const socket = createServer();
  await new Promise<void>(resolve => socket.listen(0, "127.0.0.1", resolve));
  const address = socket.address(); assert.ok(address && typeof address !== "string");
  const port = address.port;
  await new Promise<void>(resolve => socket.close(() => resolve()));
  const base = `http://localhost:${port}`;
  const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(port)], {
    windowsHide: true, env: { ...process.env, ADVISING_REMINDERS: "disabled", SMTP_USER: "", SMTP_PASS: "", SESSION_SECRET: randomBytes(32).toString("hex") },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let diagnostic = "";
  server.stdout.on("data", () => {});
  server.stderr.on("data", chunk => { diagnostic = (diagnostic + String(chunk)).slice(-4000); });
  const browser = await chromium.launch({ headless: true,
    executablePath: process.platform === "win32" ? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" : undefined,
  });
  const errors: string[] = [];
  const artifacts = ".cache/financial-reversal-qa";
  await mkdir(artifacts, { recursive: true });
  try {
    let ready = false;
    for (let attempt = 0; attempt < 100; attempt++) {
      try { if ((await fetch(`${base}/login`)).ok) { ready = true; break; } } catch {}
      if (server.exitCode !== null) throw new Error(diagnostic);
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    assert.ok(ready, diagnostic);
    async function signIn(email: string) {
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      const page = await context.newPage();
      page.on("pageerror", error => errors.push(error.message));
      await page.goto(`${base}/login`);
      await page.getByLabel("GUC email", { exact: true }).fill(email);
      await page.getByLabel("Password", { exact: true }).fill(fixture.password);
      await page.getByRole("button", { name: "Log in", exact: true }).click();
      await page.waitForURL(url => !url.pathname.includes("login"));
      return page;
    }
    async function submit(page: Page, reference: string) {
      const card = page.getByRole("listitem").filter({ hasText: reference }).first();
      await card.getByRole("button", { name: "Request refund or cancellation", exact: true }).click();
      await page.getByLabel("Request reason", { exact: true }).fill("QA browser reversal request");
      await page.getByRole("button", { name: "Submit request", exact: true }).click();
      await page.getByText("Request submitted. Coordinators have been notified.", { exact: true }).waitFor();
    }
    const student = await signIn("qa.student@student.guc.edu.eg");
    await student.goto(`${base}/student/financial-reversals`);
    await submit(student, fixture.paid.reference);
    const co = await signIn("qa.co1@guc.edu.eg");
    await co.goto(`${base}/notifications`);
    await co.getByText("Refund or cancellation request awaiting review", { exact: true }).first().waitFor();
    await co.goto(`${base}/coordinator/financial-records`);
    await co.getByLabel("Search financial records", { exact: true }).fill(fixture.paid.reference);
    await co.getByRole("button", { name: "Search", exact: true }).click();
    await co.getByRole("button", { name: `View details for financial record ${fixture.paid.id}`, exact: true }).click();
    await co.getByRole("dialog").waitFor();
    assert.equal(await co.getByRole("button", { name: "Refund to wallet", exact: true }).count(), 0);
    assert.equal(await co.getByLabel("Reason for reversal", { exact: true }).count(), 0);
    const bypass = await co.context().request.post(`${base}/api/financial-records/extra-hours/${fixture.paid.id}/reverse`, {
      headers: { origin: base }, data: { reason: "QA forbidden Coordinator bypass" },
    });
    assert.equal(bypass.status(), 403);
    await co.goto(`${base}/coordinator/financial-reversals`);
    async function review(reference: string, decision: "approve" | "reject") {
      const card = co.getByRole("listitem").filter({ has: co.getByRole("heading", { name: `${fixture.studentId} - ${reference}`, exact: true }) });
      await card.getByRole("button", { name: "Review reversal request", exact: true }).click();
      assert.ok(await co.getByRole("button", { name: "Approve and execute", exact: true }).isDisabled());
      await co.getByLabel("Coordinator response note", { exact: true }).fill("QA browser Coordinator response");
      await co.getByRole("button", { name: decision === "approve" ? "Approve and execute" : "Reject request", exact: true }).click();
      await co.getByText(decision === "approve" ? "Request approved and reversal completed." : "Request rejected.", { exact: true }).waitFor();
    }
    await review(fixture.paid.reference, "approve");
    await student.reload();
    await student.getByRole("listitem").filter({ hasText: fixture.paid.reference }).getByText(/Approved - Refund/).waitFor();

    const advisor = await signIn("qa.advisor@guc.edu.eg");
    await advisor.goto(`${base}/advisor/financial-reversals?studentId=${fixture.studentId}`);
    await submit(advisor, fixture.deferred.reference);
    await co.reload(); await review(fixture.deferred.reference, "reject");
    await student.reload(); await submit(student, fixture.deferred.reference);
    await co.reload(); await review(fixture.deferred.reference, "approve");

    await student.reload(); await submit(student, fixture.direct.reference);
    const admin = await signIn("qa.admin@guc.edu.eg");
    await admin.goto(`${base}/admin/financial-records`);
    await admin.getByLabel("Search financial records", { exact: true }).fill(fixture.direct.reference);
    await admin.getByRole("button", { name: "Search", exact: true }).click();
    await admin.getByRole("button", { name: `View details for financial record ${fixture.direct.id}`, exact: true }).click();
    await admin.getByLabel("Reason for reversal", { exact: true }).fill("QA direct Admin refund");
    await admin.getByRole("button", { name: "Refund to wallet", exact: true }).click();
    await admin.getByRole("dialog").waitFor({ state: "hidden" });
    await student.reload();
    await student.getByRole("listitem").filter({ hasText: fixture.direct.reference }).getByText(/Fulfilled - Refund/).waitFor();

    const otherAdvisor = await signIn("qa.other@guc.edu.eg");
    const denied = await otherAdvisor.context().request.get(`${base}/api/financial-reversal-requests?studentId=${fixture.studentId}`);
    assert.equal(denied.status(), 403);
    const forbidden = await student.context().request.get(`${base}/api/financial-reversal-requests?studentId=98-99102`);
    assert.equal(forbidden.status(), 403);
    for (const [name, page] of [["student", student], ["coordinator", co], ["advisor", advisor]] as const) {
      await page.getByRole("button", { name: "Refresh requests", exact: true }).click();
      await page.getByRole("button", { name: "Refresh requests", exact: true }).waitFor();
      await page.getByRole("heading", { name: "Request history", exact: true }).waitFor();
      for (const width of [1280, 900, 390]) {
        await page.setViewportSize({ width, height: 900 });
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${name} overflow at ${width}`);
        await page.screenshot({ path: `${artifacts}/${name}-${width}.png`, fullPage: true });
      }
    }
    assert.deepEqual(errors, []);
    await writeFile(`${artifacts}/browser-result.json`, JSON.stringify({ flows: ["student submit", "Coordinator notification", "approval and refund", "Advisor submit", "rejection", "deferred cancellation", "direct Admin fulfillment"], browserErrors: errors, responsiveWidths: [1280, 900, 390] }, null, 2));
  } catch (error) {
    for (const context of browser.contexts()) {
      for (const page of context.pages()) {
        await writeFile(`${artifacts}/failure-${browser.contexts().indexOf(context)}.txt`, (await page.locator("body").innerText()).slice(0, 15000)).catch(() => {});
      }
    }
    throw error;
  } finally { await browser.close(); server.kill(); }
}
