import { createCartItem, createComboCartItem, addCartItem } from "./cart.js";

function matchingOption(options, id, name) {
  if (id !== null && id !== undefined) {
    const match = options.find((option) => Number(option.id) === Number(id));
    if (match) return match;
  }
  if (name) return options.find((option) => option.name?.toLowerCase() === name.toLowerCase()) || null;
  return null;
}

export function rebuildOrderCart(orderItems = [], foods = [], combos = [], foodDetails = new Map()) {
  const foodsById = new Map(foods.map((food) => [Number(food.id), food]));
  const combosById = new Map(combos.map((combo) => [Number(combo.id), combo]));
  const rebuiltItems = [];
  const skipped = [];

  for (const orderItem of orderItems) {
    const quantity = Number(orderItem.quantity);
    const isCombo = orderItem.type === "combo" || orderItem.item_type === "combo";
    const name = orderItem.food_name_snapshot || orderItem.name || "Unnamed item";
    if (!Number.isSafeInteger(quantity) || quantity < 1) {
      skipped.push(`${name} (invalid quantity)`);
      continue;
    }

    if (isCombo) {
      const combo = combosById.get(Number(orderItem.combo_id ?? orderItem.comboId));
      if (!combo) {
        skipped.push(name);
        continue;
      }
      const item = createComboCartItem(combo, quantity);
      if (item) rebuiltItems.push(item);
      else skipped.push(name);
      continue;
    }

    const food = foodsById.get(Number(orderItem.food_id ?? orderItem.foodId));
    if (!food) {
      skipped.push(name);
      continue;
    }

    const details = foodDetails.get(Number(food.id)) || food;
    let variant = null;
    if (orderItem.variant_id_snapshot || orderItem.variant_name_snapshot) {
      variant = matchingOption(details.variants || [], orderItem.variant_id_snapshot, orderItem.variant_name_snapshot);
      if (!variant) skipped.push(`${name} (variant: ${orderItem.variant_name_snapshot || "previous selection"})`);
    }
    const addons = [];
    for (const previousAddon of orderItem.addons || []) {
      const addon = matchingOption(details.addons || [], previousAddon.id, previousAddon.name);
      if (addon) addons.push(addon);
      else skipped.push(`${name} (add-on: ${previousAddon.name || "previous selection"})`);
    }

    const item = createCartItem(food, { variant, addons }, quantity);
    if (item) rebuiltItems.push(item);
    else skipped.push(name);
  }

  const addedCount = rebuiltItems.reduce((count, item) => count + item.quantity, 0);
  const mergedCart = rebuiltItems.reduce((current, item) => addCartItem(current, item), []);
  return { items: rebuiltItems, mergedCart, addedCount, skipped };
}
