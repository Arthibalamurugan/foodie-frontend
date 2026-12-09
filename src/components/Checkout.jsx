import { useCallback, useEffect, useRef, useState, lazy, Suspense } from "react";
import { formatPrice } from "../utils/format";
import { createLongPrepConsent, requiresLongPrepConsent } from "../utils/longPrepConsent.js";
import { createOrderItemPayload, getCartSubtotal, hasCustomizedCartItems } from "../utils/cart.js";
import { useAuth } from "../context/AuthContext.jsx";
import AuthPage from "./AuthPage.jsx";
import { LazyChunkBoundary, LazyChunkSkeleton } from "./LazyChunkBoundary.jsx";
import { isPincodeAllowed } from "../utils/allowedPincodes.js";
import { getCheckoutCartSignature, getCheckoutCountdownInvalidationSignature } from "../utils/checkoutValidation.js";
import { canProceed, getCheckoutAddressErrors, getCheckoutStepError } from "../utils/checkoutSteps.js";
import Modal from "./ui/Modal.jsx";
import { IconButton } from "./ui/UIComponents.jsx";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";
const DEFAULT_CONFIG = { delivery_fee: 40, platform_fee: 5, tax_percent: 5, prep_time_minutes: 25, restaurant_open: false, pause_orders: false, min_order_amount: 0, opening_hours: {}, allowed_pincodes: [], delivery_radius_km: 0, restaurant_status: "Loading" };
const TIPS = [0, 20, 30, 50];
const COUNTDOWN_SECONDS = 7;
const LocationPicker = lazy(() => import("./LocationPicker.jsx"));
const isNonVeg = (item) => /chicken|pepperoni|meat|fish|prawn/i.test(item.name);

function distanceKm(first, second) {
  const radians = (value) => value * Math.PI / 180;
  const latitude = radians(second.latitude - first.latitude);
  const longitude = radians(second.longitude - first.longitude);
  const a = Math.sin(latitude / 2) ** 2 + Math.cos(radians(first.latitude)) * Math.cos(radians(second.latitude)) * Math.sin(longitude / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function createIdempotencyKey() {
  return globalThis.crypto?.randomUUID?.() || `order-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function Checkout({ cart, goBack, onOrderPlaced, changeQuantity, cartValidationIssues = [], cartValidationLoading = false, cartValidationError = "", revalidateCart }) {
  const { token, isAuthenticated, user } = useAuth();
  const [currentStep, setCurrentStep] = useState(1);
  const [placedOrder, setPlacedOrder] = useState(null);
  const [coupon, setCoupon] = useState(null);
  const [instructions, setInstructions] = useState([]);
  const [instructionNote, setInstructionNote] = useState("");
  const [tip, setTip] = useState(0);
  const [deliveryOption, setDeliveryOption] = useState("standard");
  const [walletEnabled, setWalletEnabled] = useState(false);
  const [billExpanded, setBillExpanded] = useState(true);
  const [modal, setModal] = useState("");
  const [recipient, setRecipient] = useState({ name: "", phone: "" });
  const [savedRecipient, setSavedRecipient] = useState(null);
  const [deliveryDetails, setDeliveryDetails] = useState({ customerName: user?.name || "", phone: "", address: "", city: "", pincode: "" });
  const [itemNote, setItemNote] = useState("");
  const [itemInstructions, setItemInstructions] = useState({});
  const [noCutlery, setNoCutlery] = useState(false);
  const [paymentMethod] = useState("Cash on delivery");
  const [secondsLeft, setSecondsLeft] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [orderDraft, setOrderDraft] = useState(null);
  const [idempotencyKey] = useState(createIdempotencyKey);
  const [showAuth, setShowAuth] = useState(false);
  const [orderError, setOrderError] = useState("");
  const [showLocationPicker, setShowLocationPicker] = useState(false);
  const [appConfig, setAppConfig] = useState(DEFAULT_CONFIG);
  const [configError, setConfigError] = useState("");
  const [deliveryLocation, setDeliveryLocation] = useState(null);
  const [couponCode, setCouponCode] = useState("");
  const [couponError, setCouponError] = useState("");
  const [couponLoading, setCouponLoading] = useState(false);
  const [longPrepConsentOpen, setLongPrepConsentOpen] = useState(false);
  const [consentDraft, setConsentDraft] = useState(null);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [consentNotice, setConsentNotice] = useState("");
  const touchedDeliveryFields = useRef(new Set());
  const submitInProgress = useRef(false);
  const consentDialogRef = useRef(null);
  const consentAcceptRef = useRef(null);
  const orderErrorRef = useRef(null);
  const stepHeadingRef = useRef(null);
  const previousStepRef = useRef(currentStep);
  const cartSignature = getCheckoutCartSignature(cart);
  const countdownSignatureFields = {
    cart,
    customerName: savedRecipient?.name || deliveryDetails.customerName,
    phone: savedRecipient?.phone || deliveryDetails.phone,
    address: deliveryDetails.address,
    city: deliveryDetails.city,
    pincode: deliveryDetails.pincode,
    deliveryOption,
    deliveryLocation,
    consentAccepted,
    couponCode: coupon?.code || "",
    deliveryInstructions: instructions,
    instructionNote,
    itemInstructions,
    noCutlery,
    tip,
  };
  const countdownSignature = getCheckoutCountdownInvalidationSignature(countdownSignatureFields);
  const countdownSignatureRef = useRef(countdownSignature);

  useEffect(() => {
    if (!secondsLeft) return;
    if (countdownSignatureRef.current !== countdownSignature) {
      countdownSignatureRef.current = countdownSignature;
      setSecondsLeft(null);
      setOrderDraft(null);
      setOrderError("Checkout details changed. Review your order and place it again.");
    }
  }, [countdownSignature, secondsLeft]);

  useEffect(() => {
    if (previousStepRef.current !== currentStep) stepHeadingRef.current?.focus();
    previousStepRef.current = currentStep;
  }, [currentStep]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    let requestSequence = 0;
    const refreshConfig = async () => {
      const requestId = ++requestSequence;
      try {
        const response = await fetch(`${API_URL}/api/config`, { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error("Could not load restaurant availability.");
        const result = await response.json();
        if (!active || requestId !== requestSequence) return;
        setAppConfig({ ...DEFAULT_CONFIG, ...result.config });
        setConfigError("");
      } catch (error) {
        if (!active || requestId !== requestSequence || error.name === "AbortError") return;
        setAppConfig((current) => ({ ...current, restaurant_open: false, restaurant_status: "Unavailable" }));
        setConfigError(error.message || "Could not verify restaurant availability.");
      }
    };
    void refreshConfig();
    const timer = window.setInterval(() => void refreshConfig(), 15_000);
    return () => { active = false; controller.abort(); window.clearInterval(timer); };
  }, []);

  useEffect(() => {
    if (orderError) orderErrorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [orderError]);

  useEffect(() => {
    if (!token) return undefined;
    const controller = new AbortController();
    fetch(`${API_URL}/api/orders/default-address`, { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal })
      .then(async (response) => {
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.message || "Could not load your saved delivery address.");
        if (result.address) setDeliveryDetails((current) => ({
          customerName: touchedDeliveryFields.current.has("customerName") ? current.customerName : result.address.customer_name || user?.name || "",
          phone: touchedDeliveryFields.current.has("phone") ? current.phone : result.address.phone || "",
          address: touchedDeliveryFields.current.has("address") ? current.address : result.address.address || "",
          city: touchedDeliveryFields.current.has("city") ? current.city : result.address.city || "",
          pincode: touchedDeliveryFields.current.has("pincode") ? current.pincode : result.address.pincode || "",
        }));
      })
      .catch((error) => { if (error.name !== "AbortError") console.warn("Saved delivery address unavailable:", error.message); });
    return () => controller.abort();
  }, [token, user?.name]);

  // Clear consent and countdown data when it no longer belongs to this cart/account.
  useEffect(() => {
    // eslint-disable-next-line react/set-state-in-effect
    setLongPrepConsentOpen(false);
    setConsentDraft(null);
    setConsentAccepted(false);
    setConsentNotice("");
    setOrderDraft(null);
    setSecondsLeft(null);
  }, [cartSignature, token]);

  function updateDeliveryDetail(field, value) {
    touchedDeliveryFields.current.add(field);
    setDeliveryDetails((current) => ({ ...current, [field]: value }));
  }

  useEffect(() => {
    if (!longPrepConsentOpen) return undefined;
    consentAcceptRef.current?.focus();
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (event.key !== "Tab") return;
      const buttons = consentDialogRef.current?.querySelectorAll("button:not(:disabled)");
      if (!buttons?.length) return;
      const first = buttons[0];
      const last = buttons[buttons.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [longPrepConsentOpen]);

  const subtotal = getCartSubtotal(cart);
  const hasCustomizedItems = hasCustomizedCartItems(cart);
  const deliveryFee = subtotal === 0 || ["eco", "pickup"].includes(deliveryOption) ? 0 : Number(appConfig.delivery_fee);
  const deliveryDiscount = deliveryOption === "eco" && subtotal > 0 ? 10 : 0;
  const platformFee = subtotal === 0 ? 0 : Number(appConfig.platform_fee);
  const packagingFee = subtotal === 0 ? 0 : 10;
  const taxes = Math.round((subtotal + platformFee + packagingFee) * Number(appConfig.tax_percent) / 100);
  const discount = coupon && subtotal >= Number(coupon.min_order || 0) ? Number(coupon.discount || 0) : 0;
  const beforeWallet = Math.max(0, subtotal + deliveryFee + platformFee + packagingFee + taxes - discount - deliveryDiscount + tip);
  // No wallet service exists in this project; keep the toggle available only when a balance is supplied.
  const walletBalance = 0;
  const walletDiscount = walletEnabled ? Math.min(walletBalance, beforeWallet) : 0;
  const total = Math.max(0, beforeWallet - walletDiscount);

  const zoneError = (() => {
    if (deliveryOption === "pickup") return "";
    if (!isPincodeAllowed(appConfig.allowed_pincodes, deliveryDetails.pincode)) {
      return "We do not deliver to this pincode.";
    }
    const radius = Number(appConfig.delivery_radius_km || 0);
    if (radius > 0 && appConfig.restaurant_latitude !== null && appConfig.restaurant_longitude !== null) {
      if (!deliveryLocation) return "Choose your location on the map to verify delivery radius.";
      const distance = distanceKm(
        { latitude: Number(appConfig.restaurant_latitude), longitude: Number(appConfig.restaurant_longitude) },
        { latitude: deliveryLocation.latitude, longitude: deliveryLocation.longitude },
      );
      if (distance > radius) return `This location is outside our ${radius} km delivery radius.`;
    }
    return "";
  })();
  const checkoutStepState = {
    customerName: deliveryDetails.customerName,
    phone: deliveryDetails.phone,
    address: deliveryDetails.address,
    city: deliveryDetails.city,
    pincode: deliveryDetails.pincode,
    deliveryOption,
    restaurantStatus: appConfig.restaurant_status,
    restaurantOpen: appConfig.restaurant_open,
    pauseOrders: appConfig.pause_orders,
    subtotal,
    minOrderAmount: appConfig.min_order_amount,
    zoneError,
    cartValidationLoading,
    cartValidationError,
    cartValidationIssues,
  };
  const addressErrors = getCheckoutAddressErrors(checkoutStepState);
  const stepError = getCheckoutStepError(currentStep, checkoutStepState);
  const stepTitles = ["Address", "Delivery and payment", "Review and place order"];

  async function applyCoupon(event) {
    event?.preventDefault();
    if (!couponCode.trim()) {
      setCouponError("Enter a coupon code.");
      return;
    }
    setCouponLoading(true);
    setCouponError("");
    try {
      const response = await fetch(`${API_URL}/api/orders/coupon/validate`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ code: couponCode, subtotal }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message || "This coupon could not be applied.");
      setCoupon({ code: result.coupon.code, discount: result.coupon.discount, min_order: result.coupon.min_order });
      setCouponCode("");
    } catch (error) {
      setCouponError(error.message || "Could not apply this coupon.");
    } finally {
      setCouponLoading(false);
    }
  }

  const submitOrder = useCallback(async (draft) => {
    if (!draft || !token) {
      setShowAuth(true);
      setOrderError("Please log in to place your order.");
      setIsSubmitting(false);
      return;
    }
    if (submitInProgress.current) return;

    submitInProgress.current = true;
    setIsSubmitting(true);
    setOrderError("");
    try {
      const configResponse = await fetch(`${API_URL}/api/config`, { cache: "no-store" });
      const configResult = await configResponse.json().catch(() => ({}));
      if (!configResponse.ok) throw new Error("Restaurant availability could not be verified.");
      const latestConfig = { ...DEFAULT_CONFIG, ...configResult.config };
      setAppConfig(latestConfig);
      if (latestConfig.restaurant_status !== "Open" || !latestConfig.restaurant_open || latestConfig.pause_orders) {
        throw new Error(latestConfig.pause_orders
          ? "Orders are paused right now. The countdown was cancelled."
          : latestConfig.restaurant_status === "Unavailable"
            ? "Restaurant availability could not be verified. The countdown was cancelled."
            : "The restaurant is currently closed or outside its opening hours. The countdown was cancelled.");
      }

      const latestCartIssues = await revalidateCart?.({ force: true });
      if (latestCartIssues === null) throw new Error("Your cart could not be verified. The countdown was cancelled.");
      if (Array.isArray(latestCartIssues) && latestCartIssues.length) {
        throw new Error("Cart items changed or became unavailable. Resolve the cart and place the order again.");
      }

      const latestSubtotal = getCartSubtotal(cart);
      if (latestSubtotal < Number(latestConfig.min_order_amount || 0)) {
        throw new Error(`Minimum order amount is ${formatPrice(Number(latestConfig.min_order_amount))}. The countdown was cancelled.`);
      }
      if (draft.deliveryOption !== "pickup") {
        if (!isPincodeAllowed(latestConfig.allowed_pincodes, draft.pincode)) {
          throw new Error("We do not deliver to this pincode. The countdown was cancelled.");
        }
        const radius = Number(latestConfig.delivery_radius_km || 0);
        if (radius > 0 && latestConfig.restaurant_latitude != null && latestConfig.restaurant_longitude != null) {
          if (!draft.latitude || !draft.longitude) throw new Error("Choose your delivery location. The countdown was cancelled.");
          const distance = distanceKm(
            { latitude: Number(latestConfig.restaurant_latitude), longitude: Number(latestConfig.restaurant_longitude) },
            { latitude: Number(draft.latitude), longitude: Number(draft.longitude) },
          );
          if (distance > radius) throw new Error(`This location is outside our ${radius} km delivery radius. The countdown was cancelled.`);
        }
      }

      setSecondsLeft(null);
      setOrderDraft(null);
      const response = await fetch(`${API_URL}/api/orders`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify(draft),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (result.code === "LONG_PREP_CONSENT_REQUIRED") {
          const currentPreparationMinutes = Number(result.prepTimeMinutes);
          const unacceptedDraft = { ...draft };
          delete unacceptedDraft.longPrepConsent;
          if (Number.isFinite(currentPreparationMinutes)) {
            setAppConfig((current) => ({ ...current, prep_time_minutes: currentPreparationMinutes }));
          }
          setOrderDraft(null);
          setSecondsLeft(null);
          setConsentDraft(unacceptedDraft);
          setConsentNotice(result.message || "Review the updated estimate before continuing.");
          setModal("");
          setLongPrepConsentOpen(true);
          setOrderError("");
          return;
        }
        if (response.status === 401) setShowAuth(true);
        throw new Error(result.message || "We couldn’t place your order. Please try again.");
      }
      if (!result.order?.id) throw new Error("The order was created, but the server returned an incomplete confirmation. Contact support before retrying.");

      setPlacedOrder(result.order);
      onOrderPlaced();
    } catch (error) {
      setSecondsLeft(null);
      setOrderDraft(null);
      setOrderError(error.message || "Could not reach Foodie. Check that the backend is running.");
    } finally {
      submitInProgress.current = false;
      setIsSubmitting(false);
    }
  }, [token, idempotencyKey, onOrderPlaced, cart, revalidateCart]);

  useEffect(() => {
    if (secondsLeft === null) return undefined;
    const timer = window.setTimeout(() => {
      if (secondsLeft <= 1) {
        setSecondsLeft(null);
        void submitOrder(orderDraft);
      } else {
        setSecondsLeft((current) => current - 1);
      }
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [secondsLeft, orderDraft, submitOrder]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (cart.length === 0 || secondsLeft !== null || isSubmitting || longPrepConsentOpen || submitInProgress.current) return;
    if (cartValidationLoading) {
      setOrderError("Please wait while your cart is being verified.");
      return;
    }
    if (cartValidationError) {
      setOrderError("Could not verify your cart. Check the cart and try again.");
      return;
    }
    if (cartValidationIssues.length) {
      setOrderError("Resolve the unavailable or changed-price items in your cart before placing the order.");
      return;
    }
    submitInProgress.current = true;
    const latestIssues = await revalidateCart?.({ force: true });
    submitInProgress.current = false;
    if (latestIssues === null) {
      setOrderError("Could not verify your cart. Please try again.");
      return;
    }
    if (Array.isArray(latestIssues) && latestIssues.length) {
      setOrderError("Resolve the unavailable or changed-price items in your cart before placing the order.");
      return;
    }
    setOrderError("");
    if (subtotal < Number(appConfig.min_order_amount || 0)) {
      setOrderError(`Minimum order amount is ${formatPrice(Number(appConfig.min_order_amount))}.`);
      return;
    }
    if (!appConfig.restaurant_open || appConfig.pause_orders || appConfig.restaurant_status !== "Open") {
      setOrderError(appConfig.restaurant_status === "Unavailable" || appConfig.restaurant_status === "Loading"
        ? "Restaurant availability could not be checked. Please refresh and try again."
        : !appConfig.restaurant_open
          ? "The restaurant is currently offline and cannot accept new orders."
          : appConfig.pause_orders
            ? "Orders are paused right now. Please try again later."
            : "The restaurant is outside its configured opening hours.");
      return;
    }
    if (zoneError) {
      setOrderError(zoneError);
      return;
    }
    if (!isAuthenticated || !token) {
      setShowAuth(true);
      return;
    }
    if (paymentMethod !== "Cash on delivery") {
      setOrderError("Online payments are not connected yet. Choose Cash on delivery to place this order.");
      return;
    }
    const draft = {
      customerName: savedRecipient?.name || deliveryDetails.customerName.trim(),
      phone: savedRecipient?.phone || deliveryDetails.phone.trim(),
      address: deliveryOption === "pickup" ? "" : deliveryDetails.address.trim(),
      city: deliveryOption === "pickup" ? "" : deliveryDetails.city.trim(),
      pincode: deliveryOption === "pickup" ? "" : deliveryDetails.pincode.trim(),
      deliveryOption,
      deliveryInstructions: instructions,
      instructionNote,
      noCutlery,
      paymentMethod,
      couponCode: coupon?.code || null,
      tip,
      items: cart.map((item) => createOrderItemPayload(item, itemInstructions[item.cartItemId] || "")),
      latitude: deliveryLocation?.latitude ?? null,
      longitude: deliveryLocation?.longitude ?? null,
    };
    if (requiresLongPrepConsent(appConfig.prep_time_minutes)) {
      setConsentDraft(draft);
      setConsentNotice("");
      setModal("");
      setLongPrepConsentOpen(true);
      return;
    }
    setOrderDraft(draft);
    countdownSignatureRef.current = countdownSignature;
    setSecondsLeft(COUNTDOWN_SECONDS);
  }

  function acceptLongPrepConsent() {
    if (!consentDraft || isSubmitting || submitInProgress.current) return;
    const acceptedDraft = {
      ...consentDraft,
      longPrepConsent: createLongPrepConsent(appConfig.prep_time_minutes),
    };
    setLongPrepConsentOpen(false);
    setConsentDraft(null);
    setConsentNotice("");
    setConsentAccepted(true);
    setOrderDraft(acceptedDraft);
    countdownSignatureRef.current = getCheckoutCountdownInvalidationSignature({ ...countdownSignatureFields, consentAccepted: true });
    setSecondsLeft(COUNTDOWN_SECONDS);
  }

  function declineLongPrepConsent() {
    setLongPrepConsentOpen(false);
    setConsentDraft(null);
    setConsentAccepted(false);
    setConsentNotice("");
    setOrderDraft(null);
    setSecondsLeft(null);
  }

  function cancelOrderCountdown() {
    setSecondsLeft(null);
    setOrderDraft(null);
    setConsentAccepted(false);
  }

  function changeCheckoutStep(nextStep) {
    if (nextStep < currentStep && secondsLeft !== null) cancelOrderCountdown();
    setCurrentStep(nextStep);
  }

  function openItemInstructions(item) {
    setItemNote(itemInstructions[item.cartItemId] || "");
    setModal(`item-${item.cartItemId}`);
  }

  function saveItemInstructions(event) {
    event.preventDefault();
    const cartItemId = modal.slice("item-".length);
    const note = itemNote.trim();
    setItemInstructions((current) => {
      const next = { ...current };
      if (note) next[cartItemId] = note;
      else delete next[cartItemId];
      return next;
    });
    setModal("");
  }

  function toggleInstruction(value) {
    setInstructions((current) => current.includes(value)
      ? current.filter((item) => item !== value)
      : [...current, value]);
  }

  if (placedOrder) {
    return (
      <section className="checkout-page">
        <div className="order-success" role="status">
          <span className="success-mark">✓</span>
          <h1>Order placed!</h1>
          <p>Order <strong>#{placedOrder.id}</strong> is {placedOrder.status?.toLowerCase() || "pending"}. Pay {formatPrice(Number(placedOrder.total_amount))} {placedOrder.delivery_option === "pickup" ? "on collection" : "on delivery"}.</p>
          <button className="checkout-btn" onClick={goBack}>Back to menu</button>
        </div>
      </section>
    );
  }

  return (
    <section className="checkout-page">
      <div className="checkout-topline">
        <button className="back-btn" onClick={goBack}>← Back to menu</button>
        <span className="checkout-secure">🔒 &nbsp;Safe and secure checkout</span>
      </div>
      <div className="checkout-address-sticky">
        <span className="address-pin" aria-hidden="true">⌖</span>
        <button type="button" onClick={() => deliveryOption !== "pickup" && setModal("address")}><small>{deliveryOption === "pickup" ? "FULFILLMENT" : "DELIVERING TO"}</small><strong>{deliveryOption === "pickup" ? "Restaurant pickup" : deliveryDetails.address ? `${deliveryDetails.address}, ${deliveryDetails.city} ${deliveryDetails.pincode}` : "Add your delivery address"}</strong></button>
        {deliveryOption !== "pickup" && <button type="button" className="address-change" onClick={() => setModal("address")}>Change</button>}
      </div>
      <div className="checkout-heading">
        <div><p className="checkout-eyebrow">GOOD FOOD, JUST A FEW DETAILS</p><h1>Checkout</h1></div>
        <p className="checkout-subtitle">Review your picks, add delivery details, and we’ll take it from here.</p>
      </div>
      <p className="prep-time-estimate">Estimated food preparation: about {appConfig.prep_time_minutes} minutes. This is an estimate, not a guaranteed delivery time.</p>
      <p className={`restaurant-status-banner ${appConfig.restaurant_status?.toLowerCase() || "closed"}`} role="status">
        {appConfig.restaurant_status === "Open" ? "Online · Accepting orders" : appConfig.restaurant_status === "Offline" ? "Restaurant currently offline · New orders are unavailable" : appConfig.restaurant_status === "Paused" ? "Paused · New orders are temporarily disabled" : appConfig.restaurant_status === "Unavailable" || appConfig.restaurant_status === "Loading" ? (configError || "Checking restaurant availability…") : "Closed · Ordering is unavailable outside opening hours"}
      </p>
      {hasCustomizedItems && <p className="checkout-customization-warning" role="status">Your selected options and prices are verified at checkout.</p>}
      {subtotal < Number(appConfig.min_order_amount || 0) && <p className="order-error" role="status">Minimum order amount: {formatPrice(Number(appConfig.min_order_amount))}. Add {formatPrice(Number(appConfig.min_order_amount) - subtotal)} more.</p>}
      {zoneError && <p className="order-error" role="status">{zoneError}</p>}

      <nav className="checkout-stepper" aria-label="Checkout steps">
        <ol>
          {stepTitles.map((title, index) => (
            <li key={title} aria-current={currentStep === index + 1 ? "step" : undefined}>
              <span className="checkout-step-number">{index + 1}</span>
              <span>{title}</span>
            </li>
          ))}
        </ol>
      </nav>
      <h2 ref={stepHeadingRef} id="checkout-step-heading" className="checkout-step-heading" tabIndex={-1}>
        {stepTitles[currentStep - 1]}
      </h2>

      <form id="checkout-form" className={`checkout-layout checkout-step-${currentStep}`} onSubmit={handleSubmit}>
        <div className="checkout-main-column">
          {currentStep === 1 && <section className="checkout-card delivery-form">
            <div className="checkout-section-title">
              <span className="section-number">1</span>
              <div>
                <h2>{deliveryOption === "pickup" ? "Pickup contact" : "Delivery address"}</h2>
                <p>{deliveryOption === "pickup" ? "How can the restaurant contact you when it is ready?" : "Where should we bring your order?"}</p>
              </div>
              {deliveryOption !== "pickup" && <button type="button" className="edit-order address-select-button" onClick={() => setModal("address")}>Change ▾</button>}
            </div>
            {deliveryOption !== "pickup" && <button type="button" className="current-location-btn" onClick={() => setShowLocationPicker(true)}>
              📍 Choose location on map
            </button>}
            <div className="checkout-fields">
              <div className="checkout-field">
                <label htmlFor="name">Full name</label>
                <input id="name" name="name" type="text" autoComplete="name" placeholder="Enter your full name" value={deliveryDetails.customerName} onChange={(event) => updateDeliveryDetail("customerName", event.target.value)} required aria-invalid={Boolean(addressErrors.customerName)} aria-describedby={addressErrors.customerName ? "name-error" : undefined} />
                {addressErrors.customerName && <p id="name-error" className="checkout-field-error">{addressErrors.customerName}</p>}
              </div>
              <div className="checkout-field">
                <label htmlFor="phone">Phone number</label>
                <input id="phone" name="phone" type="tel" autoComplete="tel" inputMode="numeric" pattern="[0-9]{10}" maxLength={10} title="Enter a 10-digit phone number" placeholder="10-digit mobile number" value={deliveryDetails.phone} onChange={(event) => updateDeliveryDetail("phone", event.target.value)} required aria-invalid={Boolean(addressErrors.phone)} aria-describedby={addressErrors.phone ? "phone-error" : undefined} />
                {addressErrors.phone && <p id="phone-error" className="checkout-field-error">{addressErrors.phone}</p>}
              </div>
              {deliveryOption !== "pickup" && <>
                <div className="checkout-field field-wide">
                  <label htmlFor="address">House / flat and street</label>
                  <textarea id="address" name="address" rows="2" autoComplete="street-address" placeholder="House no., street, landmark" value={deliveryDetails.address} onChange={(event) => updateDeliveryDetail("address", event.target.value)} required aria-invalid={Boolean(addressErrors.address)} aria-describedby={addressErrors.address ? "address-error" : undefined} />
                  {addressErrors.address && <p id="address-error" className="checkout-field-error">{addressErrors.address}</p>}
                </div>
                <div className="checkout-field">
                  <label htmlFor="city">City</label>
                  <input id="city" name="city" type="text" autoComplete="address-level2" placeholder="Your city" value={deliveryDetails.city} onChange={(event) => updateDeliveryDetail("city", event.target.value)} required aria-invalid={Boolean(addressErrors.city)} aria-describedby={addressErrors.city ? "city-error" : undefined} />
                  {addressErrors.city && <p id="city-error" className="checkout-field-error">{addressErrors.city}</p>}
                </div>
                <div className="checkout-field">
                  <label htmlFor="pincode">Pincode</label>
                  <input id="pincode" name="pincode" type="text" autoComplete="postal-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} title="Enter a 6-digit pincode" placeholder="6-digit pincode" value={deliveryDetails.pincode} onChange={(event) => updateDeliveryDetail("pincode", event.target.value)} required aria-invalid={Boolean(addressErrors.pincode)} aria-describedby={addressErrors.pincode ? "pincode-error" : undefined} />
                  {addressErrors.pincode && <p id="pincode-error" className="checkout-field-error">{addressErrors.pincode}</p>}
                </div>
              </>}
            </div>
            <button className="recipient-trigger" type="button" onClick={() => setModal("recipient")}>Ordering for someone else? <strong>+ Add details</strong>{savedRecipient && <span> · {savedRecipient.name}</span>}</button>
          </section>}

          {currentStep === 2 && <>
            <section className="checkout-card delivery-options-card">
              <div className="checkout-section-title">
                <span className="section-number">2</span>
                <div><h2>Delivery options</h2><p>Choose how you would like to receive your order.</p></div>
              </div>
              <div className="delivery-options">
                <h3>How would you like your order?</h3>
                <div className="delivery-option-list">
                  <button type="button" aria-pressed={deliveryOption === "standard"} className={`delivery-option ${deliveryOption === "standard" ? "selected" : ""}`} onClick={() => setDeliveryOption("standard")}><strong>Standard delivery</strong><span>30–35 mins</span><b>{formatPrice(Number(appConfig.delivery_fee))}</b></button>
                  <button type="button" aria-pressed={deliveryOption === "eco"} className={`delivery-option ${deliveryOption === "eco" ? "selected" : ""}`} onClick={() => setDeliveryOption("eco")}><strong>Eco / Saver</strong><span>40–45 mins</span><b>Save ₹10</b></button>
                  <button type="button" aria-pressed={deliveryOption === "pickup"} className={`delivery-option ${deliveryOption === "pickup" ? "selected" : ""}`} onClick={() => { setDeliveryOption("pickup"); setTip(0); setShowLocationPicker(false); }}><strong>Restaurant pickup</strong><span>Collect when ready</span><b>No delivery fee</b></button>
                </div>
              </div>
              {deliveryOption !== "pickup" && <div className="instructions-block">
                <label className="instructions-label">Delivery instructions <span>OPTIONAL</span></label>
                <p>Help your delivery partner find you</p>
                <div className="instruction-chips">
                  {["🚪 Leave at door", "🔕 Don’t ring bell", "🧑‍✈️ Leave with security", "📞 Call on arrival"].map((value) => <button type="button" key={value} className={`choice-chip ${instructions.includes(value) ? "selected" : ""}`} aria-pressed={instructions.includes(value)} onClick={() => toggleInstruction(value)}>{value}</button>)}
                </div>
                <textarea className="instruction-note" aria-label="More delivery instructions" placeholder="Add a note for your delivery partner" rows="2" maxLength={500} value={instructionNote} onChange={(event) => setInstructionNote(event.target.value)} />
              </div>}
              <button type="button" className="desktop-payment-method" onClick={() => setModal("payment")}><span>PAYMENT METHOD</span><strong>{paymentMethod} <span>⌄</span></strong></button>
            </section>
            {deliveryOption !== "pickup" && <section className="checkout-card tip-card">
              <div className="tip-copy"><span className="tip-emoji">🛵</span><div><h2>Tip your delivery partner</h2><p>100% of your tip goes to your rider.</p></div></div>
              <div className="tip-options" role="group" aria-label="Choose a rider tip">{TIPS.map((amount) => <button type="button" key={amount} className={`choice-chip tip-chip ${tip === amount ? "selected" : ""}`} aria-pressed={tip === amount} onClick={() => setTip(amount)}>{amount === 0 ? "Not now" : `₹${amount}`}{amount === 30 && <small>POPULAR</small>}</button>)}</div>
            </section>}
          </>}

          {currentStep === 3 && <section className="checkout-card checkout-review-intro">
            <div className="checkout-section-title">
              <span className="section-number">3</span>
              <div><h2>Review your order</h2><p>Confirm your items, delivery details, and total before placing your order.</p></div>
            </div>
            {(cartValidationLoading || cartValidationError || cartValidationIssues.length > 0) && <div className="checkout-review-validation" role={cartValidationError || cartValidationIssues.length ? "alert" : "status"}>
              {cartValidationLoading && <p>Checking your cart against the current menu…</p>}
              {cartValidationError && <p>{cartValidationError}</p>}
              {cartValidationIssues.map((issue) => <p key={issue.cartItemId}>{issue.message}</p>)}
              {!cartValidationLoading && (cartValidationError || cartValidationIssues.length > 0) && <p>Return to your cart to remove unavailable items or accept updated prices, then reopen checkout.</p>}
            </div>}
            <p className="checkout-review-delivery"><strong>{deliveryOption === "pickup" ? "Pickup" : "Delivering to"}</strong> · {deliveryOption === "pickup" ? "Restaurant pickup" : `${deliveryDetails.address}, ${deliveryDetails.city} ${deliveryDetails.pincode}`}</p>
            <p><strong>Payment:</strong> {paymentMethod}</p>
          </section>}

          <div className="checkout-step-actions">
            {currentStep > 1 && <button type="button" className="checkout-step-back" onClick={() => changeCheckoutStep(currentStep - 1)}>Back</button>}
            {currentStep < 3 && <button type="button" className="checkout-step-next" disabled={!canProceed(currentStep, checkoutStepState)} onClick={() => changeCheckoutStep(currentStep + 1)}>Next</button>}
            {currentStep < 3 && stepError && <p className="checkout-step-error" role="status">{stepError}</p>}
          </div>
        </div>

        <aside className="checkout-side-column">
          <section className="checkout-card order-summary">
            <div className="summary-heading"><div><h2>Your order</h2><p>{cart.reduce((count, item) => count + item.quantity, 0)} delicious picks</p></div><button type="button" className="edit-order" onClick={goBack}>Add more</button></div>
            {currentStep === 3 && cart.length === 0 && <p className="checkout-subtitle">Your cart is empty.</p>}
            {currentStep === 3 && <div className="summary-items">{cart.map((item) => <div className="summary-item checkout-cart-item" key={item.cartItemId}>
              <div className="checkout-item-name">
                <img className="checkout-food-image" src={item.image || "/food-placeholder.svg"} alt="" loading="lazy" onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = "/food-placeholder.svg"; }} />
                <div className="checkout-food-copy">
                  <span className={`food-type-dot ${isNonVeg(item) ? "nonveg" : ""}`} aria-label={isNonVeg(item) ? "Non-vegetarian" : "Vegetarian"} />
                  <div>
                    <h4>{item.name}</h4>
                    {item.type !== "combo" && <button type="button" className="item-edit" onClick={() => openItemInstructions(item)}>{itemInstructions[item.cartItemId] ? "Edit cooking instructions" : "+ Add cooking instructions"}</button>}
                    <p>{item.quantity} × {formatPrice(item.price)}</p>
                    {item.type === "combo" && item.items?.length > 0 && <p className="checkout-item-option">Includes: {item.items.map((part) => `${part.quantity} × ${part.name}`).join(", ")}</p>}
                    {item.selectedVariant && <p className="checkout-item-option">Variant: {item.selectedVariant.name} ({formatPrice(item.selectedVariant.price)})</p>}
                    {item.selectedAddons?.length > 0 && <p className="checkout-item-option">Add-ons: {item.selectedAddons.map((addon) => `${addon.name} (+${formatPrice(addon.price)})`).join(", ")}</p>}
                    {itemInstructions[item.cartItemId] && <p className="checkout-item-option"><strong>Cooking instructions:</strong> {itemInstructions[item.cartItemId]}</p>}
                  </div>
                </div>
              </div>
              <div className="checkout-item-actions">
                <div className="checkout-quantity">
                  <button type="button" aria-label={`Decrease ${item.name}`} onClick={() => changeQuantity(item.cartItemId, -1)}>−</button>
                  <span>{item.quantity}</span>
                  <button type="button" aria-label={`Increase ${item.name}`} onClick={() => changeQuantity(item.cartItemId, 1)}>+</button>
                </div>
                <span>{formatPrice(item.price * item.quantity)}</span>
              </div>
            </div>)}</div>}
            {currentStep === 3 && <div className="item-preferences"><label><input type="checkbox" checked={noCutlery} onChange={(event) => setNoCutlery(event.target.checked)} /> Don’t send cutlery</label></div>}

            <div className="coupon-panel"><div className="coupon-icon">%</div><div className="coupon-content"><div className="coupon-heading"><strong>{coupon ? `${coupon.code} applied` : "Have a coupon?"}</strong>{coupon && <button type="button" onClick={() => { setCoupon(null); setCouponCode(""); setCouponError(""); }}>Remove</button>}</div>{coupon ? <p>You saved {formatPrice(discount)} on this order</p> : <div className="coupon-input-row"><label className="sr-only" htmlFor="coupon-code">Coupon code</label><input id="coupon-code" value={couponCode} maxLength={32} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void applyCoupon(); } }} onChange={(event) => { setCouponCode(event.target.value.toUpperCase()); setCouponError(""); }} placeholder="Enter coupon code" /><button type="button" onClick={() => void applyCoupon()} disabled={couponLoading || !subtotal}>{couponLoading ? "Checking…" : "Apply"}</button></div>}<span className="coupon-error" role="alert">{couponError}</span></div></div>

            <div className="coupon-savings-banner">🎉 {coupon ? <><strong>{coupon.code} applied</strong> — You saved {formatPrice(discount)} on this order!</> : <span>Enter a valid coupon code to see your savings</span>}</div>
            {currentStep === 3 && <div className="wallet-row"><label><input type="checkbox" checked={walletEnabled} disabled={!walletBalance} onChange={(event) => setWalletEnabled(event.target.checked)} /> Use App Wallet Balance ({formatPrice(walletBalance)} available)</label><small>Wallet service unavailable</small></div>}
            <div className="bill-breakdown"><button type="button" className="bill-toggle" aria-expanded={billExpanded} onClick={() => setBillExpanded((value) => !value)}><span><strong>To Pay: {formatPrice(total)}</strong><small>Incl. taxes & charges</small></span><span>{billExpanded ? "⌃" : "⌄"}</span></button>{billExpanded && <div className="bill-details"><div className="summary-row"><span>Item total</span><span>{formatPrice(subtotal)}</span></div><div className="summary-row"><span>Delivery fee <small>· {deliveryOption}</small></span><span>{formatPrice(deliveryFee)}</span></div>{deliveryDiscount > 0 && <div className="summary-row discount-row"><span>Eco delivery savings</span><span>−{formatPrice(deliveryDiscount)}</span></div>}<div className="summary-row"><span>Platform fee <button type="button" className="info-button" title="Covers the technology and support that help process your order." aria-label="About platform fee">ⓘ</button></span><span>{formatPrice(platformFee)}</span></div><div className="summary-row"><span>Packaging charges <button type="button" className="info-button" title="Packaging cost charged by the restaurant." aria-label="About packaging charges">ⓘ</button></span><span>{formatPrice(packagingFee)}</span></div><div className="summary-row"><span>Taxes <small>· GST</small></span><span>{formatPrice(taxes)}</span></div>{discount > 0 && <div className="summary-row discount-row"><span>Coupon discount</span><span>−{formatPrice(discount)}</span></div>}{walletDiscount > 0 && <div className="summary-row discount-row"><span>Wallet discount</span><span>−{formatPrice(walletDiscount)}</span></div>}{tip > 0 && <div className="summary-row"><span>Rider tip</span><span>{formatPrice(tip)}</span></div>}<div className="summary-total"><strong>Final payable amount</strong><strong>{formatPrice(total)}</strong></div></div>}</div>
          </section>
          {!appConfig.restaurant_open && <p className="order-error" role="status">Online ordering is temporarily closed. Please check back soon.</p>}
          {currentStep === 3 && <>
            <button type="submit" className="place-order-btn checkout-review-submit" aria-busy={isSubmitting || secondsLeft !== null} disabled={cart.length === 0 || secondsLeft !== null || isSubmitting || cartValidationLoading || cartValidationIssues.length > 0 || Boolean(cartValidationError) || appConfig.restaurant_status !== "Open" || subtotal < Number(appConfig.min_order_amount || 0) || Boolean(zoneError)}>
              {(isSubmitting || secondsLeft !== null) && <span className="checkout-button-spinner" aria-hidden="true" />}
              {isSubmitting ? "Submitting your order…" : secondsLeft === null ? `Place order · ${formatPrice(total)}` : `Order placing in ${secondsLeft}s`}
            </button>
            {secondsLeft !== null && <div className="order-pending"><progress max={COUNTDOWN_SECONDS} value={COUNTDOWN_SECONDS - secondsLeft} /><button type="button" onClick={cancelOrderCountdown}>Cancel / Edit</button></div>}
            {orderError && <div ref={orderErrorRef} role="alert" className="checkout-order-error" tabIndex={-1}>
              <strong>Order not placed</strong>
              <span>{orderError}</span>
            </div>}
            <p className="payment-note">Cash on delivery · Payment is collected when your order arrives.</p>
          </>}
        </aside>
      </form>
      {modal && <Modal
        open
        title="Checkout options"
        titleId="checkout-options-title"
        onClose={() => setModal("")}
        backdropClassName="checkout-modal-backdrop"
        className="checkout-modal"
      >
          <IconButton className="modal-close" onClick={() => setModal("")} label="Close checkout options">×</IconButton>
          {modal === "recipient" ? <form onSubmit={(event) => { event.preventDefault(); setSavedRecipient(recipient); setModal(""); }}>
            <h2>Order for someone else</h2>
            <label>Name<input required value={recipient.name} onChange={(event) => setRecipient({ ...recipient, name: event.target.value })} /></label>
            <label>Phone number<input required type="tel" inputMode="numeric" pattern="[0-9]{10}" maxLength={10} title="Enter a 10-digit phone number" value={recipient.phone} onChange={(event) => setRecipient({ ...recipient, phone: event.target.value })} /></label>
            <div className="modal-actions"><button type="button" onClick={() => setModal("")}>Cancel</button><button type="submit">Save details</button></div>
          </form> : modal.startsWith("item-") ? <form onSubmit={saveItemInstructions}>
            <h2>Cooking instructions</h2>
            <p>These instructions apply only to this food item.</p>
            <label>Instructions<textarea rows="3" maxLength={500} value={itemNote} onChange={(event) => setItemNote(event.target.value)} placeholder="For example: less spicy" /></label>
            <div className="modal-actions"><button type="button" onClick={() => setModal("")}>Cancel</button><button type="submit">Save</button></div>
          </form> : modal === "payment" ? <div>
            <h2>Choose payment method</h2><p>Cash on delivery is available. Online payments are not connected yet.</p>
            <button type="button" className="payment-option selected" aria-pressed="true" onClick={() => setModal("")}><span className="payment-method-icon" aria-hidden="true">₹</span><strong>Cash on delivery</strong><span>Selected</span></button>
            <button type="button" className="payment-option" disabled><span className="payment-method-icon" aria-hidden="true">▣</span><strong>UPI</strong><span>Coming soon</span></button>
            <button type="button" className="payment-option" disabled><span className="payment-method-icon" aria-hidden="true">▤</span><strong>Credit / Debit card</strong><span>Coming soon</span></button>
            <p className="modal-footnote">Only Cash on delivery is available. Online payments cannot be selected.</p>
          </div> : <div>
            <h2>Delivery address</h2><p>Use the address entered in the delivery details below.</p>
            <button type="button" className="payment-option selected" onClick={() => setModal("")}>Current delivery details <span>Selected</span></button>
            <button type="button" className="modal-link" onClick={() => {
              setModal("");
              changeCheckoutStep(1);
              window.setTimeout(() => {
                const addressInput = document.getElementById("address");
                addressInput?.scrollIntoView({ behavior: "smooth", block: "center" });
                addressInput?.focus();
              }, 0);
            }}>Edit delivery address</button>
            <p className="modal-footnote">Your most recently used delivery address is filled in automatically. You can edit it before placing your order.</p>
          </div>}
      </Modal>}
      {longPrepConsentOpen && <Modal
        open
        titleId="long-prep-consent-title"
        onClose={() => { if (!isSubmitting) declineLongPrepConsent(); }}
        backdropClassName="long-prep-consent-backdrop"
        className="long-prep-consent-dialog"
        initialFocusRef={consentAcceptRef}
        closeOnBackdrop={false}
      >
          <p className="checkout-eyebrow">PLEASE REVIEW BEFORE CONTINUING</p>
          <h2 id="long-prep-consent-title">Longer preparation time</h2>
          {consentNotice && <p className="long-prep-consent-notice" role="status">{consentNotice}</p>}
          <p id="long-prep-consent-message">Your order may take longer than usual due to high demand.</p>
          <p className="long-prep-consent-estimate">Estimated food preparation time: <strong>about {appConfig.prep_time_minutes} minutes</strong>.</p>
          <p>This is an estimate, not a guaranteed delivery time.</p>
          <p>Would you like to continue with your order?</p>
          <div className="long-prep-consent-actions">
            <button type="button" onClick={declineLongPrepConsent} disabled={isSubmitting}>No, go back</button>
            <button type="button" className="continue" ref={consentAcceptRef} onClick={acceptLongPrepConsent} disabled={isSubmitting || !consentDraft}>
              {isSubmitting ? "Please wait…" : "Yes, continue"}
            </button>
          </div>
      </Modal>}
      {showLocationPicker && <LazyChunkBoundary><Suspense fallback={<LazyChunkSkeleton label="Loading location picker" />}><LocationPicker
        onClose={() => setShowLocationPicker(false)}
        onConfirm={(location) => {
          setDeliveryLocation({ latitude: location.latitude, longitude: location.longitude });
          for (const field of ["address", "city", "pincode"]) touchedDeliveryFields.current.add(field);
          setDeliveryDetails((current) => ({ ...current, address: location.address, city: location.city, pincode: location.pincode }));
          setShowLocationPicker(false);
        }}
      /></Suspense></LazyChunkBoundary>}
      {showAuth && <div className="checkout-auth-overlay"><AuthPage initialMode="login" onClose={() => setShowAuth(false)} onAuthenticated={() => setShowAuth(false)} /></div>}
    </section>
  );
}

export default Checkout;
