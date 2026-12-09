export function parseAllowedPincodes(value) {
  const entries = Array.isArray(value) ? value : typeof value === "string" ? value.split(",") : [];
  return [...new Set(entries.map((entry) => String(entry).trim()).filter(Boolean))];
}

export function addAllowedPincode(pincodes, candidate) {
  const current = parseAllowedPincodes(pincodes);
  const pincode = String(candidate ?? "").trim();
  if (!/^\d{6}$/.test(pincode)) {
    return { pincodes: current, error: "Enter a valid 6-digit pincode." };
  }
  if (current.includes(pincode)) {
    return { pincodes: current, error: "This pincode has already been added." };
  }
  return { pincodes: [...current, pincode], error: "" };
}

export function removeAllowedPincode(pincodes, candidate) {
  const pincode = String(candidate ?? "").trim();
  return parseAllowedPincodes(pincodes).filter((entry) => entry !== pincode);
}

export function isPincodeAllowed(allowedPincodes, candidate) {
  const allowed = parseAllowedPincodes(allowedPincodes);
  return allowed.length === 0 || allowed.includes(String(candidate ?? "").trim());
}
