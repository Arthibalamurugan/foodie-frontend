import test from "node:test";
import assert from "node:assert/strict";
import { rebuildOrderCart } from "../src/utils/orderReorder.js";

test("rebuilds current base foods, variants, add-ons, and combos while naming unmatched entries", () => {
  const foods = [{ id: 1, name: "Dosa", category: "South Indian", price: 80, image: "dosa.jpg" }];
  const combos = [{ id: 8, name: "Lunch combo", price: 250, items: [{ name: "Dosa", quantity: 2 }] }];
  const foodDetails = new Map([[1, {
    ...foods[0],
    variants: [{ id: 2, name: "Large", price: 100 }],
    addons: [{ id: 3, name: "Cheese", price: 20 }],
  }]]);
  const result = rebuildOrderCart([
    { food_id: 1, food_name_snapshot: "Dosa", quantity: 2, variant_id_snapshot: 2, variant_name_snapshot: "Large", addons: [{ id: 3, name: "Cheese" }] },
    { food_id: 9, food_name_snapshot: "Old food", quantity: 1 },
    { combo_id: 99, type: "combo", food_name_snapshot: "Old combo", quantity: 1 },
    { combo_id: 8, type: "combo", food_name_snapshot: "Lunch combo", quantity: 1 },
  ], foods, combos, foodDetails);

  assert.equal(result.addedCount, 3);
  assert.equal(result.mergedCart.length, 2);
  assert.equal(result.mergedCart[0].price, 120);
  assert.equal(result.mergedCart[0].quantity, 2);
  assert.equal(result.mergedCart[1].type, "combo");
  assert.deepEqual(result.skipped, ["Old food", "Old combo"]);
});

test("falls back to a current base food and names unavailable historical options", () => {
  const result = rebuildOrderCart([
    { food_id: 1, food_name_snapshot: "Dosa", quantity: 1, variant_id_snapshot: 99, variant_name_snapshot: "Legacy", addons: [{ id: 88, name: "Old chutney" }] },
  ], [{ id: 1, name: "Dosa", price: 80 }], [], new Map([[1, { variants: [], addons: [] }]]));

  assert.equal(result.mergedCart[0].selectedVariant, null);
  assert.deepEqual(result.skipped, ["Dosa (variant: Legacy)", "Dosa (add-on: Old chutney)"]);
});
