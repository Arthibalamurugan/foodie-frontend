export function getCheckoutAddressErrors(state = {}) {
  const isPickup = state.deliveryOption === "pickup";
  return {
    customerName: String(state.customerName || "").length ? "" : "Enter your full name.",
    phone: /^[0-9]{10}$/.test(String(state.phone || "")) ? "" : "Enter a 10-digit phone number.",
    address: isPickup || String(state.address || "").length ? "" : "Enter your delivery address.",
    city: isPickup || String(state.city || "").length ? "" : "Enter your city.",
    pincode: isPickup || /^[0-9]{6}$/.test(String(state.pincode || "")) ? "" : "Enter a 6-digit pincode.",
  };
}

export function getCheckoutStepError(step, state = {}) {
  if (step === 1) {
    const errors = getCheckoutAddressErrors(state);
    return Object.values(errors).find(Boolean) || "";
  }
  if (step === 2) {
    const addressError = Object.values(getCheckoutAddressErrors(state)).find(Boolean);
    if (addressError) return `Go back to Address: ${addressError}`;
    if (state.cartValidationLoading) return "Please wait while your cart is being verified.";
    if (state.cartValidationError) return "Could not verify your cart. Return to your cart and try again.";
    if (Array.isArray(state.cartValidationIssues) && state.cartValidationIssues.length) {
      return "Resolve unavailable or changed-price items in your cart before continuing.";
    }
    if (state.restaurantStatus !== "Open" || !state.restaurantOpen || state.pauseOrders) {
      return "Orders are unavailable while the restaurant is closed or paused.";
    }
    if (Number(state.subtotal || 0) < Number(state.minOrderAmount || 0)) {
      return "Add more items to meet the minimum order amount.";
    }
    if (state.zoneError) return state.zoneError;
  }
  return "";
}

export function canProceed(step, state = {}) {
  return getCheckoutStepError(step, state) === "";
}
