import test from "node:test";
import assert from "node:assert/strict";
import { canProceed, getCheckoutAddressErrors, getCheckoutStepError } from "../src/utils/checkoutSteps.js";

const validDelivery = {
  customerName: "Asha",
  phone: "9876543210",
  address: "10 Main Street",
  city: "Chennai",
  pincode: "600001",
  deliveryOption: "standard",
  restaurantStatus: "Open",
  restaurantOpen: true,
  pauseOrders: false,
  subtotal: 500,
  minOrderAmount: 300,
};

test("address step blocks missing and malformed required fields", () => {
  assert.equal(canProceed(1, {}), false);
  assert.deepEqual(getCheckoutAddressErrors({ ...validDelivery, phone: "123" }), {
    customerName: "",
    phone: "Enter a 10-digit phone number.",
    address: "",
    city: "",
    pincode: "",
  });
  assert.equal(canProceed(1, validDelivery), true);
});

test("pickup step requires contact details but not a delivery address", () => {
  assert.equal(canProceed(1, {
    ...validDelivery,
    deliveryOption: "pickup",
    address: "",
    city: "",
    pincode: "",
  }), true);
});

test("delivery step blocks closed, below-minimum, and out-of-zone orders", () => {
  assert.equal(canProceed(2, validDelivery), true);
  assert.equal(canProceed(2, { ...validDelivery, restaurantStatus: "Closed", restaurantOpen: false }), false);
  assert.equal(canProceed(2, { ...validDelivery, subtotal: 100 }), false);
  assert.equal(canProceed(2, { ...validDelivery, zoneError: "We do not deliver to this pincode." }), false);
});

test("delivery step blocks cart issues with an actionable message", () => {
  const unavailableItem = { cartItemId: "item-1", message: "Paneer is sold out." };
  assert.equal(canProceed(2, { ...validDelivery, cartValidationIssues: [unavailableItem] }), false);
  assert.match(
    getCheckoutStepError(2, { ...validDelivery, cartValidationIssues: [unavailableItem] }),
    /Resolve unavailable or changed-price items/,
  );
});

test("delivery step rechecks address fields when switching from pickup", () => {
  const pickupState = {
    ...validDelivery,
    deliveryOption: "pickup",
    address: "",
    city: "",
    pincode: "",
  };
  assert.equal(canProceed(1, pickupState), true);
  assert.equal(canProceed(2, { ...pickupState, deliveryOption: "standard" }), false);
});
