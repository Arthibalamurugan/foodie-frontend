import test from "node:test";
import assert from "node:assert/strict";
import {
  addAllowedPincode,
  isPincodeAllowed,
  parseAllowedPincodes,
  removeAllowedPincode,
} from "../src/utils/allowedPincodes.js";

test("valid pincodes are trimmed and added once", () => {
  assert.deepEqual(addAllowedPincode(["600001"], " 600002 "), {
    pincodes: ["600001", "600002"],
    error: "",
  });
});

test("invalid and duplicate pincodes are rejected without changing the list", () => {
  assert.deepEqual(addAllowedPincode(["600001"], "60A001"), {
    pincodes: ["600001"],
    error: "Enter a valid 6-digit pincode.",
  });
  assert.deepEqual(addAllowedPincode(["600001"], "600001"), {
    pincodes: ["600001"],
    error: "This pincode has already been added.",
  });
});

test("pincodes can be removed and legacy comma-separated settings can be parsed", () => {
  assert.deepEqual(removeAllowedPincode(["600001", "600002"], "600001"), ["600002"]);
  assert.deepEqual(parseAllowedPincodes("600001, 600002"), ["600001", "600002"]);
});

test("checkout accepts allowed pincodes and preserves unrestricted empty-list behavior", () => {
  assert.equal(isPincodeAllowed(["600001"], " 600001 "), true);
  assert.equal(isPincodeAllowed(["600001"], "600002"), false);
  assert.equal(isPincodeAllowed([], "600002"), true);
});
