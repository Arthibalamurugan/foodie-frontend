import test from "node:test";
import assert from "node:assert/strict";
import {
  createFoodCustomization,
  foodCustomizationReducer,
  getEnabledFoodOptions,
  getFoodCustomizationPreview,
  hasFoodOptions,
  validateFoodCustomization,
} from "../src/utils/foodCustomization.js";

test("only enabled variants and add-ons are available to customers", () => {
  const options = getEnabledFoodOptions({
    variants: [
      { id: 1, name: "Regular", price: 180, is_active: 1 },
      { id: 2, name: "Large", price: 240, is_active: 0 },
    ],
    addons: [
      { id: 3, name: "Extra cheese", price: 30, is_active: true },
      { id: 4, name: "Extra sauce", price: 15, is_active: false },
    ],
  });

  assert.deepEqual(options.variants.map(({ id }) => id), [1]);
  assert.deepEqual(options.addons.map(({ id }) => id), [3]);
});

test("foods without variants use the regular price and remain ordinary cart foods", () => {
  const food = { id: 8, price: "120.00" };
  const customization = createFoodCustomization(food);

  assert.equal(hasFoodOptions(food), false);
  assert.equal(getFoodCustomizationPreview(customization).total, 120);
});

test("variant selection uses its unit-price override", () => {
  const customization = createFoodCustomization({
    id: 9,
    price: 100,
    variants: [{ id: 1, name: "Large", price: 160, is_active: true }],
  });
  const selected = foodCustomizationReducer(customization, { type: "select-variant", variantId: 1 });

  assert.equal(selected.selectedVariantId, "1");
  assert.equal(getFoodCustomizationPreview(selected).total, 160);
  assert.equal(validateFoodCustomization(selected), "");
});

test("selecting a different variant replaces the previous single choice", () => {
  const customization = createFoodCustomization({
    id: 14,
    price: 100,
    variants: [
      { id: 1, name: "Small", price: 90, is_active: true },
      { id: 2, name: "Large", price: 160, is_active: true },
    ],
  });
  const smallSelected = foodCustomizationReducer(customization, { type: "select-variant", variantId: 1 });
  const largeSelected = foodCustomizationReducer(smallSelected, { type: "select-variant", variantId: 2 });

  assert.equal(largeSelected.selectedVariantId, "2");
  assert.equal(getFoodCustomizationPreview(largeSelected).total, 160);
});

test("customers can select multiple add-ons and deselect them", () => {
  const customization = createFoodCustomization({
    id: 10,
    price: 100,
    addons: [
      { id: 1, name: "Cheese", price: 20, is_active: true },
      { id: 2, name: "Olives", price: 15, is_active: 1 },
    ],
  });
  const withCheese = foodCustomizationReducer(customization, { type: "toggle-addon", addonId: 1 });
  const withBoth = foodCustomizationReducer(withCheese, { type: "toggle-addon", addonId: 2 });
  const deselected = foodCustomizationReducer(withBoth, { type: "toggle-addon", addonId: 1 });

  assert.deepEqual(withBoth.selectedAddonIds, ["1", "2"]);
  assert.equal(getFoodCustomizationPreview(withBoth).total, 135);
  assert.deepEqual(deselected.selectedAddonIds, ["2"]);
  assert.equal(getFoodCustomizationPreview(deselected).total, 115);
});

test("a variant is mandatory when enabled variants exist", () => {
  const customization = createFoodCustomization({
    id: 11,
    price: 100,
    variants: [{ id: 1, name: "Small", price: 90, is_active: true }],
  });

  assert.match(validateFoodCustomization(customization), /Choose a variant/);
  assert.equal(getFoodCustomizationPreview(customization).total, null, "preview waits for the required variant");
});

test("preview adds selected add-ons to the selected variant price", () => {
  const customization = createFoodCustomization({
    id: 12,
    price: 100,
    variants: [{ id: 1, name: "Medium", price: 150, is_active: true }],
    addons: [
      { id: 2, name: "Cheese", price: 20, is_active: true },
      { id: 3, name: "Sauce", price: 10, is_active: true },
    ],
  });
  const selectedVariant = foodCustomizationReducer(customization, { type: "select-variant", variantId: 1 });
  const selectedCheese = foodCustomizationReducer(selectedVariant, { type: "toggle-addon", addonId: 2 });
  const selectedBoth = foodCustomizationReducer(selectedCheese, { type: "toggle-addon", addonId: 3 });

  assert.deepEqual(getFoodCustomizationPreview(selectedBoth), { basePrice: 150, addonsTotal: 30, total: 180 });
});

test("canceling and reopening customization clears prior choices", () => {
  const food = {
    id: 13,
    price: 100,
    variants: [{ id: 1, name: "Large", price: 140, is_active: true }],
    addons: [{ id: 2, name: "Cheese", price: 20, is_active: true }],
  };
  const opened = foodCustomizationReducer(null, { type: "open", food });
  const selected = foodCustomizationReducer(opened, { type: "select-variant", variantId: 1 });
  const cancelled = foodCustomizationReducer(selected, { type: "cancel" });
  const reopened = foodCustomizationReducer(cancelled, { type: "open", food });

  assert.equal(cancelled, null);
  assert.equal(reopened.selectedVariantId, "");
  assert.deepEqual(reopened.selectedAddonIds, []);
});
