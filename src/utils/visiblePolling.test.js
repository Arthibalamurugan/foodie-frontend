import test from "node:test";
import assert from "node:assert/strict";
import { startVisiblePolling } from "./visiblePolling.js";

function createEnvironment() {
  const listeners = new Map();
  const documentTarget = {
    visibilityState: "visible",
    addEventListener: (name, callback) => listeners.set(name, callback),
    removeEventListener: (name, callback) => { if (listeners.get(name) === callback) listeners.delete(name); },
    dispatch: (name) => listeners.get(name)?.(),
  };
  let tick;
  let cleared = false;
  let intervalValue = null;
  const timerTarget = {
    setInterval: (callback, interval) => { tick = callback; intervalValue = interval; return { interval }; },
    clearInterval: (timer) => { cleared = Boolean(timer); },
  };
  return { documentTarget, timerTarget, tick: () => tick?.(), interval: () => intervalValue, wasCleared: () => cleared, listenerCount: () => listeners.size };
}

test("visible polling uses the requested interval and skips inactive tabs", async () => {
  const environment = createEnvironment();
  let calls = 0;
  const stop = startVisiblePolling({
    callback: () => { calls += 1; },
    intervalMs: 10_000,
    ...environment,
  });
  assert.equal(environment.interval(), 10_000);
  environment.documentTarget.visibilityState = "hidden";
  environment.tick();
  await Promise.resolve();
  assert.equal(calls, 0);
  environment.documentTarget.visibilityState = "visible";
  environment.documentTarget.dispatch("visibilitychange");
  await Promise.resolve();
  assert.equal(calls, 1);
  stop();
});

test("visible polling prevents overlapping requests and aborts active work on cleanup", async () => {
  const environment = createEnvironment();
  let release;
  let calls = 0;
  let observedSignal;
  const stop = startVisiblePolling({
    callback: (signal) => {
      calls += 1;
      observedSignal = signal;
      return new Promise((resolve) => { release = resolve; });
    },
    intervalMs: 10_000,
    ...environment,
  });
  environment.tick();
  environment.tick();
  assert.equal(calls, 1);
  stop();
  assert.equal(observedSignal.aborted, true);
  assert.equal(environment.wasCleared(), true);
  assert.equal(environment.listenerCount(), 0);
  release();
  await Promise.resolve();
  environment.tick();
  assert.equal(calls, 1);
});
