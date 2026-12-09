import test from "node:test";
import assert from "node:assert/strict";
import { startVisiblePolling } from "../src/utils/visiblePolling.js";
import { observePendingOrderIds, orderAlertTitle, readOrderSoundMuted, writeOrderSoundMuted } from "../src/utils/liveOrderAlerts.js";

test("existing pending IDs establish the first snapshot without alerts", () => {
  const initial = observePendingOrderIds(["11", 12], new Set(), false);
  assert.deepEqual(initial.newlyArrived, []);
  const later = observePendingOrderIds(["11", "12", 13], initial.knownIds, true);
  assert.deepEqual(later.newlyArrived, ["13"]);
  const duplicate = observePendingOrderIds([11, 12, "13"], later.knownIds, true);
  assert.deepEqual(duplicate.newlyArrived, []);
});

test("sound mute preference persists and order title restores at zero alerts", () => {
  const entries = new Map();
  const storage = {
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, value),
  };
  assert.equal(readOrderSoundMuted(storage), false);
  writeOrderSoundMuted(true, storage);
  assert.equal(readOrderSoundMuted(storage), true);
  assert.equal(orderAlertTitle("Foodie", 2), "(2) New orders · Foodie Admin");
  assert.equal(orderAlertTitle("Foodie", 0), "Foodie");
});

test("visible polling skips hidden tabs, prevents overlap, resumes immediately and recovers after failures", async () => {
  let intervalCallback;
  const listeners = new Map();
  const documentTarget = {
    visibilityState: "hidden",
    addEventListener: (name, callback) => listeners.set(name, callback),
    removeEventListener: (name) => listeners.delete(name),
  };
  const timerTarget = {
    setInterval: (callback) => { intervalCallback = callback; return 1; },
    clearInterval: () => {},
  };
  let calls = 0;
  let release;
  const stop = startVisiblePolling({
    intervalMs: 10_000,
    documentTarget,
    timerTarget,
    callback: () => {
      calls += 1;
      if (calls === 1) return new Promise((resolve) => { release = resolve; });
      if (calls === 2) throw new Error("temporary network failure");
      return Promise.resolve();
    },
  });

  intervalCallback();
  assert.equal(calls, 0, "hidden tabs are not polled");
  documentTarget.visibilityState = "visible";
  listeners.get("visibilitychange")();
  assert.equal(calls, 1, "visible tabs poll immediately after resume");
  intervalCallback();
  assert.equal(calls, 1, "a slow request prevents overlapping polls");
  release();
  await new Promise((resolve) => setImmediate(resolve));
  intervalCallback();
  assert.equal(calls, 2);
  await new Promise((resolve) => setImmediate(resolve));
  intervalCallback();
  assert.equal(calls, 3, "polling continues after a failed request");
  stop();
  assert.equal(listeners.has("visibilitychange"), false);
});

test("visible polling stops when shouldPoll becomes false and backs off after errors", async () => {
  let timeoutCallback;
  let timeoutDelay;
  const listeners = new Map();
  let shouldPoll = true;
  let calls = 0;
  const documentTarget = {
    visibilityState: "visible",
    addEventListener: (name, callback) => listeners.set(name, callback),
    removeEventListener: (name) => listeners.delete(name),
  };
  const timerTarget = {
    setInterval: () => 1,
    clearInterval: () => {},
    setTimeout: (callback, delay) => { timeoutCallback = callback; timeoutDelay = delay; return 2; },
    clearTimeout: () => {},
  };
  const stop = startVisiblePolling({
    intervalMs: 10_000,
    shouldPoll: () => shouldPoll,
    backoffAfterErrors: true,
    documentTarget,
    timerTarget,
    callback: () => {
      calls += 1;
      throw new Error("temporary");
    },
  });
  timeoutCallback();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(calls, 1);
  assert.ok(timeoutDelay >= 10_000);

  shouldPoll = false;
  timeoutCallback();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(calls, 1, "no active orders prevents more polls");
  stop();
});
