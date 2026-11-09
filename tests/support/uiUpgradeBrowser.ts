import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import type { Browser, Page } from "playwright";

type Role = "public" | "normal" | "advising" | "advisor" | "coordinator" | "admin";
type Finding = { id: string; impact: string | null; description: string; nodes: Array<{ target: string[]; html: string; failureSummary?: string }> };
interface AuditResult {
  route: string;
  role: Role;
  state: string;
  width: number;
  url: string;
  screenshot: string;
  documentWidth: number;
  viewportWidth: number;
  headings: string[];
  notices: string[];
  violations: Finding[];
}

/** Opt-in visual/accessibility inspection; authenticates through the real fixture login. */
export async function verifyUiUpgradeBrowser({ browser, base, signIn, fixture }: {
  browser: Browser;
  base: string;
  signIn: (index: number) => Promise<Page>;
  fixture: { people: Array<{ studentId?: string }>; losingStudent: string; term: string };
}) {
  const output = path.resolve(".cache/ui-upgrade-qa");
  await mkdir(output, { recursive: true });
  const axePath = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
  const publicContext = await browser.newContext({ baseURL: base, viewport: { width: 1280, height: 900 } });
  const advisingIndex = fixture.people.findIndex(person => person.studentId === fixture.losingStudent);
  assert.ok(advisingIndex >= 0);
  const pages: Record<Role, Page> = {
    public: await publicContext.newPage(),
    normal: await signIn(0),
    advising: await signIn(advisingIndex),
    advisor: await signIn(5),
    coordinator: await signIn(6),
    admin: await signIn(7),
  };
  const term = encodeURIComponent(fixture.term);
  const student = encodeURIComponent(fixture.losingStudent);
  const routes: Array<{ route: string; role: Role }> = [
    { route: "/", role: "normal" },
    { route: "/login", role: "public" },
    { route: "/forgot-password", role: "public" },
    { route: "/profile", role: "advising" },
    { route: "/notifications", role: "advising" },
    { route: `/student/schedule?term=${term}`, role: "normal" },
    { route: `/student/slot-changes?term=${term}`, role: "advising" },
    { route: "/student/academic-history", role: "advising" },
    { route: "/student/transcript", role: "advising" },
    { route: "/student/preferences", role: "advising" },
    { route: "/student/wallet", role: "advising" },
    { route: "/advisor/students", role: "advisor" },
    { route: `/advisor/students/${student}?term=${term}`, role: "advisor" },
    { route: `/advising/students/${student}/schedule?term=${term}`, role: "advisor" },
    { route: `/advising/students/${student}/academic-history`, role: "advisor" },
    { route: `/advising/students/${student}/transcript`, role: "advisor" },
    { route: `/advising/slot-changes?term=${term}`, role: "advisor" },
    { route: `/students/${student}/schedule?term=${term}`, role: "advisor" },
    { route: "/coordinator/students", role: "coordinator" },
    { route: `/coordinator/students/${student}?term=${term}`, role: "coordinator" },
    { route: "/coordinator/advisors", role: "coordinator" },
    { route: "/coordinator/workflow", role: "coordinator" },
    { route: "/coordinator/schedule-templates", role: "coordinator" },
    { route: "/coordinator/course-offerings", role: "coordinator" },
    { route: "/coordinator/financial-records", role: "coordinator" },
    { route: "/admin/students", role: "admin" },
    { route: `/admin/students/${student}?term=${term}`, role: "admin" },
    { route: `/admin/students/${student}/schedule?term=${term}`, role: "admin" },
    { route: "/admin/courses", role: "admin" },
    { route: "/admin/terms", role: "admin" },
    { route: "/admin/course-offerings", role: "admin" },
    { route: "/admin/financial-records", role: "admin" },
  ];
  const failures: string[] = [];
  const results: AuditResult[] = [];
  const navigation: Array<{ route: string; status: number | null; finalPath: string }> = [];
  const widths = [360, 768, 1024, 1280, 1536];
  const routeErrors: string[] = [];
  for (const page of Object.values(pages)) page.on("pageerror", error => routeErrors.push(error.message));

  async function inspect(page: Page, route: string, role: Role, state = "page", selectedWidths = widths) {
    for (const width of selectedWidths) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(async () => { await document.fonts.ready; window.scrollTo(0, 0); });
      await page.addScriptTag({ path: axePath });
      const audit = await page.evaluate(async () => {
        const engine = (window as unknown as { axe: { run: (options: unknown) => Promise<{ violations: Finding[] }> } }).axe;
        const findings = await engine.run({ runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] } });
        return {
          documentWidth: document.documentElement.scrollWidth,
          viewportWidth: window.innerWidth,
          overflowElements: [...document.querySelectorAll("body *")].filter(element => element.getBoundingClientRect().right > window.innerWidth + 1).slice(-30).map(element => ({ tag: element.tagName, classes: element.getAttribute("class"), right: element.getBoundingClientRect().right, position: getComputedStyle(element).position, overflow: getComputedStyle(element).overflowX })),
          headings: [...document.querySelectorAll("h1")].map(element => element.textContent?.trim() ?? ""),
          notices: [...document.querySelectorAll('[role="alert"], [role="status"]')].map(element => element.textContent?.trim() ?? ""),
          violations: findings.violations.map(({ id, impact, description, nodes }) => ({
            id, impact, description,
            nodes: nodes.map(({ target, html, failureSummary }) => ({ target, html, failureSummary })),
          })),
        };
      });
      const name = `${role}-${new URL(route, base).pathname.replace(/[^a-zA-Z0-9]+/g, "-")}-${state}-${width}.png`;
      await page.screenshot({ path: path.join(output, name), fullPage: false });
      results.push({ route, role, state, width, url: page.url(), screenshot: name, ...audit });
      if (audit.documentWidth > width + 1) failures.push(`${route} ${state}: document overflow ${audit.documentWidth}px at ${width}px`);
      if (audit.violations.length) failures.push(`${route} ${state} at ${width}px: ${audit.violations.map(item => item.id).join(", ")}`);
    }
  }

  try {
    for (const { route, role } of routes) {
      const page = pages[role];
      try {
        const response = await page.goto(route, { waitUntil: "networkidle", timeout: 30_000 });
        await page.locator("main").first().waitFor({ timeout: 10_000 });
        const finalPath = new URL(page.url()).pathname;
        navigation.push({ route, status: response?.status() ?? null, finalPath });
        if (response && response.status() >= 400) failures.push(`${route}: HTTP ${response.status()}`);
        if (route !== "/" && finalPath !== new URL(route, base).pathname) failures.push(`${route}: unexpected redirect to ${finalPath}`);
        await inspect(page, route, role);
      } catch (error) {
        failures.push(`${route}: ${error instanceof Error ? error.message : String(error)}`);
      }
      console.log(`UI audit inspected ${role}: ${route}`);
    }

    // Open forms for inspection only. No submit/save/destructive action is clicked.
    for (const { route, button } of [{ route: "/admin/courses", button: "Create course" }, { route: "/admin/terms", button: "Create term" }]) {
      const page = pages.admin;
      try {
        await page.goto(route, { waitUntil: "networkidle" });
        await page.setViewportSize({ width: 1280, height: 900 });
        const trigger = page.getByRole("button", { name: button, exact: true });
        await trigger.click();
        const dialog = page.getByRole("dialog");
        await dialog.waitFor();
        for (let index = 0; index < 12; index++) {
          await page.keyboard.press("Tab");
          if (!await dialog.evaluate(element => element.contains(document.activeElement))) {
            failures.push(`${route}: keyboard focus escaped the open dialog`);
            break;
          }
        }
        await inspect(page, route, "admin", "create-dialog");
        await page.keyboard.press("Escape");
        await dialog.waitFor({ state: "hidden", timeout: 5000 });
        if (!await trigger.evaluate(element => element === document.activeElement)) failures.push(`${route}: Escape did not return focus to its trigger`);
      } catch (error) { failures.push(`${route} dialog: ${error instanceof Error ? error.message : String(error)}`); }
    }
    if (routeErrors.length) failures.push(...routeErrors.map(error => `Uncaught browser error: ${error}`));
  } finally {
    await writeFile(path.join(output, "report.json"), JSON.stringify({
      generatedAt: new Date().toISOString(), routeCount: routes.length, viewportWidths: widths,
      navigation, results, failures,
      scope: "Real isolated fixture data. Missing-data and empty-state notices are recorded; no API response mocks or form submissions in this helper.",
    }, null, 2));
    await publicContext.close();
  }
  assert.equal(failures.length, 0, `UI audit found ${failures.length} issue(s); inspect .cache/ui-upgrade-qa/report.json: ${failures.slice(0, 5).join("; ")}`);
}
