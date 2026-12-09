import test from "node:test";
import assert from "node:assert/strict";
import { buildOrderTimelineEntries } from "../src/utils/orderTimeline.js";

const statusTransitions = {
  Pending: ["Confirmed", "Rejected", "Cancelled"],
  Confirmed: ["Preparing"],
  Preparing: ["Ready"],
  Ready: ["Out for Delivery"],
  "Out for Delivery": ["Delivered"],
  Delivered: [],
  Cancelled: [],
  Rejected: [],
};

test("marks recorded progression complete/current and future progression inactive", () => {
  const timeline = buildOrderTimelineEntries({
    status: "Preparing",
    created_at: "2026-12-01T10:00:00.000Z",
    status_history: [
      { to_status: "Confirmed", created_at: "2026-12-01T10:01:00.000Z" },
      { to_status: "Preparing", created_at: "2026-12-01T10:02:00.000Z" },
    ],
  }, statusTransitions);

  assert.deepEqual(timeline.map(({ status, state }) => [status, state]), [
    ["Pending", "completed"],
    ["Confirmed", "completed"],
    ["Preparing", "current"],
    ["Ready", "upcoming"],
    ["Out for Delivery", "upcoming"],
    ["Delivered", "upcoming"],
  ]);
  assert.equal(timeline[1].timestamp, "2026-12-01T10:01:00.000Z");
  assert.ok(timeline.slice(3).every((entry) => entry.timestamp === null));
  assert.ok(timeline.every((entry) => entry.description));
});

test("does not invent missing historical transitions or timestamps", () => {
  const timeline = buildOrderTimelineEntries({
    status: "Delivered",
    created_at: "2026-12-01T10:00:00.000Z",
    status_history: [],
  }, statusTransitions);

  assert.deepEqual(timeline.map(({ status, state }) => [status, state]), [
    ["Pending", "completed"],
    ["Delivered", "current"],
  ]);
  assert.equal(timeline[1].timestamp, null);
});

test("cancelled and rejected orders end at their actual terminal status", () => {
  for (const status of ["Cancelled", "Rejected"]) {
    const timeline = buildOrderTimelineEntries({
      status,
      created_at: "2026-12-01T10:00:00.000Z",
      status_history: [{ to_status: status, created_at: "2026-12-01T10:01:00.000Z" }],
    }, statusTransitions);
    assert.equal(timeline.at(-1).status, status);
    assert.equal(timeline.at(-1).state, "current");
    assert.equal(timeline.at(-1).timestamp, "2026-12-01T10:01:00.000Z");
    assert.equal(timeline.some((entry) => entry.state === "upcoming"), false);
  }
});

test("an invalid recorded timestamp is omitted rather than rendered as a transition time", () => {
  const timeline = buildOrderTimelineEntries({
    status: "Confirmed",
    created_at: "not-a-date",
    status_history: [{ to_status: "Confirmed", created_at: "not-a-date" }],
  }, statusTransitions);

  assert.equal(timeline[0].timestamp, null);
  assert.equal(timeline[1].timestamp, null);
  assert.equal(timeline[1].isCurrent, true);
});
