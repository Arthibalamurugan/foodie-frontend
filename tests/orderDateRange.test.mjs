import test from "node:test";
import assert from "node:assert/strict";
import { resolveOrderDateRange } from "../src/utils/orderDateRange.js";

const now = new Date(2026, 10, 30, 15, 30);

test("date presets use local calendar dates without UTC serialization", () => {
  assert.deepEqual(resolveOrderDateRange("all", "", "", now), { from: "", to: "", error: "" });
  assert.deepEqual(resolveOrderDateRange("today", "", "", now), { from: "2026-11-30", to: "2026-11-30", error: "" });
  assert.deepEqual(resolveOrderDateRange("yesterday", "", "", now), { from: "2026-11-29", to: "2026-11-29", error: "" });
  assert.deepEqual(resolveOrderDateRange("last7", "", "", now), { from: "2026-11-24", to: "2026-11-30", error: "" });
  assert.deepEqual(resolveOrderDateRange("last30", "", "", now), { from: "2026-11-01", to: "2026-11-30", error: "" });
});

test("custom date ranges accept partial valid bounds and reject invalid or reversed dates", () => {
  assert.deepEqual(resolveOrderDateRange("custom", "2026-11-01", "", now), { from: "2026-11-01", to: "", error: "" });
  assert.equal(resolveOrderDateRange("custom", "2026-11-31", "2026-12-01", now).error, "Enter valid start and end dates.");
  assert.equal(resolveOrderDateRange("custom", "2026-12-02", "2026-12-01", now).error, "Start date must be on or before the end date.");
});
