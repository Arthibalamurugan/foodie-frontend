export const ORDER_POLL_INTERVAL_MS = 10_000;

export const TRACKING_STEPS = [
  { status: "Pending", label: "Pending", icon: "1" },
  { status: "Confirmed", label: "Confirmed", icon: "✓" },
  { status: "Preparing", label: "Preparing", icon: "🍳" },
  { status: "Ready", label: "Ready", icon: "✓" },
];

const STATUS_TIMESTAMP_FIELDS = {
  Pending: ["created_at"],
  Confirmed: ["confirmed_at"],
  Preparing: ["preparing_at"],
  Ready: ["ready_at"],
  "Out for Delivery": ["out_for_delivery_at"],
  "Picked Up": ["picked_up_at"],
  Delivered: ["delivered_at"],
  Completed: ["completed_at"],
};

function timestampForStatus(order, status) {
  const history = Array.isArray(order?.status_history) ? order.status_history : [];
  const requestedStatus = status === "Delivered" && order?.status === "Completed" ? "Completed" : status;
  const event = history.find((entry) => (entry.to_status || entry.status) === requestedStatus);
  if (event?.created_at) return event.created_at;
  const fromMap = order?.status_timestamps?.[requestedStatus];
  if (fromMap) return fromMap;
  const field = STATUS_TIMESTAMP_FIELDS[requestedStatus]?.find((name) => order?.[name]);
  if (field) return order[field];
  return order?.status === requestedStatus ? order.updated_at || null : null;
}

export function getOrderTracking(status, deliveryOption = "standard", order = {}) {
  if (status === "Rejected") return { cancelled: false, rejected: true, reason: order.status_reason || "The restaurant could not accept this order.", steps: [] };
  if (status === "Cancelled") return { cancelled: true, rejected: false, reason: order.status_reason || "This order is no longer in progress.", steps: [] };
  const fulfillmentSteps = deliveryOption === "pickup"
    ? [...TRACKING_STEPS, { status: "Picked Up", label: "Picked Up", icon: "✓" }, { status: "Completed", label: "Delivered / Completed", icon: "✓" }]
    : [...TRACKING_STEPS, { status: "Out for Delivery", label: "Out for Delivery", icon: "🚚" }, { status: "Delivered", label: "Delivered / Completed", icon: "⌂" }];
  const activeIndex = status === "Completed" || status === "Delivered"
    ? fulfillmentSteps.length - 1
    : fulfillmentSteps.findIndex((step) => step.status === status);
  if (activeIndex < 0) return { cancelled: false, unknown: true, steps: [] };

  return {
    cancelled: false,
    rejected: false,
    unknown: false,
    steps: fulfillmentSteps.map((step, index) => ({
      ...step,
      timestamp: timestampForStatus(order, step.status),
      complete: index < activeIndex,
      active: index === activeIndex,
      upcoming: index > activeIndex,
    })),
  };
}
