import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Page } from "playwright";

export async function threeWaySwapBrowser(baseURL: string, term: string, proposalId: string) {
  const address = new URL(baseURL);
  assert.ok(["localhost", "127.0.0.1"].includes(address.hostname), "Browser verification uses a local app only.");
  assert.ok(process.env.THREE_WAY_STUDENT_PASSWORD, "Supply the dedicated testers' password through the environment.");
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  const screenshots = await mkdtemp(join(tmpdir(), "acl-swap-ui-"));
  const errors: string[] = [];
  async function login(email: string) {
    const context = await browser.newContext({ baseURL, viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
    const response = await context.request.post("/api/auth/login", { headers: { origin: address.origin },
      data: { email, password: process.env.THREE_WAY_STUDENT_PASSWORD } });
    assert.equal(response.status(), 200, "Use actual authenticated logins.");
    const page = await context.newPage();
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(`/student/swaps?term=${term}`);
    await page.getByRole("heading", { name: "Switch groups", exact: true }).waitFor();
    await page.getByRole("tab", { name: "Three-way matches", exact: true }).click();
    await page.locator(`#swap-proposal-${proposalId}`).waitFor();
    return page;
  }
  async function capture(page: Page, state: string) {
    for (const width of [1280, 900, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all(document.getAnimations().filter(animation => animation.effect?.getTiming().iterations !== Infinity)
          .map(animation => animation.finished.catch(() => undefined)));
      });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${state} overflows at ${width}px`);
      await page.screenshot({ path: join(screenshots, `${state}-${width}.png`), fullPage: true });
    }
  }
  return {
    async confirmFirst() {
      const page = await login("swapfirst@student.guc.edu.eg");
      await page.getByRole("button", { name: "Open navigation menu" }).click();
      const navigation = page.getByRole("navigation", { name: "Main navigation" });
      const links = await navigation.getByRole("link").allTextContents();
      assert.equal(links[links.findIndex(label => label.trim() === "Transcript") + 1].trim(), "Switch groups");
      await page.screenshot({ path: join(screenshots, "navigation-1280.png"), fullPage: true });
      await page.getByRole("button", { name: "Close navigation menu" }).click();
      await page.waitForFunction(() => !document.documentElement.dataset.navOpen);
      await capture(page, "pending");
      await page.locator(`#swap-proposal-${proposalId}`).getByRole("button", { name: "Confirm move to Group 2", exact: true }).click();
      await page.getByText("Your confirmation is saved.", { exact: false }).waitFor();
      await page.getByText("You confirmed this match.", { exact: false }).waitFor();
      await capture(page, "confirmed");
      await page.getByRole("tab", { name: "Swap requests", exact: true }).click();
      await page.getByRole("heading", { name: "Request a swap", exact: true }).waitFor();
      await page.getByText("Desired destination groups", { exact: true }).waitFor();
      await page.getByRole("heading", { name: "Compare destination groups", exact: true }).waitFor();
      const groups = page.getByRole("tablist", { name: "Destination groups", exact: true });
      await groups.getByRole("tab", { name: "Group 2", exact: true }).click();
      await page.getByRole("heading", { name: "Group 2 weekly schedule", exact: true }).waitFor();
      await groups.getByRole("tab", { name: "Group 3", exact: true }).click();
      await page.getByRole("heading", { name: "Group 3 weekly schedule", exact: true }).waitFor();
      await capture(page, "request-panel");
      await page.goto("/student/schedule");
      await page.getByRole("heading", { name: "Courses and assigned meetings", exact: true }).waitFor();
      assert.equal(await page.getByRole("heading", { name: "Compare destination groups", exact: true }).count(), 0);
      assert.equal(await page.getByRole("heading", { name: "Change your schedule", exact: true }).count(), 0);
      await page.context().close();
    },
    async confirmFinal() {
      const page = await login("swapthird@student.guc.edu.eg");
      const proposal = page.locator(`#swap-proposal-${proposalId}`);
      await proposal.getByText("2 of 3 students confirmed", { exact: true }).waitFor();
      await proposal.getByRole("button", { name: "Confirm move to Group 1", exact: true }).click();
      await page.getByText("All three students confirmed. Your group and complete timetable have been updated.", { exact: true }).waitFor();
      await proposal.getByText("Completed", { exact: true }).waitFor();
      await capture(page, "completed");
      assert.deepEqual(errors, [], "The new page must have no browser errors.");
      console.log(`Browser verification passed (menu, request panel, confirmation, completion; 1280/900/390px). Screenshots: ${screenshots}`);
      await page.context().close();
    },
    close: () => browser.close(),
  };
}
