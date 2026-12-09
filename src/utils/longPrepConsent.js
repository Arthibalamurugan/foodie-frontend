export const LONG_PREP_CONSENT_THRESHOLD_MINUTES = 40;
export const LONG_PREP_CONSENT_RULE_VERSION = 1;

export function requiresLongPrepConsent(preparationMinutes) {
  const minutes = Number(preparationMinutes);
  return Number.isFinite(minutes) && minutes >= LONG_PREP_CONSENT_THRESHOLD_MINUTES;
}

export function createLongPrepConsent(preparationMinutes) {
  return {
    accepted: true,
    preparationTimeMinutes: Number(preparationMinutes),
    ruleVersion: LONG_PREP_CONSENT_RULE_VERSION,
  };
}
