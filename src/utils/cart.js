function toPositiveId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function toPrice(value) {
  const price = Number(value);
  return Number.isFinite(price) && price >= 0 ? price : null;
}

function roundMoney(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function makeCartItemId(foodId, selectedVariant, selectedAddons) {
  const variantId = selectedVariant ? selectedVariant.id : "base";
  const addonIds = selectedAddons.map((addon) => addon.id).sort((first, second) => first - second);
  return `food:${foodId}|variant:${variantId}|addons:${addonIds.join(",")}`;
}

function normalizeOption(option) {
  if (!option || typeof option !== "object") return null;
  const id = toPositiveId(option.id);
  const price = toPrice(option.price);
  const name = typeof option.name === "string" ? option.name.trim() : "";
  if (!id || price === null || !name) return null;
  return { id, name, price };
}

export function normalizeCartItem(item) {
  if (!item || typeof item !== "object" || Array.isArray(item)) return null;
  if (item.type === "combo" || item.comboId !== undefined) return createComboCartItem(item, Number(item.quantity));
  const foodId = toPositiveId(item.foodId ?? item.id);
  const quantity = Number(item.quantity);
  const name = typeof item.name === "string" ? item.name.trim() : "";
  const basePrice = toPrice(item.basePrice ?? item.price);
  if (!foodId || !Number.isSafeInteger(quantity) || quantity < 1 || !name || basePrice === null) return null;

  let selectedVariant = null;
  if (item.selectedVariant != null) {
    selectedVariant = normalizeOption(item.selectedVariant);
    if (!selectedVariant) return null;
  }

  const rawAddons = item.selectedAddons ?? [];
  if (!Array.isArray(rawAddons)) return null;
  const selectedAddons = [];
  const seenAddonIds = new Set();
  for (const rawAddon of rawAddons) {
    const addon = normalizeOption(rawAddon);
    if (!addon) return null;
    if (seenAddonIds.has(addon.id)) return null;
    seenAddonIds.add(addon.id);
    selectedAddons.push(addon);
  }
  selectedAddons.sort((first, second) => first.id - second.id);

  const price = roundMoney(
    (selectedVariant ? selectedVariant.price : basePrice)
    + selectedAddons.reduce((total, addon) => total + addon.price, 0),
  );
  return {
    id: foodId,
    foodId,
    cartItemId: makeCartItemId(foodId, selectedVariant, selectedAddons),
    name,
    category: typeof item.category === "string" ? item.category : "",
    image: typeof item.image === "string" ? item.image : "",
    basePrice,
    price,
    quantity,
    selectedVariant,
    selectedAddonIds: selectedAddons.map((addon) => addon.id),
    selectedAddons,
  };
}

export function createCartItem(food, customization = null, quantity = 1) {
  if (!food || typeof food !== "object") return null;
  const selectedVariant = customization?.variant ?? null;
  const selectedAddons = customization?.addons ?? [];
  return normalizeCartItem({
    id: food.id ?? food.foodId,
    name: food.name,
    category: food.category,
    image: food.image,
    price: food.price,
    quantity,
    selectedVariant,
    selectedAddons,
  });
}

export function createComboCartItem(combo, quantity = 1) {
  if (!combo || typeof combo !== "object") return null;
  const id = toPositiveId(combo.id);
  const price = toPrice(combo.price);
  const name = typeof combo.name === "string" ? combo.name.trim() : "";
  if (!id || price === null || !name || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 99) return null;
  return {
    id,
    comboId: id,
    type: "combo",
    cartItemId: `combo:${id}`,
    name,
    description: typeof combo.description === "string" ? combo.description : "",
    image: typeof combo.image === "string" ? combo.image : "",
    items: Array.isArray(combo.items) ? combo.items.map((item) => ({ ...item })) : [],
    price,
    quantity,
    selectedAddons: [],
    selectedVariant: null,
  };
}

export function normalizeCart(items) {
  if (!Array.isArray(items)) return [];
  const normalized = [];
  const itemIndex = new Map();
  for (const rawItem of items) {
    const item = normalizeCartItem(rawItem);
    if (!item) continue;
    const existingIndex = itemIndex.get(item.cartItemId);
    if (existingIndex === undefined) {
      itemIndex.set(item.cartItemId, normalized.length);
      normalized.push(item);
    } else {
      normalized[existingIndex] = {
        ...normalized[existingIndex],
        quantity: normalized[existingIndex].quantity + item.quantity,
      };
    }
  }
  return normalized;
}

export function parseCartStorage(serializedCart) {
  try {
    return normalizeCart(JSON.parse(serializedCart));
  } catch {
    return [];
  }
}

export function addCartItem(cart, rawItem) {
  const currentCart = normalizeCart(cart);
  const item = normalizeCartItem(rawItem);
  if (!item) return currentCart;
  const existingIndex = currentCart.findIndex((entry) => entry.cartItemId === item.cartItemId);
  if (existingIndex === -1) return [...currentCart, item];
  if (item.type === "combo" && currentCart[existingIndex].quantity + item.quantity > 99) return currentCart;
  return currentCart.map((entry, index) => index === existingIndex
    ? { ...entry, quantity: entry.quantity + item.quantity }
    : entry);
}

export function changeCartItemQuantity(cart, cartItemId, delta) {
  if (!Number.isInteger(delta) || delta === 0) return cart;
  if (cart.some((item) => item.cartItemId === cartItemId && item.type === "combo" && item.quantity + delta > 99)) return cart;
  return cart
    .map((item) => item.cartItemId === cartItemId
      ? { ...item, quantity: item.quantity + delta }
      : item)
    .filter((item) => item.quantity > 0);
}

export function removeCartItem(cart, cartItemId) {
  return cart.filter((item) => item.cartItemId !== cartItemId);
}

export function getCartSubtotal(cart) {
  return roundMoney(cart.reduce((total, item) => total + item.price * item.quantity, 0));
}

export function isCustomizedCartItem(item) {
  return Boolean(item?.selectedVariant || item?.selectedAddons?.length);
}

export function hasCustomizedCartItems(cart) {
  return cart.some(isCustomizedCartItem);
}

export function createOrderItemPayload(item, cookingInstructions = "") {
  if (item?.type === "combo") return { comboId: item.comboId ?? item.id, quantity: item.quantity, expectedPrice: item.price };
  const payload = {
    foodId: item.foodId ?? item.id,
    quantity: item.quantity,
  };
  if (typeof cookingInstructions === "string" && cookingInstructions.trim()) {
    payload.cookingInstructions = cookingInstructions.trim();
  }
  if (isCustomizedCartItem(item)) {
    payload.customization = {
      variantId: item.selectedVariant?.id ?? null,
      addonIds: item.selectedAddons.map((addon) => addon.id),
    };
  }
  return payload;
}

export function compareCartWithAvailableFoods(cart, availableFoods, optionDetails = new Map()) {
  const foodsById = new Map((availableFoods || []).map((food) => [Number(food.id), food]));
  const issues = [];

  for (const item of normalizeCart(cart)) {
    if (item.type === "combo") continue;
    const food = foodsById.get(Number(item.foodId));
    if (!food) {
      issues.push({ cartItemId: item.cartItemId, name: item.name, type: "unavailable", message: `${item.name} is currently unavailable and cannot be ordered.` });
      continue;
    }

    let currentPrice = roundMoney(Number(food.price));
    if (item.selectedVariant || item.selectedAddons?.length) {
      const details = optionDetails.get(Number(item.foodId));
      if (!details) {
        if (roundMoney(Number(item.basePrice)) !== currentPrice) {
          issues.push({
            cartItemId: item.cartItemId,
            name: item.name,
            type: "changed",
            previousPrice: roundMoney(Number(item.basePrice)),
            currentPrice,
            message: `${item.name} base price changed from ${roundMoney(Number(item.basePrice)).toFixed(2)} to ${currentPrice.toFixed(2)}.`,
          });
        }
        continue;
      }

      if (item.selectedVariant) {
        const variant = (details.variants || []).find((entry) => Number(entry.id) === Number(item.selectedVariant.id) && (entry.is_active !== false));
        if (!variant) {
          issues.push({ cartItemId: item.cartItemId, name: item.name, type: "unavailable", message: `${item.name} (${item.selectedVariant.name}) is no longer available.` });
          continue;
        }
        currentPrice = roundMoney(Number(variant.price));
      }

      for (const selectedAddon of item.selectedAddons || []) {
        const addon = (details.addons || []).find((entry) => Number(entry.id) === Number(selectedAddon.id) && (entry.is_active !== false));
        if (!addon) {
          issues.push({ cartItemId: item.cartItemId, name: item.name, type: "unavailable", message: `An add-on on ${item.name} is no longer available.` });
          continue;
        }
        currentPrice = roundMoney(currentPrice + Number(addon.price));
      }
    }

    if (!Number.isFinite(currentPrice)) continue;
    if (roundMoney(Number(item.price)) !== currentPrice) {
      issues.push({
        cartItemId: item.cartItemId,
        name: item.name,
        type: "changed",
        previousPrice: roundMoney(Number(item.price)),
        currentPrice,
        message: `${item.name} changed from ${roundMoney(Number(item.price)).toFixed(2)} to ${currentPrice.toFixed(2)}.`,
      });
    }
  }

  return issues;
}

const CART_REVALIDATION_CACHE_MS = 30_000;
const cartFoodsCache = new Map();
const cartCombosCache = new Map();

export async function revalidateCartWithApi(cart, apiUrl = "http://localhost:5000", fetchImpl = globalThis.fetch, options = {}) {
  const force = options?.force === true;
  const normalized = normalizeCart(cart);
  const hasCombos = normalized.some((item) => item.type === "combo");
  const now = Date.now();
  const foodsCacheKey = `${apiUrl}|foods`;
  const combosCacheKey = `${apiUrl}|combos`;
  const cachedFoods = cartFoodsCache.get(foodsCacheKey);
  let catalog = [];
  let combosById = new Map();

  if (!force && cachedFoods && now - cachedFoods.createdAt < CART_REVALIDATION_CACHE_MS) {
    catalog = cachedFoods.catalog;
  } else {
    const response = await fetchImpl(`${apiUrl}/api/foods`, { cache: "no-store" });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.message || "Could not verify cart items.");
    catalog = result.data || [];
    cartFoodsCache.set(foodsCacheKey, { createdAt: now, catalog });
  }

  if (hasCombos) {
    const cachedCombos = cartCombosCache.get(combosCacheKey);
    if (!force && cachedCombos && now - cachedCombos.createdAt < CART_REVALIDATION_CACHE_MS) {
      combosById = new Map(cachedCombos.combosById);
    } else {
    const comboResponse = await fetchImpl(`${apiUrl}/api/combos`, { cache: "no-store" });
    const comboResult = await comboResponse.json().catch(() => ({}));
    if (comboResponse.ok) {
      for (const combo of comboResult.data || []) combosById.set(Number(combo.id), combo);
    }
      cartCombosCache.set(combosCacheKey, { createdAt: now, combosById: [...combosById] });
    }
  }

  const issues = compareCartWithAvailableFoods(normalized, catalog, new Map());
  for (const item of normalized) {
    if (item.type !== "combo") continue;
    const combo = combosById.get(Number(item.comboId));
    if (!combo) {
      issues.push({ cartItemId: item.cartItemId, name: item.name, type: "unavailable", message: `${item.name} is currently unavailable and cannot be ordered.` });
      continue;
    }
    const currentPrice = roundMoney(Number(combo.price));
    if (roundMoney(Number(item.price)) !== currentPrice) {
      issues.push({
        cartItemId: item.cartItemId,
        name: item.name,
        type: "changed",
        previousPrice: roundMoney(Number(item.price)),
        currentPrice,
        message: `${item.name} changed from ${roundMoney(Number(item.price)).toFixed(2)} to ${currentPrice.toFixed(2)}.`,
      });
    }
  }
  return issues;
}

export function acceptCartPrice(cart, cartItemId, issue) {
  if (issue?.type !== "changed") return normalizeCart(cart);
  return normalizeCart(cart).map((item) => item.cartItemId === cartItemId
    ? { ...item, price: issue.currentPrice, basePrice: item.selectedVariant ? item.basePrice : issue.currentPrice }
    : item);
}
