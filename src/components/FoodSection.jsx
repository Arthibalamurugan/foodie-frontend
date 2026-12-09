import { useState, useEffect, useCallback, useReducer, useRef } from "react";
import { FaStar, FaPlus, FaSearch } from "react-icons/fa";
import { formatPrice } from "../utils/format";
import { getCloudinaryImageUrl } from "../utils/cloudinaryImage.js";
import {
  foodCustomizationReducer,
  getEnabledFoodOptions,
  getFoodCustomizationPreview,
  hasFoodOptions,
  validateFoodCustomization,
} from "../utils/foodCustomization.js";
import FoodReviewsModal from "./FoodReviewsModal.jsx";
import Modal from "./ui/Modal.jsx";
import { IconButton, Skeleton } from "./ui/UIComponents.jsx";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

function FoodSection({ addToCart }) {
  const [foods, setFoods] = useState([]);
  const [menuSettings, setMenuSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reviewsFood, setReviewsFood] = useState(null);
  const [customization, dispatchCustomization] = useReducer(foodCustomizationReducer, null);
  const [optionsLoadingFoodId, setOptionsLoadingFoodId] = useState(null);
  const [customizationLoadError, setCustomizationLoadError] = useState("");
  const customizationCloseRef = useRef(null);
  const optionsRequestActive = useRef(false);

  const [selectedCategory, setSelectedCategory] = useState("All");
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState("");
  const customizationFoodId = customization?.food.id ?? null;

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearchTerm(searchTerm), 300);
    return () => window.clearTimeout(timer);
  }, [searchTerm]);

  const fetchFoods = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const response = await fetch(`${API_URL}/api/foods`, { cache: "no-store" });
      if (!response.ok) throw new Error("Failed to fetch foods");
      const result = await response.json();
      setFoods(result.data || []);
    } catch (err) {
      console.error("Food fetching error:", err.message);
      setError("Unable to load foods. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(fetchFoods);
    window.addEventListener("foodie:reviews-updated", fetchFoods);
    return () => window.removeEventListener("foodie:reviews-updated", fetchFoods);
  }, [fetchFoods]);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${API_URL}/api/homepage-content`, { signal: controller.signal, cache: "no-store" })
      .then((response) => response.ok ? response.json() : Promise.reject(new Error("Could not load menu settings")))
      .then((result) => {
        const item = (result.data || []).find((entry) => entry.content_key === "menu-page");
        if (!item) return;
        let details = item.content_json || {};
        if (typeof details === "string") { try { details = JSON.parse(details); } catch { details = {}; } }
        if (Array.isArray(details.categories)) setMenuSettings({ categories: details.categories, featured_food_ids: Array.isArray(details.featured_food_ids) ? details.featured_food_ids.map(Number) : [] });
      })
      .catch((requestError) => { if (requestError.name !== "AbortError") console.warn("Menu settings unavailable:", requestError.message); });
    return () => controller.abort();
  }, []);

  useEffect(() => { setSelectedCategory("All"); }, [menuSettings]);

  useEffect(() => {
    if (customizationFoodId === null) return undefined;
    const previouslyFocused = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    customizationCloseRef.current?.focus();

    const onKeyDown = (event) => {
      if (event.key === "Escape") dispatchCustomization({ type: "cancel" });
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
      previouslyFocused?.focus?.();
    };
  }, [customizationFoodId]);

  async function addFoodFromMenu(food) {
    if (optionsRequestActive.current) return;
    if (!hasFoodOptions(food)) {
      if (!addToCart(food)) setCustomizationLoadError("This food could not be added to your cart. Please refresh the menu and try again.");
      return;
    }

    optionsRequestActive.current = true;
    setOptionsLoadingFoodId(String(food.id));
    setCustomizationLoadError("");
    try {
      const response = await fetch(`${API_URL}/api/foods/${food.id}`, { cache: "no-store" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message || "Unable to load food options. Please try again.");
      const options = getEnabledFoodOptions(result.data);
      if (!options.variants.length && !options.addons.length) {
        if (!addToCart(food)) setCustomizationLoadError("This food could not be added to your cart. Please refresh the menu and try again.");
        return;
      }
      dispatchCustomization({ type: "open", food: { ...result.data, menuFood: food } });
    } catch (requestError) {
      setCustomizationLoadError(requestError.message || "Unable to load food options. Please try again.");
    } finally {
      optionsRequestActive.current = false;
      setOptionsLoadingFoodId(null);
    }
  }

  function continueCustomization() {
    const validationMessage = validateFoodCustomization(customization);
    if (validationMessage) {
      dispatchCustomization({ type: "message", message: validationMessage });
      return;
    }
    const selectedVariant = customization.variants.find(
      (variant) => String(variant.id) === customization.selectedVariantId,
    ) || null;
    const selectedAddons = customization.addons.filter(
      (addon) => customization.selectedAddonIds.includes(String(addon.id)),
    );
    const food = customization.food.menuFood || customization.food;
    if (!addToCart(food, { variant: selectedVariant, addons: selectedAddons })) {
      dispatchCustomization({
        type: "message",
        message: "This selection could not be added. Please close this dialog, refresh the menu, and try again.",
      });
      return;
    }
    dispatchCustomization({ type: "cancel" });
  }

  // Generate categories from API data
  const availableCategories = [...new Set(foods.map((food) => food.category).filter(Boolean))];
  const visibleCategories = menuSettings
    ? menuSettings.categories.filter((category) => availableCategories.includes(category))
    : availableCategories;
  const categories = ["All", ...visibleCategories];
  const menuFoods = menuSettings
    ? foods.filter((food) => visibleCategories.includes(food.category))
    : foods;
  const featuredFoodIds = menuSettings?.featured_food_ids || [];
  const orderedFoods = [...menuFoods].sort((first, second) => {
    const firstOrder = featuredFoodIds.indexOf(Number(first.id));
    const secondOrder = featuredFoodIds.indexOf(Number(second.id));
    if (firstOrder < 0 && secondOrder < 0) return 0;
    if (firstOrder < 0) return 1;
    if (secondOrder < 0) return -1;
    return firstOrder - secondOrder;
  });

  const query = debouncedSearchTerm.trim().toLowerCase();

  const filteredFoods = orderedFoods.filter(
    (food) =>
      (selectedCategory === "All" ||
        food.category === selectedCategory) &&
      food.name.toLowerCase().includes(query)
  );
  const customizationPreview = getFoodCustomizationPreview(customization);

  function showAll() {
    setSelectedCategory("All");
    setSearchTerm("");
  }

  return (
    <section className="food-section" id="menu">
      <div className="section-heading">
        <div>
          <span className="section-label">OUR MENU</span>
          <h2>
            Popular <span>Foods</span>
          </h2>
        </div>

        <button className="view-btn" onClick={showAll}>
          View all
        </button>
      </div>

      <div className="menu-sticky-bar">
        <div className="food-search">
          <FaSearch aria-hidden="true" />

          <input
            id="food-search"
            type="search"
            placeholder="Search your favorite food..."
            aria-label="Search foods"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        <div
          className="category-list"
          role="group"
          aria-label="Filter by category"
        >
          {categories.map((category) => (
            <button
              key={category}
              className="category-btn"
              aria-pressed={selectedCategory === category}
              onClick={() => setSelectedCategory(category)}
            >
              {category}
            </button>
          ))}
        </div>
      </div>
      {customizationLoadError && <p className="food-customization-load-error" role="alert">{customizationLoadError}</p>}
      {/* Loading state */}
      {loading && (
        <div className="food-skeleton-grid" role="status" aria-label="Loading foods">
          {Array.from({ length: 6 }, (_, index) => <article className="food-card food-card-skeleton" key={index}>
            <Skeleton variant="image" />
            <div className="food-info"><Skeleton variant="text" /><Skeleton variant="text" /><Skeleton variant="text" /></div>
          </article>)}
        </div>
      )}

      {/* Error state */}
      {error && !loading && (
        <p className="no-foods" role="alert">
          {error}
        </p>
      )}

      {/* Food cards */}
      {!loading && !error && (
        <>
          <div className="food-grid">
            {filteredFoods.map((food, index) => {
              const unavailable = food.is_available === false || food.is_available === 0 || food.is_available === "0";
              return (
              <article
                className={`food-card${unavailable ? " unavailable" : ""}`}
                key={food.id}
                style={{ animationDelay: `${index * 0.08}s` }}
              >
                <div className="food-image">
                  <img
                    src={getCloudinaryImageUrl(food.image)}
                    alt={food.name}
                    loading="lazy"
                    width="400"
                    height="220"
                    onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = "/food-placeholder.svg"; }}
                  />
                  {unavailable && <span className="food-sold-out-overlay">Sold out</span>}

                  <button
                    type="button"
                    className={`rating food-rating${Number(food.review_count) > 0 ? " has-reviews" : " no-reviews"}`}
                    aria-label={Number(food.review_count) > 0 ? `Read ${food.review_count} reviews for ${food.name}, rated ${Number(food.average_rating).toFixed(1)} out of 5` : `Read reviews for ${food.name}. No reviews yet.`}
                    onClick={() => setReviewsFood(food)}
                  >
                    {Number(food.review_count) > 0 ? <><FaStar aria-hidden="true" /><span>{Number(food.average_rating).toFixed(1)}</span><small>{food.review_count} {Number(food.review_count) === 1 ? "review" : "reviews"}</small></> : <span>No reviews yet</span>}
                  </button>
                </div>

                <div className="food-info">
                  <p className="food-category">{food.category}</p>
                  <h3>{food.name}</h3>
                  {typeof food.description === "string" && food.description.trim() && (
                    <p className="food-description">{food.description.trim()}</p>
                  )}

                  <div className="food-bottom">
                    <span className="food-price">
                      {formatPrice(food.price)}
                    </span>

                    {hasFoodOptions(food) ? (
                      <button
                        type="button"
                        className="food-customize-btn"
                        onClick={() => void addFoodFromMenu(food)}
                        disabled={unavailable || Boolean(optionsLoadingFoodId)}
                        aria-busy={optionsLoadingFoodId === String(food.id)}
                        aria-label={unavailable ? `${food.name} sold out` : optionsLoadingFoodId === String(food.id) ? `Loading options for ${food.name}` : `Choose options for ${food.name}`}
                      >
                        {unavailable ? "Sold out" : optionsLoadingFoodId === String(food.id) ? "Loading…" : "Choose options"}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="add-btn"
                        onClick={() => void addFoodFromMenu(food)}
                        disabled={unavailable || Boolean(optionsLoadingFoodId)}
                        aria-busy={optionsLoadingFoodId === String(food.id)}
                        aria-label={unavailable ? `${food.name} sold out` : `Add ${food.name} to cart`}
                      >
                        <FaPlus aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );})}
          </div>

          {filteredFoods.length === 0 && (
            <p className="no-foods" role="status">
              No foods match your search.{" "}
              <button onClick={showAll}>Clear filters</button>
            </p>
          )}
        </>
      )}
      {customization && <Modal
        open
        titleId="food-customization-title"
        onClose={() => dispatchCustomization({ type: "cancel" })}
        backdropClassName="food-customization-backdrop"
        className="food-customization-dialog"
        initialFocusRef={customizationCloseRef}
      >
          <header className="food-customization-heading">
            <div><span className="section-label">CUSTOMIZE YOUR ORDER</span><h2 id="food-customization-title">{customization.food.name}</h2><p>Choose your options and review the estimated item price.</p></div>
            <IconButton ref={customizationCloseRef} className="food-customization-close" onClick={() => dispatchCustomization({ type: "cancel" })} label="Close customization">×</IconButton>
          </header>
          <div className="food-customization-options">
            {customization.variants.length > 0 && <fieldset className="food-customization-group">
              <legend>Choose a variant <span>Required</span></legend>
              <label className="visually-hidden" htmlFor={`food-variant-${customization.food.id}`}>Choose a variant</label>
              <select
                id={`food-variant-${customization.food.id}`}
                className="food-customization-variant-select"
                required
                value={customization.selectedVariantId}
                onChange={(event) => dispatchCustomization({ type: "select-variant", variantId: event.target.value })}
              >
                <option value="" disabled>Select a variant</option>
                {customization.variants.map((variant) => (
                  <option value={variant.id} key={variant.id}>{variant.name} — {formatPrice(Number(variant.price))}</option>
                ))}
              </select>
            </fieldset>}
            {customization.addons.length > 0 && <fieldset className="food-customization-group">
              <legend>Add-ons <small>Optional</small></legend>
              {customization.addons.map((addon) => {
                const id = `food-addon-${customization.food.id}-${addon.id}`;
                const selected = customization.selectedAddonIds.includes(String(addon.id));
                return <label className={`food-customization-option${selected ? " selected" : ""}`} htmlFor={id} key={addon.id}>
                  <input id={id} type="checkbox" checked={selected} onChange={() => dispatchCustomization({ type: "toggle-addon", addonId: addon.id })} />
                  <span>{addon.name}</span><strong>+ {formatPrice(Number(addon.price))}</strong>
                </label>;
              })}
            </fieldset>}
          </div>
          <div className="food-customization-price">
            <div><span>Food price</span><strong>{customizationPreview.basePrice === null ? "Select a variant" : formatPrice(customizationPreview.basePrice)}</strong></div>
            <div><span>Selected add-ons</span><strong>{formatPrice(customizationPreview.addonsTotal)}</strong></div>
            <div className="food-customization-total"><span>Estimated item price</span><strong>{customizationPreview.total === null ? "Select a variant" : formatPrice(customizationPreview.total)}</strong></div>
          </div>
          {customization.message && <p className="food-customization-message" role="alert">{customization.message}</p>}
          <div className="food-customization-actions">
            <button type="button" className="food-customization-cancel" onClick={() => dispatchCustomization({ type: "cancel" })}>Cancel</button>
            <button type="button" className="food-customization-continue" onClick={continueCustomization}>
              {!customization.variants.length && customization.selectedAddonIds.length === 0 ? "Add base food to cart" : "Continue"}
            </button>
          </div>
      </Modal>}
      {reviewsFood && <FoodReviewsModal key={reviewsFood.id} food={{ ...reviewsFood, onClose: () => setReviewsFood(null) }} />}
    </section>
  );
}

export default FoodSection;
