import test from "node:test";
import assert from "node:assert/strict";
import { getOrderTracking, ORDER_POLL_INTERVAL_MS, TRACKING_STEPS } from "./orderTracking.js";

test("every persisted active order status has one current step and correctly ordered progress", () => {
  for (const [index, step] of [...TRACKING_STEPS, { status: "Out for Delivery" }].entries()) {
    const timeline = getOrderTracking(step.status);
    assert.equal(timeline.cancelled, false);
    assert.equal(timeline.steps.length, 6);
    assert.equal(timeline.steps.filter((entry) => entry.active).length, 1);
    assert.equal(timeline.steps[index].active, true, `${step.status} is the active stage`);
    assert.ok(timeline.steps.slice(0, index).every((entry) => entry.complete));
    assert.ok(timeline.steps.slice(index + 1).every((entry) => entry.upcoming));
  }
});

test("cancelled orders use a separate cancelled state, not the normal progression", () => {
  assert.deepEqual(getOrderTracking("Cancelled", "standard", { status_reason: "Customer request" }), {
    cancelled: true,
    rejected: false,
    reason: "Customer request",
    steps: [],
  });
  assert.equal(getOrderTracking("Rejected", "standard", { status_reason: "Restaurant closed" }).reason, "Restaurant closed");
  assert.deepEqual(getOrderTracking("Rejected").steps, []);
});

test("unknown statuses do not render a misleading progress state", () => {
  assert.deepEqual(getOrderTracking("Unknown"), { cancelled: false, unknown: true, steps: [] });
});

test("pickup orders follow Picked Up to Completed without delivery stages", () => {
  const pickup = getOrderTracking("Picked Up", "pickup");
  assert.deepEqual(pickup.steps.map((step) => step.status), ["Pending", "Confirmed", "Preparing", "Ready", "Picked Up", "Completed"]);
  assert.equal(pickup.steps.find((step) => step.active)?.status, "Picked Up");
  assert.equal(getOrderTracking("Completed", "pickup").steps.at(-1)?.active, true);
  assert.equal(getOrderTracking("Delivered", "pickup").steps.at(-1)?.active, true);
  for (const status of ["Pending", "Confirmed", "Preparing", "Ready", "Picked Up", "Completed"]) {
    assert.equal(getOrderTracking(status, "pickup").steps.filter((step) => step.active).length, 1, `${status} has one pickup stage`);
  }
});

test("delivery orders use Out for Delivery and a shared Delivered/Completed final step", () => {
  const delivered = getOrderTracking("Delivered", "standard");
  assert.deepEqual(delivered.steps.map((step) => step.status), ["Pending", "Confirmed", "Preparing", "Ready", "Out for Delivery", "Delivered"]);
  assert.equal(delivered.steps.at(-1)?.active, true);
  assert.equal(getOrderTracking("Completed", "standard").steps.at(-1)?.active, true);
  assert.equal(getOrderTracking("Out for Delivery", "pickup").unknown, true);
  for (const status of ["Pending", "Confirmed", "Preparing", "Ready", "Out for Delivery", "Delivered", "Completed"]) {
    assert.equal(getOrderTracking(status, "standard").steps.filter((step) => step.active).length, 1, `${status} has one delivery stage`);
  }
});

test("timeline shows API status timestamps when provided", () => {
  const timeline = getOrderTracking("Preparing", "standard", {
    status_history: [{ to_status: "Confirmed", created_at: "2026-12-01T10:00:00Z" }],
    preparing_at: "2026-12-01T10:05:00Z",
  });
  assert.equal(timeline.steps[1].timestamp, "2026-12-01T10:00:00Z");
  assert.equal(timeline.steps[2].timestamp, "2026-12-01T10:05:00Z");
});

test("customer polling interval remains ten seconds", () => {
  assert.equal(ORDER_POLL_INTERVAL_MS, 10_000);
});
