import test from "node:test";
import assert from "node:assert/strict";
import {
  createLongPrepConsent,
  LONG_PREP_CONSENT_RULE_VERSION,
  LONG_PREP_CONSENT_THRESHOLD_MINUTES,
  requiresLongPrepConsent,
} from "../src/utils/longPrepConsent.js";

test("consent is not required below 40 minutes and is required at or above the threshold", () => {
  assert.equal(LONG_PREP_CONSENT_THRESHOLD_MINUTES, 40);
  assert.equal(requiresLongPrepConsent(39), false);
  assert.equal(requiresLongPrepConsent(40), true);
  assert.equal(requiresLongPrepConsent(45), true);
});

test("explicit consent payload captures the estimate shown and current rule version", () => {
  assert.deepEqual(createLongPrepConsent(45), {
    accepted: true,
    preparationTimeMinutes: 45,
    ruleVersion: LONG_PREP_CONSENT_RULE_VERSION,
  });
});
