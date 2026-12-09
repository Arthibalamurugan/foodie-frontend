import test from "node:test";
import assert from "node:assert/strict";
import { formatOrderAge, isValidOrderTimestamp } from "../src/utils/orderAge.js";

const now = Date.parse("2026-12-01T06:00:00.000Z");

test("formats valid order timestamps into readable elapsed ages", () => {
  assert.equal(formatOrderAge(now - 5 * 60_000, now), "5 min ago");
  assert.equal(formatOrderAge(now - 18 * 60_000, now), "18 min ago");
  assert.equal(formatOrderAge(now - 60 * 60_000, now), "1 hr ago");
  assert.equal(formatOrderAge(now - 2 * 60 * 60_000, now), "2 hrs ago");
  assert.equal(formatOrderAge(now - 48 * 60 * 60_000, now), "2 days ago");
  assert.equal(formatOrderAge(now, now), "Just now");
});

test("handles missing, invalid and future timestamps without displaying NaN", () => {
  for (const timestamp of [undefined, null, "", "not a date", Number.NaN]) {
    assert.equal(isValidOrderTimestamp(timestamp), false);
    assert.equal(formatOrderAge(timestamp, now), "Time unavailable");
  }
  assert.equal(formatOrderAge(now + 60_000, now), "Just now");
  assert.equal(formatOrderAge(now, "invalid"), "Time unavailable");
});
