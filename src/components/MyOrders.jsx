import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatPrice } from "../utils/format";
import { useAuth } from "../context/AuthContext.jsx";
import { getOrderTracking, ORDER_POLL_INTERVAL_MS } from "../utils/orderTracking.js";
import { startVisiblePolling } from "../utils/visiblePolling.js";
import { addCartItem } from "../utils/cart.js";
import { rebuildOrderCart } from "../utils/orderReorder.js";
import { EmptyState, ErrorState, Skeleton } from "./ui/UIComponents.jsx";
import ReviewDialog from "./ReviewDialog.jsx";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";
const formatDate = (value) => new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
const paymentName = (value) => value === "COD" ? "Cash on delivery" : value;
const ACTIVE_ORDER_STATUSES = new Set(["Pending", "Confirmed", "Preparing", "Ready", "Out for Delivery"]);
const REORDERABLE_ORDER_STATUSES = new Set(["Delivered", "Completed", "Cancelled", "Rejected"]);

async function fetchOrders(token, signal) {
  const response = await fetch(`${API_URL}/api/orders/my-orders`, {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.message || "Could not load your orders.");
  return result.orders || [];
}

async function fetchMyReviews(token, signal) {
  const response = await fetch(`${API_URL}/api/reviews/mine`, {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.message || "Could not load your reviews.");
  return result.reviews || [];
}

function OrderTimeline({ status, deliveryOption, order, compact = false }) {
  const timeline = getOrderTracking(status, deliveryOption, order);
  if (timeline.cancelled || timeline.rejected) {
    const label = timeline.rejected ? "Order rejected" : "Order cancelled";
    const detail = timeline.reason;
    return <div className={`order-tracking-cancelled${compact ? " compact" : ""}`} role="status"><span aria-hidden="true">×</span><div><strong>{label}</strong><small>{detail}</small></div></div>;
  }
  if (timeline.unknown) return <p className="order-tracking-unknown" role="status">Tracking is unavailable for status: {status}</p>;
  return (
    <ol className={`order-tracking${compact ? " compact" : ""}`} aria-label={`Order tracking. Current status: ${status}`}>
      {timeline.steps.map((step) => (
        <li key={step.status} className={`order-tracking-step${step.complete ? " complete" : ""}${step.active ? " active" : ""}${step.upcoming ? " upcoming" : ""}`} aria-current={step.active ? "step" : undefined}>
          <span className="order-tracking-icon" aria-hidden="true">{step.complete ? "✓" : step.icon}</span>
          <span className="order-tracking-label">{step.label}</span>
          {step.active && <small className="order-tracking-current">Current</small>}
          {step.timestamp && <time className="order-tracking-time" dateTime={step.timestamp}>{formatDate(step.timestamp)}</time>}
        </li>
      ))}
    </ol>
  );
}

function MyOrders({ onBack, cart, setCart, revalidateCart, showToast }) {
  const { token } = useAuth();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshError, setRefreshError] = useState("");
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState("");
  const [actionError, setActionError] = useState("");
  const [cancelMessage, setCancelMessage] = useState("");
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelLoading, setCancelLoading] = useState(false);
  const [refundRequests, setRefundRequests] = useState([]);
  const [refundForm, setRefundForm] = useState({ amount: "", reason: "" });
  const [refundBusy, setRefundBusy] = useState(false);
  const [myReviews, setMyReviews] = useState([]);
  const [reviewsLoading, setReviewsLoading] = useState(true);
  const [reviewsError, setReviewsError] = useState("");
  const [reviewTarget, setReviewTarget] = useState(null);
  const [reorderLoadingId, setReorderLoadingId] = useState(null);
  const [hasActiveOrders, setHasActiveOrders] = useState(false);
  const ordersController = useRef(null);
  const requestSequence = useRef(0);

  const loadMyReviews = useCallback((signal) => fetchMyReviews(token, signal), [token]);
  const refreshMyReviews = useCallback(async () => {
    setReviewsLoading(true);
    setReviewsError("");
    try {
      setMyReviews(await loadMyReviews());
    } catch (requestError) {
      setReviewsError(requestError.message || "Could not load your reviews.");
    } finally {
      setReviewsLoading(false);
    }
  }, [loadMyReviews]);

  useEffect(() => {
    if (!token) return undefined;
    const controller = new AbortController();
    let active = true;
    const fetchReviews = async () => {
      try {
        const reviews = await loadMyReviews(controller.signal);
        if (!active) return;
        setMyReviews(reviews);
        setReviewsError("");
      } catch (requestError) {
        if (active && requestError.name !== "AbortError") {
          setReviewsError(requestError.message || "Could not load your reviews.");
        }
      } finally {
        if (active) setReviewsLoading(false);
      }
    };
    void fetchReviews();
    return () => {
      active = false;
      controller.abort();
    };
  }, [token, loadMyReviews]);

  const loadOrders = useCallback(async ({ signal, silent = false, force = false } = {}) => {
    if (ordersController.current && !force) return;
    if (ordersController.current) ordersController.current.abort();
    const controller = new AbortController();
    const abortRequest = () => controller.abort();
    signal?.addEventListener("abort", abortRequest, { once: true });
    ordersController.current = controller;
    const requestId = ++requestSequence.current;
    try {
      const fetchedOrders = await fetchOrders(token, controller.signal);
      if (requestId !== requestSequence.current) return;
      setHasActiveOrders(fetchedOrders.some((order) => ACTIVE_ORDER_STATUSES.has(order.status)));
      setOrders(fetchedOrders);
      setSelectedOrder((current) => {
        if (!current) return current;
        const latest = fetchedOrders.find((order) => String(order.id) === String(current.id));
        return latest ? { ...current, ...latest } : current;
      });
      setError("");
      setRefreshError("");
    } catch (requestError) {
      if (requestId === requestSequence.current && requestError.name !== "AbortError") {
        const message = requestError.message || "Could not reach Foodie. Please try again.";
        if (silent) setRefreshError(message);
        else setError(message);
      }
    } finally {
      signal?.removeEventListener("abort", abortRequest);
      if (requestId === requestSequence.current) {
        ordersController.current = null;
        if (!silent) setLoading(false);
      }
    }
  }, [token]);

  useEffect(() => {
    const controller = new AbortController();
    if (token) {
      const requestId = ++requestSequence.current;
      ordersController.current = controller;
      const loadInitialOrders = async () => {
        try {
          const fetchedOrders = await fetchOrders(token, controller.signal);
          if (requestId !== requestSequence.current) return;
          setHasActiveOrders(fetchedOrders.some((order) => ACTIVE_ORDER_STATUSES.has(order.status)));
          setOrders(fetchedOrders);
          setSelectedOrder((current) => {
            if (!current) return current;
            const latest = fetchedOrders.find((order) => String(order.id) === String(current.id));
            return latest ? { ...current, ...latest } : current;
          });
          setError("");
          setRefreshError("");
        } catch (requestError) {
          if (requestId === requestSequence.current && requestError.name !== "AbortError") {
            setError(requestError.message || "Could not reach Foodie. Please try again.");
          }
        } finally {
          if (requestId === requestSequence.current) {
            ordersController.current = null;
            setLoading(false);
          }
        }
      };
      void loadInitialOrders();
    }
    return () => {
      controller.abort();
      if (ordersController.current) ordersController.current.abort();
      ordersController.current = null;
      requestSequence.current += 1;
    };
  }, [token]);

  useEffect(() => {
    if (!token) return undefined;
    return startVisiblePolling({
      intervalMs: ORDER_POLL_INTERVAL_MS,
      shouldPoll: () => hasActiveOrders,
      backoffAfterErrors: true,
      callback: (signal) => loadOrders({ signal, silent: true }),
    });
  }, [token, loadOrders, hasActiveOrders]);

  async function viewDetails(orderId) {
    setDetailsLoading(true);
    setDetailsError("");
    setActionError("");
    setCancelMessage("");
    try {
      const response = await fetch(`${API_URL}/api/orders/${orderId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message || "Could not load this order.");
      setSelectedOrder(result.order);
      const refundsResponse = await fetch(`${API_URL}/api/orders/${orderId}/refund-request`, { headers: { Authorization: `Bearer ${token}` } });
      const refundsResult = await refundsResponse.json().catch(() => ({}));
      setRefundRequests(refundsResponse.ok ? refundsResult.refunds || [] : []);
      setRefundForm({ amount: String(result.order.total_amount || ""), reason: "" });
    } catch (requestError) {
      setDetailsError(requestError.message || "Could not reach Foodie. Please try again.");
    } finally {
      setDetailsLoading(false);
    }
  }

  async function reorder(order) {
    if (!REORDERABLE_ORDER_STATUSES.has(order.status) || reorderLoadingId !== null) return;
    setReorderLoadingId(order.id);
    try {
      const headers = { Authorization: `Bearer ${token}` };
      const [foodsResponse, combosResponse] = await Promise.all([
        fetch(`${API_URL}/api/foods`, { headers, cache: "no-store" }),
        fetch(`${API_URL}/api/combos`, { headers, cache: "no-store" }),
      ]);
      const foodsResult = await foodsResponse.json().catch(() => ({}));
      const combosResult = await combosResponse.json().catch(() => ({}));
      if (!foodsResponse.ok) throw new Error(foodsResult.message || "Could not load the current menu to reorder.");
      if (!combosResponse.ok) throw new Error(combosResult.message || "Could not load current combos to reorder.");
      const foods = foodsResult.data || [];
      const combos = combosResult.data || [];
      const customFoodIds = [...new Set((order.items || [])
        .filter((item) => item.type !== "combo" && (item.variant_id_snapshot || item.variant_name_snapshot || item.addons?.length))
        .map((item) => Number(item.food_id))
        .filter(Number.isFinite))];
      const detailResults = await Promise.all(customFoodIds.map(async (foodId) => {
        try {
          const response = await fetch(`${API_URL}/api/foods/${foodId}`, { headers, cache: "no-store" });
          const result = await response.json().catch(() => ({}));
          return response.ok ? [foodId, result.data] : [foodId, null];
        } catch { return [foodId, null]; }
      }));
      const details = new Map(detailResults.filter(([, value]) => value));
      const rebuilt = rebuildOrderCart(order.items || [], foods, combos, details);
      const nextCart = rebuilt.items.reduce((current, item) => addCartItem(current, item), cart || []);
      if (!rebuilt.addedCount) {
        showToast(`No items from order #${order.id} could be matched to the current menu${rebuilt.skipped.length ? `: ${rebuilt.skipped.join(", ")}` : "."}`);
        return;
      }
      setCart(nextCart);
      const issues = await revalidateCart({ force: true }, nextCart);
      const unavailable = [...rebuilt.skipped, ...(issues || []).map((issue) => issue.name || issue.message)];
      const itemLabel = `${rebuilt.addedCount} ${rebuilt.addedCount === 1 ? "item" : "items"} added`;
      showToast(`${itemLabel}${unavailable.length ? `, ${unavailable.length} unavailable or skipped: ${[...new Set(unavailable)].join(", ")}` : "."}`);
    } catch (requestError) {
      showToast(requestError.message || "Could not rebuild this order.");
    } finally {
      setReorderLoadingId(null);
    }
  }

  async function cancelSelectedOrder() {
    if (!selectedOrder || selectedOrder.status !== "Pending") return;
    setCancelLoading(true);
    setActionError("");
    try {
      const response = await fetch(`${API_URL}/api/orders/${selectedOrder.id}/cancel`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ reason: cancelReason }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message || "Could not cancel this order.");

      setSelectedOrder(result.order);
      setCancelMessage(result.message || "Your order has been cancelled.");
      setConfirmCancel(false);
      await loadOrders({ silent: true, force: true });
    } catch (requestError) {
      setActionError(requestError.message || "Could not reach Foodie. Please try again.");
    } finally {
      setCancelLoading(false);
    }
  }

  async function submitRefundRequest(event) {
    event.preventDefault(); if (!selectedOrder) return;
    setRefundBusy(true); setActionError(""); setCancelMessage("");
    try {
      const response = await fetch(`${API_URL}/api/orders/${selectedOrder.id}/refund-request`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(refundForm) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message || "Could not submit the refund request.");
      const latest = await fetch(`${API_URL}/api/orders/${selectedOrder.id}/refund-request`, { headers: { Authorization: `Bearer ${token}` } });
      const refundResult = await latest.json().catch(() => ({}));
      setRefundRequests(refundResult.refunds || []); setRefundForm({ amount: "", reason: "" }); setCancelMessage(result.message);
      await loadOrders({ silent: true, force: true });
    } catch (requestError) { setActionError(requestError.message); }
    finally { setRefundBusy(false); }
  }

  const statusClass = (status) => `order-status status-${String(status).toLowerCase().replaceAll(" ", "-")}`;
  const reviewMap = useMemo(() => new Map(myReviews.map((review) => [`${review.order_id}:${review.food_id}`, review])), [myReviews]);
  function reviewAction(order, item) {
    if (!["Delivered", "Completed"].includes(order.status)) return null;
    const existingReview = reviewMap.get(`${order.id}:${item.food_id}`);
    return <button type="button" className="orders-review-button" onClick={() => setReviewTarget({ orderId: order.id, foodId: item.food_id, foodName: item.food_name_snapshot, review: existingReview || null })}>{existingReview ? "Edit review" : "Review food"}</button>;
  }

  return (
    <section className="my-orders-page">
      <div className="orders-page-heading">
        <div>
          <p className="checkout-eyebrow">YOUR FOODIE ACCOUNT</p>
          <h1>My orders</h1>
          <p>All your favourites, right where you left them.</p>
        </div>
        <button type="button" className="orders-back-button" onClick={selectedOrder ? () => setSelectedOrder(null) : onBack}>
          {selectedOrder ? "← All orders" : "← Back to menu"}
        </button>
      </div>

      {loading && <div className="orders-list orders-skeleton-list" role="status" aria-label="Loading your orders">{[0, 1, 2].map((index) => <article className="orders-card" key={index} aria-hidden="true"><Skeleton variant="text" /><Skeleton variant="text" /><Skeleton variant="card" /></article>)}</div>}
      {!loading && error && <ErrorState title="Could not load your orders" onRetry={() => { setError(""); setLoading(true); void loadOrders({ force: true }); }}>{error}</ErrorState>}
      {!loading && refreshError && orders.length > 0 && <p className="orders-refresh-message" role="status">Could not refresh order status. Showing the latest details we have.</p>}
      {reviewsLoading && <p className="orders-message" role="status">Loading your reviews…</p>}
      {reviewsError && <p className="orders-review-error" role="alert">{reviewsError}</p>}

      {!loading && !error && selectedOrder && (
        <article className="orders-detail-card">
          <div className="orders-detail-heading">
            <div><p className="checkout-eyebrow">ORDER DETAILS</p><h2>Order #{selectedOrder.id}</h2><time dateTime={selectedOrder.created_at}>{formatDate(selectedOrder.created_at)}</time></div>
            <span className={statusClass(selectedOrder.status)}>{selectedOrder.status}</span>
          </div>
          <div className="orders-tracking-section"><h3>Track your order</h3><OrderTimeline status={selectedOrder.status} deliveryOption={selectedOrder.delivery_option} order={selectedOrder} /></div>
          {selectedOrder.estimated_prep_minutes && <p className="orders-prep-estimate">Estimated food preparation: about {selectedOrder.estimated_prep_minutes} minutes. This is not a guaranteed delivery time.</p>}
          {["Rejected", "Cancelled"].includes(selectedOrder.status) && selectedOrder.status_reason && <p className="orders-status-reason"><strong>{selectedOrder.status} reason:</strong> {selectedOrder.status_reason}</p>}
          {cancelMessage && <p className="orders-success" role="status">{cancelMessage}</p>}
          {detailsError && <p className="orders-error" role="alert">{detailsError}</p>}
          {actionError && <p className="orders-error" role="alert">{actionError}</p>}

          <section className="orders-detail-section">
            <h3>Items</h3>
            <div className="orders-detail-items">
              {selectedOrder.items?.map((item) => (
                <div className="orders-detail-item" key={item.id}>
                  <div className="orders-detail-item-copy"><img src={item.food_image || "/food-placeholder.svg"} alt="" onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = "/food-placeholder.svg"; }} /><div><strong>{item.food_name_snapshot}</strong>
                    {item.variant_name_snapshot && <small>Variant: {item.variant_name_snapshot} ({formatPrice(Number(item.variant_price_snapshot))})</small>}
                    {item.addons?.length > 0 && <small>Add-ons: {item.addons.map((addon) => `${addon.name} (+${formatPrice(Number(addon.price))})`).join(", ")}</small>}
                    {item.type === "combo" && item.items?.length > 0 && <small>Includes: {item.items.map((part) => `${part.quantity} × ${part.name}`).join(", ")}</small>}
                    <small>{item.quantity} × {formatPrice(Number(item.price_snapshot))} each</small>
                  </div></div>
                  <div className="orders-detail-item-total"><strong>{formatPrice(Number(item.item_subtotal))}</strong>{item.type !== "combo" && reviewAction(selectedOrder, item)}</div>
                </div>
              ))}
            </div>
          </section>

          <section className="orders-detail-section">
            <h3>Bill summary</h3>
            <div className="orders-detail-bill">
              <div><span>Item subtotal</span><span>{formatPrice(Number(selectedOrder.subtotal))}</span></div>
              <div><span>Delivery fee</span><span>{formatPrice(Number(selectedOrder.delivery_fee))}</span></div>
              {Number(selectedOrder.delivery_discount) > 0 && <div className="orders-discount"><span>Delivery savings</span><span>−{formatPrice(Number(selectedOrder.delivery_discount))}</span></div>}
              <div><span>Platform fee</span><span>{formatPrice(Number(selectedOrder.platform_fee))}</span></div>
              <div><span>Packaging charges</span><span>{formatPrice(Number(selectedOrder.packaging_fee))}</span></div>
              <div><span>Tax</span><span>{formatPrice(Number(selectedOrder.tax_amount))}</span></div>
              {Number(selectedOrder.discount) > 0 && <div className="orders-discount"><span>Coupon discount{selectedOrder.coupon_code ? ` (${selectedOrder.coupon_code})` : ""}</span><span>−{formatPrice(Number(selectedOrder.discount))}</span></div>}
              {Number(selectedOrder.tip) > 0 && <div><span>Rider tip</span><span>{formatPrice(Number(selectedOrder.tip))}</span></div>}
              <div className="orders-detail-total"><strong>Order total</strong><strong>{formatPrice(Number(selectedOrder.total_amount))}</strong></div>
            </div>
          </section>

          <div className="orders-detail-grid">
            <section className="orders-detail-section">
              <h3>Delivery</h3>
              <p><strong>{selectedOrder.customer_name}</strong> · {selectedOrder.phone}</p>
              {selectedOrder.delivery_option === "pickup" ? <p>Restaurant pickup</p> : <><p>{selectedOrder.address}<br />{selectedOrder.city}, {selectedOrder.pincode}</p><p>Delivery option: <strong>{selectedOrder.delivery_option === "eco" ? "Eco / Saver" : "Standard"}</strong></p></>}
              <p>Instructions: <strong>{selectedOrder.delivery_instructions || "None"}</strong></p>
              {selectedOrder.no_cutlery && <p>No cutlery requested</p>}
            </section>
            <section className="orders-detail-section">
              <h3>Payment</h3>
              <p>{paymentName(selectedOrder.payment_method)}</p>
              <p>Payment status: <strong>{selectedOrder.payment_status}</strong></p>
            </section>
          </div>

          {selectedOrder.payment_method === "COD" && ["Delivered", "Completed"].includes(selectedOrder.status) && <section className="orders-detail-section orders-refund-section"><h3>Refund requests</h3><p>Cash on Delivery refunds are reviewed separately. Approval does not transfer money; any manual compensation is recorded with its reference.</p>{refundRequests.map((refund) => <p className="orders-refund-status" key={refund.id}>Request #{refund.id} · {formatPrice(Number(refund.amount))} · <strong>{refund.status.replaceAll("_", " ")}</strong></p>)}{!refundRequests.some((refund) => !["rejected"].includes(refund.status)) && <form onSubmit={submitRefundRequest}><label>Requested amount (₹)<input required type="number" min="0.01" max={selectedOrder.total_amount} step="0.01" value={refundForm.amount} onChange={(event) => setRefundForm({ ...refundForm, amount: event.target.value })} /></label><label>Reason<textarea required minLength={3} maxLength={500} rows="3" value={refundForm.reason} onChange={(event) => setRefundForm({ ...refundForm, reason: event.target.value })} /></label><button type="submit" className="orders-cancel-button" disabled={refundBusy}>{refundBusy ? "Submitting…" : "Submit refund request"}</button></form>}</section>}

          {selectedOrder.status === "Pending" && (
            <button type="button" className="orders-cancel-button" onClick={() => { setCancelReason(""); setConfirmCancel(true); }} disabled={cancelLoading}>
              Cancel order
            </button>
          )}
          {REORDERABLE_ORDER_STATUSES.has(selectedOrder.status) && <button type="button" className="orders-detail-button orders-reorder-button" onClick={() => void reorder(selectedOrder)} disabled={reorderLoadingId !== null}>{reorderLoadingId === selectedOrder.id ? "Rebuilding your cart…" : "Reorder"}</button>}
        </article>
      )}

      {!loading && !error && !selectedOrder && !detailsLoading && orders.length === 0 && (
        <div className="orders-empty">
          <span aria-hidden="true">🍽️</span>
          <EmptyState title="No orders yet" action={<button type="button" className="protected-route-login" onClick={onBack}>Browse menu</button>}>Your next delicious meal is waiting to be discovered.</EmptyState>
        </div>
      )}
      {!loading && !error && !selectedOrder && orders.length > 0 && (
        <div className="orders-list">
          {orders.map((order) => (
            <article className="orders-card" key={order.id}>
              <div className="orders-card-top">
                <div><span className="orders-id">Order #{order.id}</span><time dateTime={order.created_at}>{formatDate(order.created_at)}</time></div>
                <span className={statusClass(order.status)}>{order.status}</span>
              </div>
              <div className="orders-card-tracking"><OrderTimeline status={order.status} deliveryOption={order.delivery_option} order={order} compact /></div>
              <p className="orders-delivery-preview">Delivering to {order.address}, {order.city} {order.pincode}</p>
              <ul className="orders-item-list">
                {order.items.map((item) => <li key={item.id} className="orders-list-item-review"><div className="orders-list-item-copy"><img src={item.food_image || "/food-placeholder.svg"} alt="" onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = "/food-placeholder.svg"; }} /><span>{item.quantity} × {item.food_name_snapshot}{item.type === "combo" && item.items?.length > 0 ? ` · Includes ${item.items.map((part) => `${part.quantity} × ${part.name}`).join(", ")}` : ""}</span></div><span>{formatPrice(Number(item.item_subtotal))}</span>{item.type !== "combo" && reviewAction(order, item)}</li>)}
              </ul>
              <div className="orders-card-bottom"><span>{paymentName(order.payment_method)}</span><strong>{formatPrice(Number(order.total_amount))}</strong></div>
              <button type="button" className="orders-detail-button" onClick={() => void viewDetails(order.id)} disabled={detailsLoading}>
                {detailsLoading ? "Loading details…" : "View details"}
              </button>
              {REORDERABLE_ORDER_STATUSES.has(order.status) && <button type="button" className="orders-detail-button orders-reorder-button" onClick={() => void reorder(order)} disabled={reorderLoadingId !== null}>{reorderLoadingId === order.id ? "Rebuilding your cart…" : "Reorder"}</button>}
            </article>
          ))}
        </div>
      )}

      {detailsLoading && !selectedOrder && <p className="orders-message" role="status">Loading order details…</p>}
      {detailsError && !selectedOrder && <p className="orders-message orders-error" role="alert">{detailsError}</p>}

      {confirmCancel && selectedOrder && (
        <div className="orders-confirm-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && !cancelLoading && setConfirmCancel(false)}>
          <section className="orders-confirm-modal" role="dialog" aria-modal="true" aria-labelledby="cancel-order-title">
            <h2 id="cancel-order-title">Cancel this order?</h2>
            <p>Order #{selectedOrder.id} is still pending. Once cancelled, it cannot be restored.</p>
            <label className="orders-cancel-reason">Reason for cancellation<textarea rows="3" maxLength={500} required value={cancelReason} onChange={(event) => setCancelReason(event.target.value)} placeholder="Tell us why you are cancelling" /></label>
            {actionError && <p className="orders-error" role="alert">{actionError}</p>}
            <div className="orders-confirm-actions">
              <button type="button" onClick={() => setConfirmCancel(false)} disabled={cancelLoading}>Keep order</button>
              <button type="button" className="orders-cancel-button" onClick={() => void cancelSelectedOrder()} disabled={cancelLoading || cancelReason.trim().length < 3}>
                {cancelLoading ? "Cancelling…" : "Confirm cancellation"}
              </button>
            </div>
          </section>
        </div>
      )}
      {reviewTarget && <ReviewDialog
        key={`${reviewTarget.orderId}:${reviewTarget.foodId}`}
        orderId={reviewTarget.orderId}
        foodId={reviewTarget.foodId}
        foodName={reviewTarget.foodName}
        review={reviewTarget.review}
        onClose={() => setReviewTarget(null)}
        onSaved={async () => {
          await refreshMyReviews();
          await loadOrders({ silent: true, force: true });
        }}
      />}
    </section>
  );
}

export default MyOrders;
