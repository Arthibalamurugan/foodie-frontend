function roundedCoordinate(value) {
  if (value === null || value === undefined || value === "") return null;
  const coordinate = Number(value);
  return Number.isFinite(coordinate) ? Math.round(coordinate * 100_000) / 100_000 : null;
}

function optionIdentity(option) {
  if (!option) return null;
  return {
    id: option.id ?? null,
    name: typeof option.name === "string" ? option.name.trim() : "",
  };
}

export function getCheckoutCartSignature(cart = []) {
  const lines = (Array.isArray(cart) ? cart : []).map((item) => {
    const comboId = item.comboId ?? (item.type === "combo" ? item.id : null);
    const foodId = item.foodId ?? (item.type !== "combo" ? item.id : null);
    const addons = (Array.isArray(item.selectedAddons) ? item.selectedAddons : [])
      .map(optionIdentity)
      .sort((first, second) => String(first?.id ?? first?.name).localeCompare(String(second?.id ?? second?.name)));
    return {
      identity: String(item.cartItemId ?? (comboId != null ? `combo:${comboId}` : `food:${foodId ?? "unknown"}`)),
      type: item.type === "combo" || comboId != null ? "combo" : "food",
      foodId: foodId ?? null,
      comboId: comboId ?? null,
      quantity: Number(item.quantity) || 0,
      selectedVariant: optionIdentity(item.selectedVariant),
      selectedAddons: addons,
    };
  }).sort((first, second) => first.identity.localeCompare(second.identity));
  return JSON.stringify(lines);
}

export function getCheckoutCountdownInvalidationSignature({
  cart = [],
  customerName = "",
  phone = "",
  address = "",
  city = "",
  pincode = "",
  deliveryOption = "",
  deliveryLocation = null,
  consentAccepted = false,
  couponCode = "",
  deliveryInstructions = [],
  instructionNote = "",
  itemInstructions = {},
  noCutlery = false,
  tip = 0,
}) {
  const itemNotes = Object.entries(itemInstructions || {})
    .map(([cartItemId, note]) => [String(cartItemId), String(note || "").trim()])
    .filter(([, note]) => note)
    .sort(([first], [second]) => first.localeCompare(second));

  return JSON.stringify({
    cart: getCheckoutCartSignature(cart),
    customerName: String(customerName || "").trim(),
    phone: String(phone || "").trim(),
    address: String(address || "").trim(),
    city: String(city || "").trim(),
    pincode: String(pincode || "").trim(),
    deliveryOption,
    deliveryLocation: deliveryLocation ? {
      latitude: roundedCoordinate(deliveryLocation.latitude),
      longitude: roundedCoordinate(deliveryLocation.longitude),
    } : null,
    consentAccepted: Boolean(consentAccepted),
    couponCode: String(couponCode || "").trim().toUpperCase(),
    deliveryInstructions: Array.isArray(deliveryInstructions) ? [...deliveryInstructions] : [],
    instructionNote: String(instructionNote || "").trim(),
    itemInstructions: itemNotes,
    noCutlery: Boolean(noCutlery),
    tip: Number(tip) || 0,
  });
}
