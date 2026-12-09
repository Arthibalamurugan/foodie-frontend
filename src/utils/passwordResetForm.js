export function isValidResetEmail(value) {
  return typeof value === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function isValidCustomerResetPassword(value) {
  return typeof value === "string" && value.length >= 8;
}

export function resetPasswordsMatch(password, confirmation) {
  return typeof password === "string" && password === confirmation;
}

export function cooldownRemainingSeconds(deadline, now) {
  if (!Number.isFinite(deadline) || !Number.isFinite(now) || deadline <= now) return 0;
  return Math.ceil((deadline - now) / 1000);
}

export function customerPasswordHint(value) {
  return isValidCustomerResetPassword(value)
    ? "Meets Foodie's minimum of 8 characters."
    : "Use at least 8 characters.";
}
