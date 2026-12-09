import test from "node:test";
import assert from "node:assert/strict";
import { normalizeOpeningHours, to12Hour, validateOpeningHours } from "../src/utils/openingHours.js";

test("opening hours preserve the existing Mon-Sun JSON shape", () => {
  const normalized = normalizeOpeningHours({
    Mon: [{ open: "10:00", close: "22:00" }],
    Wed: [{ open: "11:00", close: "14:00" }, { open: "18:00", close: "22:00" }],
  });
  assert.deepEqual(normalized.Tue, []);
  assert.deepEqual(normalized.Mon, [{ open: "10:00", close: "22:00" }]);
  assert.deepEqual(normalized.Wed, [{ open: "11:00", close: "14:00" }, { open: "18:00", close: "22:00" }]);
});

test("12-hour labels are readable and 24-hour values remain compatible", () => {
  assert.equal(to12Hour("09:30"), "9:30 AM");
  assert.equal(to12Hour("13:00"), "1:00 PM");
  assert.equal(to12Hour("00:00"), "12:00 AM");
});

test("opening hours reject equal, reversed and overlapping slots", () => {
  const base = normalizeOpeningHours({});
  assert.equal(validateOpeningHours({ ...base, Mon: [{ open: "12:00", close: "12:00" }] }).includes("closing time"), true);
  assert.equal(validateOpeningHours({ ...base, Mon: [{ open: "18:00", close: "12:00" }] }).includes("closing time"), true);
  assert.equal(validateOpeningHours({ ...base, Mon: [{ open: "11:00", close: "14:00" }, { open: "13:30", close: "18:00" }] }).includes("overlaps"), true);
  assert.equal(validateOpeningHours({ ...base, Wed: [{ open: "11:00", close: "14:00" }, { open: "18:00", close: "22:00" }] }), "");
});
