import test from "node:test";
import assert from "node:assert/strict";
import { getFocusableElements, handleModalKeyDown } from "../src/utils/modalAccessibility.js";

function fakeElement(extra = {}) {
  return { hasAttribute: () => false, focus() { this.focused = true; }, ...extra };
}

test("modal focus helper finds enabled controls", () => {
  const first = fakeElement();
  const last = fakeElement();
  const root = {
    querySelectorAll: () => [first, last],
  };
  assert.deepEqual(getFocusableElements(root), [first, last]);
});

test("Escape closes and Tab wraps focus inside modal", () => {
  let closed = false;
  const first = fakeElement();
  const last = fakeElement();
  first.focused = false;
  last.focused = false;
  const root = {
    querySelectorAll: () => [first, last],
  };
  globalThis.document = { activeElement: last };
  const escapeEvent = { key: "Escape", preventDefault() {} };
  assert.equal(handleModalKeyDown(root, escapeEvent, () => { closed = true; }), true);
  assert.equal(closed, true);

  const tabEvent = { key: "Tab", shiftKey: false, preventDefault() {} };
  assert.equal(handleModalKeyDown(root, tabEvent, () => {}), true);
  assert.equal(first.focused, true);
  delete globalThis.document;
});
