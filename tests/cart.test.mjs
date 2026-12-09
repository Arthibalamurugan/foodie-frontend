import test from "node:test";
import assert from "node:assert/strict";
import {
  addCartItem,
  changeCartItemQuantity,
  createCartItem,
  createComboCartItem,
  createOrderItemPayload,
  getCartSubtotal,
  normalizeCart,
  parseCartStorage,
  removeCartItem,
  compareCartWithAvailableFoods,
  acceptCartPrice,
  revalidateCartWithApi,
} from "../src/utils/cart.js";

const food = { id: 7, name: "Chicken 65", category: "Starters", image: "/chicken.jpg", price: "180.00" };
const small = { id: 1, name: "Small", price: "150.00" };
const large = { id: 2, name: "Large", price: "220.00" };
const cheese = { id: 3, name: "Extra Cheese", price: "40.00" };
const sauce = { id: 4, name: "Extra Sauce", price: "10.00" };

test("customized options make distinct entries and identical selections merge", () => {
  let cart = addCartItem([], createCartItem(food, { variant: small, addons: [cheese, sauce] }));
  cart = addCartItem(cart, createCartItem(food, { variant: small, addons: [sauce, cheese] }));
  cart = addCartItem(cart, createCartItem(food, { variant: large, addons: [cheese, sauce] }));
  cart = addCartItem(cart, createCartItem(food, { variant: large, addons: [cheese] }));

  assert.equal(cart.length, 3);
  assert.deepEqual(cart.map((item) => item.quantity), [2, 1, 1]);
  assert.notEqual(cart[0].cartItemId, cart[1].cartItemId);
  assert.notEqual(cart[1].cartItemId, cart[2].cartItemId);
  assert.equal(cart[0].price, 200);
  assert.deepEqual(cart[0].selectedAddonIds, [3, 4]);
});

test("ordinary foods continue to merge by food and use the base price", () => {
  const first = createCartItem(food);
  const cart = addCartItem(addCartItem([], first), createCartItem(food));

  assert.equal(cart.length, 1);
  assert.equal(cart[0].price, 180);
  assert.equal(cart[0].foodId, food.id);
  assert.equal(cart[0].quantity, 2);
  assert.equal(cart[0].selectedVariant, null);
  assert.deepEqual(cart[0].selectedAddons, []);
});

test("combos retain a distinct cart identity, included food snapshot, and separate payload", () => {
  const combo = { id: 7, name: "Dinner Combo", price: "250.00", image: "/combo.jpg", items: [{ food_id: 3, name: "Rice", quantity: 2 }] };
  const first = createComboCartItem(combo);
  const second = createComboCartItem({ ...combo, id: 8 });
  let cart = addCartItem([], first);
  cart = addCartItem(cart, createComboCartItem(combo, 2));
  cart = addCartItem(cart, createCartItem(food));

  assert.equal(cart.length, 2);
  assert.equal(cart[0].cartItemId, "combo:7");
  assert.equal(cart[0].quantity, 3);
  assert.equal(cart[0].items[0].name, "Rice");
  assert.equal(second.cartItemId, "combo:8");
  assert.deepEqual(createOrderItemPayload(cart[0]), { comboId: 7, quantity: 3, expectedPrice: 250 });
  assert.equal(createOrderItemPayload(cart[1]).foodId, food.id);
});

test("customized entries can be independently removed and have their quantity updated", () => {
  const first = createCartItem(food, { variant: small, addons: [cheese] });
  const second = createCartItem(food, { variant: large, addons: [cheese] });
  const cart = addCartItem(addCartItem([], first), second);
  const increased = changeCartItemQuantity(cart, first.cartItemId, 1);

  assert.deepEqual(increased.map((item) => item.quantity), [2, 1]);
  assert.equal(getCartSubtotal(increased), 640);
  assert.deepEqual(removeCartItem(increased, first.cartItemId).map((item) => item.cartItemId), [second.cartItemId]);
  assert.deepEqual(changeCartItemQuantity(increased, second.cartItemId, -1).map((item) => item.cartItemId), [first.cartItemId]);
});

test("customized selections survive serialization and restoration", () => {
  const cart = [
    createCartItem(food, { variant: large, addons: [cheese] }, 2),
    createCartItem(food),
  ];
  const restored = parseCartStorage(JSON.stringify(cart));

  assert.deepEqual(restored, cart);
  assert.equal(restored[0].selectedVariant.name, "Large");
  assert.deepEqual(restored[0].selectedAddons, [{ ...cheese, price: 40 }]);
});

test("legacy cart entries restore as base-food entries", () => {
  const restored = normalizeCart([
    { ...food, quantity: 2 },
    { ...food, quantity: 1 },
  ]);

  assert.equal(restored.length, 1);
  assert.equal(restored[0].foodId, food.id);
  assert.equal(restored[0].price, 180);
  assert.equal(restored[0].quantity, 3);
  assert.equal(restored[0].cartItemId, createCartItem(food).cartItemId);
});

test("invalid saved data and malformed custom options are safely ignored", () => {
  const restored = normalizeCart([
    null,
    { ...food, quantity: 0 },
    { ...food, quantity: 1, selectedVariant: { id: 0, name: "Bad", price: 2 } },
    { ...food, quantity: 1, selectedAddons: [{ id: 3, name: "Cheese", price: -1 }] },
    createCartItem(food),
  ]);

  assert.equal(restored.length, 1);
  assert.equal(parseCartStorage("{not valid json").length, 0);
  assert.equal(parseCartStorage("[]").length, 0);
});

test("checkout item payload sends customization IDs without client prices", () => {
  const item = createCartItem(food, { variant: large, addons: [cheese] }, 2);
  const payload = createOrderItemPayload(item);

  assert.deepEqual(payload, {
    foodId: food.id,
    quantity: 2,
    customization: {
      variantId: large.id,
      addonIds: [cheese.id],
    },
  });
  assert.deepEqual(createOrderItemPayload(createCartItem(food)), { foodId: food.id, quantity: 1 });
});

test("checkout item payload keeps cooking instructions on the matching item", () => {
  const firstItem = createCartItem(food);
  const secondItem = createCartItem({ ...food, id: 8, name: "Chilli Paneer" });

  assert.deepEqual(createOrderItemPayload(firstItem, "  No onions  "), {
    foodId: food.id,
    quantity: 1,
    cookingInstructions: "No onions",
  });
  assert.deepEqual(createOrderItemPayload(secondItem), { foodId: 8, quantity: 1 });
});

test("cart revalidation flags unavailable and changed-price items", () => {
  const cart = [
    createCartItem(food),
    createCartItem({ ...food, id: 8, name: "Sold Out Paneer", price: 120 }),
  ];
  const issues = compareCartWithAvailableFoods(cart, [{ ...food, price: 190 }]);
  assert.ok(issues.some((issue) => issue.cartItemId === cart[0].cartItemId && issue.type === "changed" && issue.currentPrice === 190));
  assert.ok(issues.some((issue) => issue.name === "Sold Out Paneer" && issue.type === "unavailable"));

  const accepted = acceptCartPrice(cart, cart[0].cartItemId, issues.find((issue) => issue.cartItemId === cart[0].cartItemId));
  assert.equal(accepted.find((item) => item.cartItemId === cart[0].cartItemId).price, 190);
});

test("cart revalidation can use public foods and combo APIs", async () => {
  const cart = [createCartItem(food), createComboCartItem({ id: 7, name: "Dinner Combo", price: "250.00" })];
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    if (url.endsWith("/api/combos")) return { ok: true, json: async () => ({ data: [{ id: 7, name: "Dinner Combo", price: 275 }] }) };
    if (url.endsWith("/api/foods")) return { ok: true, json: async () => ({ data: [{ id: food.id, name: food.name, price: 180 }] }) };
    return { ok: true, json: async () => ({ data: {} }) };
  };
  const issues = await revalidateCartWithApi(cart, "http://test-api", fetchImpl);
  assert.equal(calls.filter((url) => url.endsWith("/api/foods")).length, 1);
  assert.ok(calls.includes("http://test-api/api/combos"));
  assert.equal(issues.find((issue) => issue.name === "Dinner Combo").currentPrice, 275);

  calls.length = 0;
  const cachedIssues = await revalidateCartWithApi(cart, "http://test-api", fetchImpl);
  assert.equal(calls.length, 0, "cart revalidation reuse the 30-second cache");
  assert.equal(cachedIssues.find((issue) => issue.name === "Dinner Combo").currentPrice, 275);

  const forcedIssues = await revalidateCartWithApi(cart, "http://test-api", fetchImpl, { force: true });
  assert.equal(calls.filter((url) => url.endsWith("/api/foods")).length, 1);
  assert.ok(calls.includes("http://test-api/api/combos"));
  assert.equal(forcedIssues.find((issue) => issue.name === "Dinner Combo").currentPrice, 275);
});
