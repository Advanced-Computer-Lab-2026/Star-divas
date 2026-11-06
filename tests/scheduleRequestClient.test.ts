import assert from "node:assert/strict";
import test from "node:test";
import { scheduleRequestJson } from "../src/hooks/useScheduleRequests";

test("request UI normalizes network/proxy failures, preserves validation feedback and accepts both API envelopes", async t => {
  t.mock.method(globalThis, "fetch", async (url: string) => {
    if (url === "/network") throw new TypeError("Private network diagnostics");
    if (url === "/html") return new Response("<html>Proxy diagnostics</html>", { status: 503 });
    if (url === "/server") return Response.json({ error: "Private database diagnostics" }, { status: 500 });
    if (url === "/invalid") return Response.json({ error: "Select a valid replacement meeting." }, { status: 400 });
    if (url === "/empty") return Response.json({ unexpected: true });
    if (url === "/abort") throw new DOMException("Cancelled", "AbortError");
    return Response.json(url === "/advisors" ? { data: { advisors: [] } } : { success: true, data: { status: "approved" } });
  });
  for (const url of ["/network", "/html", "/server", "/empty"]) {
    await assert.rejects(scheduleRequestJson(url), error => {
      assert.ok(error instanceof Error); assert.match(error.message, /temporarily unavailable/);
      assert.doesNotMatch(error.message, /Private|Proxy|JSON|Unexpected token/); return true;
    });
  }
  await assert.rejects(scheduleRequestJson("/invalid"), /Select a valid replacement/);
  await assert.rejects(scheduleRequestJson("/abort"), { name: "AbortError" });
  assert.deepEqual(await scheduleRequestJson("/advisors"), { advisors: [] });
  assert.deepEqual(await scheduleRequestJson("/decision"), { status: "approved" });
});
