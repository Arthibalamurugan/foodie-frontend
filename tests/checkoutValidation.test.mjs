import test from "node:test";
import assert from "node:assert/strict";
import { getCheckoutCountdownInvalidationSignature } from "../src/utils/checkoutValidation.js";
import { createCartItem, revalidateCartWithApi } from "../src/utils/cart.js";

function createCheckoutState() {
  return {
    cart: [{
      id: 4,
      foodId: 4,
      cartItemId: "food:4|variant:8|addons:2,3",
      quantity: 1,
      selectedVariant: { id: 8, name: "Large", price: 14 },
      selectedAddons: [{ id: 3, name: "Sauce", price: 2 }, { id: 2, name: "Cheese", price: 1 }],
    }],
    customerName: "Sam Customer",
    phone: "9876543210",
    address: "10 Main Street",
    city: "Chennai",
    pincode: "600001",
    deliveryOption: "standard",
    deliveryLocation: { latitude: 13.0827, longitude: 80.2707 },
    consentAccepted: false,
    couponCode: "SAVE10",
    deliveryInstructions: ["Ring bell", "Leave at door"],
    instructionNote: "Blue gate",
    itemInstructions: { "food:4|variant:8|addons:2,3": "Less spicy" },
    noCutlery: false,
    tip: 20,
  };
}

test("countdown signature is value-stable across equivalent render data", () => {
  const first = createCheckoutState();
  const second = structuredClone(first);
  second.deliveryLocation = { longitude: first.deliveryLocation.longitude, latitude: first.deliveryLocation.latitude };
  second.cart[0].selectedAddons.reverse();
  second.cart[0].selectedVariant = { price: 14, name: "Large", id: 8 };
  assert.equal(getCheckoutCountdownInvalidationSignature(first), getCheckoutCountdownInvalidationSignature(second));
});

test("forced no-op cart revalidation leaves both cart and countdown signature unchanged", async () => {
  const cart = [createCartItem({ id: 11, name: "Veg wrap", category: "Food", image: "", price: 12 })];
  const beforeCart = structuredClone(cart);
  const beforeSignature = getCheckoutCountdownInvalidationSignature({ cart, address: "2 Street", deliveryOption: "standard" });
  const fetchMock = async () => ({ ok: true, json: async () => ({ data: [{ id: 11, name: "Veg wrap", price: 12 }] }) });

  assert.deepEqual(await revalidateCartWithApi(cart, "http://mock-checkout.invalid", fetchMock, { force: true }), []);
  assert.deepEqual(cart, beforeCart);
  assert.equal(getCheckoutCountdownInvalidationSignature({ cart, address: "2 Street", deliveryOption: "standard" }), beforeSignature);
});

test("countdown signature changes for each user-editable checkout value", () => {
  const initial = createCheckoutState();
  const signature = getCheckoutCountdownInvalidationSignature(initial);
  const edits = [
    (state) => { state.cart[0].cartItemId = "food:5|variant:8|addons:2,3"; state.cart[0].foodId = 5; },
    (state) => { state.cart[0].quantity = 2; },
    (state) => { state.cart[0].selectedVariant.id = 9; },
    (state) => { state.cart[0].selectedAddons[0].id = 5; },
    (state) => { state.customerName = "Another Name"; },
    (state) => { state.phone = "9000000000"; },
    (state) => { state.address = "11 Main Street"; },
    (state) => { state.city = "Madurai"; },
    (state) => { state.pincode = "600002"; },
    (state) => { state.deliveryOption = "eco"; },
    (state) => { state.deliveryLocation.latitude += 0.0001; },
    (state) => { state.consentAccepted = true; },
    (state) => { state.couponCode = "SAVE20"; },
    (state) => { state.deliveryInstructions.push("Call on arrival"); },
    (state) => { state.instructionNote = "Use side entrance"; },
    (state) => { state.itemInstructions["food:4|variant:8|addons:2,3"] = "No onion"; },
    (state) => { state.noCutlery = true; },
    (state) => { state.tip = 30; },
  ];

  for (const edit of edits) {
    const changed = structuredClone(initial);
    edit(changed);
    assert.notEqual(getCheckoutCountdownInvalidationSignature(changed), signature);
  }
});

test("location coordinates are rounded to stable five-decimal values", () => {
  const first = createCheckoutState();
  const jittered = structuredClone(first);
  jittered.deliveryLocation.latitude += 0.000001;
  jittered.deliveryLocation.longitude -= 0.000001;
  assert.equal(getCheckoutCountdownInvalidationSignature(first), getCheckoutCountdownInvalidationSignature(jittered));
});
