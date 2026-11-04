import assert from "node:assert/strict";
import test from "node:test";
import { Types } from "mongoose";
import { GET as getSlotsById } from "@/app/api/course-offerings/[id]/slots/route";
import { GET as getSlotsByQuery } from "@/app/api/course-offerings/slots/route";

test("API Requirement 75: GET /api/course-offerings/[id]/slots validates parameter format", async () => {
  const req = new Request("http://localhost:3000/api/course-offerings/invalid-id/slots");
  const res = await getSlotsById(req, {
    params: Promise.resolve({ id: "invalid-id" }),
  });

  assert.equal(res.status, 400);
  const json = await res.json();
  assert.equal(json.error, "Invalid offering ID");
});

test("API Requirement 75: GET /api/course-offerings/[id]/slots rejects invalid type filter", async () => {
  const id = new Types.ObjectId().toString();
  const req = new Request(`http://localhost:3000/api/course-offerings/${id}/slots?type=seminar`);
  const res = await getSlotsById(req, {
    params: Promise.resolve({ id }),
  });

  assert.equal(res.status, 400);
  const json = await res.json();
  assert.equal(json.error, "Invalid query parameters");
});

test("API Requirement 75: GET /api/course-offerings/slots rejects missing parameters", async () => {
  const req = new Request("http://localhost:3000/api/course-offerings/slots");
  const res = await getSlotsByQuery(req);

  assert.equal(res.status, 400);
  const json = await res.json();
  assert.equal(json.error, "Invalid query parameters");
});

test("API Requirement 75: rejects unauthenticated call with 401", async () => {
  const id = new Types.ObjectId().toString();
  const req = new Request(`http://localhost:3000/api/course-offerings/${id}/slots`);
  const res = await getSlotsById(req, {
    params: Promise.resolve({ id }),
  });

  assert.equal(res.status, 401);
  const json = await res.json();
  assert.equal(json.error, "Authentication required");
});
