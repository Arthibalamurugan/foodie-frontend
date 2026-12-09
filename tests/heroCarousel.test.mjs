import test from "node:test";
import assert from "node:assert/strict";
import {
  clampHeroSlideIndex,
  nextAvailableHeroSlideIndex,
  nextHeroSlideIndex,
  previousAvailableHeroSlideIndex,
  previousHeroSlideIndex,
} from "../src/utils/heroCarousel.js";

test("hero carousel next and previous indices wrap around", () => {
  assert.equal(nextHeroSlideIndex(2, 3), 0);
  assert.equal(previousHeroSlideIndex(0, 3), 2);
  assert.equal(nextHeroSlideIndex(0, 3), 1);
  assert.equal(previousHeroSlideIndex(2, 3), 1);
});

test("hero carousel clamps indices when the slide list shrinks", () => {
  assert.equal(clampHeroSlideIndex(4, 2), 1);
  assert.equal(clampHeroSlideIndex(-2, 2), 0);
  assert.equal(clampHeroSlideIndex(4, 0), 0);
  assert.equal(nextHeroSlideIndex(4, 0), 0);
  assert.equal(previousHeroSlideIndex(0, 1), 0);
});

test("failed hero images skip forward to the next available slide", () => {
  assert.equal(nextAvailableHeroSlideIndex(0, 4, new Set([0, 1])), 2);
  assert.equal(previousAvailableHeroSlideIndex(0, 4, new Set([0, 3])), 2);
  assert.equal(nextAvailableHeroSlideIndex(2, 3, new Set([0, 1, 2])), null);
  assert.equal(nextAvailableHeroSlideIndex(0, 1), null);
});
