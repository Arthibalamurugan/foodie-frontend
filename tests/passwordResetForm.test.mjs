import test from "node:test";
import assert from "node:assert/strict";
import {
  cooldownRemainingSeconds,
  customerPasswordHint,
  isValidCustomerResetPassword,
  isValidResetEmail,
  resetPasswordsMatch,
} from "../src/utils/passwordResetForm.js";

test("reset email validation accepts trimmed email addresses and rejects malformed values", () => {
  assert.equal(isValidResetEmail(" person@example.com "), true);
  assert.equal(isValidResetEmail("name+foodie@example.co.in"), true);
  assert.equal(isValidResetEmail("not-an-email"), false);
  assert.equal(isValidResetEmail("name @example.com"), false);
  assert.equal(isValidResetEmail(""), false);
});

test("customer reset password validation matches the eight-character registration minimum", () => {
  assert.equal(isValidCustomerResetPassword("1234567"), false);
  assert.equal(isValidCustomerResetPassword("12345678"), true);
  assert.equal(isValidCustomerResetPassword(null), false);
  assert.match(customerPasswordHint("short"), /at least 8 characters/);
  assert.match(customerPasswordHint("long enough"), /Meets Foodie's minimum/);
});

test("password confirmation check requires an exact match", () => {
  assert.equal(resetPasswordsMatch("password1", "password1"), true);
  assert.equal(resetPasswordsMatch("password1", "password2"), false);
  assert.equal(resetPasswordsMatch("password1", " password1"), false);
});

test("cooldown helper rounds up remaining seconds and clamps expired deadlines to zero", () => {
  assert.equal(cooldownRemainingSeconds(61_001, 1_000), 61);
  assert.equal(cooldownRemainingSeconds(1_999, 1_000), 1);
  assert.equal(cooldownRemainingSeconds(1_000, 1_000), 0);
  assert.equal(cooldownRemainingSeconds(900, 1_000), 0);
  assert.equal(cooldownRemainingSeconds(Number.NaN, 1_000), 0);
});
