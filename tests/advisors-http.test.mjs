import assert from "node:assert/strict";
import { test } from "node:test";

// Run against next dev to check the advisor page shells.
// No database writes or actual email deliveries occur in these checks.
const base = process.env.ADVISOR_TEST_BASE_URL;

test("advisor pages render their themed shells", { skip: !base, timeout: 60000 }, async () => {
  for (const [path, heading] of [
    ["/coordinator/advisors", "Manage advisors"],
    ["/advisor/students", "Advising students"],
    ["/advisor/students/64-12345", "Student details"],
  ]) {
    const response = await fetch(new URL(path, base));
    assert.equal(response.status, 200, path);
    assert.match(await response.text(), new RegExp(heading));
  }
});
