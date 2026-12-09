export function observePendingOrderIds(pendingIds, knownIds = new Set(), initialized = false) {
  const currentIds = new Set((pendingIds || []).map(String));
  return {
    knownIds: currentIds,
    newlyArrived: initialized ? [...currentIds].filter((id) => !knownIds.has(id)) : [],
  };
}

export function readOrderSoundMuted(storage = globalThis.localStorage) {
  try { return storage?.getItem("foodie-admin-order-sound-muted") === "true"; } catch { return false; }
}

export function writeOrderSoundMuted(muted, storage = globalThis.localStorage) {
  try { storage?.setItem("foodie-admin-order-sound-muted", String(Boolean(muted))); } catch { /* Audio remains usable for this tab. */ }
}

export function orderAlertTitle(originalTitle, alertCount) {
  return alertCount > 0 ? `(${alertCount}) New orders · Foodie Admin` : originalTitle;
}
