function isEnabled(option) {
  return option?.is_active === true || option?.is_active === 1 || option?.is_active === "1";
}

export function getEnabledFoodOptions(food) {
  return {
    variants: Array.isArray(food?.variants) ? food.variants.filter(isEnabled) : [],
    addons: Array.isArray(food?.addons) ? food.addons.filter(isEnabled) : [],
  };
}

export function hasFoodOptions(food) {
  if (Number(food?.has_variants) === 1 || Number(food?.has_addons) === 1) return true;
  const options = getEnabledFoodOptions(food);
  return options.variants.length > 0 || options.addons.length > 0;
}

export function createFoodCustomization(food) {
  return {
    food,
    ...getEnabledFoodOptions(food),
    selectedVariantId: "",
    selectedAddonIds: [],
    message: "",
  };
}

export function foodCustomizationReducer(state, action) {
  if (action.type === "open") return createFoodCustomization(action.food);
  if (action.type === "cancel") return null;
  if (!state) return state;

  if (action.type === "select-variant") {
    const variantId = String(action.variantId);
    if (!state.variants.some((variant) => String(variant.id) === variantId)) return state;
    return { ...state, selectedVariantId: variantId, message: "" };
  }
  if (action.type === "toggle-addon") {
    const addonId = String(action.addonId);
    if (!state.addons.some((addon) => String(addon.id) === addonId)) return state;
    const selected = state.selectedAddonIds.includes(addonId);
    return {
      ...state,
      selectedAddonIds: selected
        ? state.selectedAddonIds.filter((id) => id !== addonId)
        : [...state.selectedAddonIds, addonId],
      message: "",
    };
  }
  if (action.type === "message") return { ...state, message: action.message };
  return state;
}

export function getFoodCustomizationPreview(customization) {
  if (!customization) return { basePrice: 0, addonsTotal: 0, total: 0 };
  const selectedVariant = customization.variants.find(
    (variant) => String(variant.id) === customization.selectedVariantId,
  );
  const basePrice = Number(selectedVariant?.price ?? customization.food.price);
  const addonsTotal = customization.addons
    .filter((addon) => customization.selectedAddonIds.includes(String(addon.id)))
    .reduce((total, addon) => total + Number(addon.price), 0);
  if (customization.variants.length && !selectedVariant) {
    return { basePrice: null, addonsTotal, total: null };
  }
  return { basePrice, addonsTotal, total: basePrice + addonsTotal };
}

export function validateFoodCustomization(customization) {
  if (!customization) return "Choose a food item to customize.";
  if (customization.variants.length && !customization.selectedVariantId) {
    return "Choose a variant before continuing.";
  }
  if (
    customization.selectedVariantId
    && !customization.variants.some((variant) => String(variant.id) === customization.selectedVariantId)
  ) {
    return "That variant is no longer available. Choose another option.";
  }
  if (
    customization.selectedAddonIds.some(
      (id) => !customization.addons.some((addon) => String(addon.id) === id),
    )
  ) {
    return "One or more selected add-ons are no longer available. Update your selection.";
  }
  return "";
}
