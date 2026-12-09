import { isValidOrderTimestamp } from "./orderAge.js";

const ALTERNATE_TERMINAL_STATUSES = new Set(["Cancelled", "Rejected"]);

const STATUS_DESCRIPTIONS = {
  Pending: "Order received and awaiting confirmation.",
  Confirmed: "The restaurant confirmed the order.",
  Preparing: "The kitchen is preparing the order.",
  Ready: "Preparation is complete.",
  "Out for Delivery": "The order is on its way.",
  Delivered: "The order was delivered.",
  Cancelled: "The order was cancelled.",
  Rejected: "The restaurant could not accept this order.",
};

export function buildOrderTimelineEntries(order, statusTransitions) {
  const entries = [];
  if (order.created_at) {
    entries.push({
      status: "Pending",
      label: "Order placed",
      description: STATUS_DESCRIPTIONS.Pending,
      timestamp: isValidOrderTimestamp(order.created_at) ? order.created_at : null,
    });
  }

  for (const event of Array.isArray(order.status_history) ? order.status_history : []) {
    if (typeof event.to_status !== "string") continue;
    entries.push({
      status: event.to_status,
      label: event.to_status,
      description: STATUS_DESCRIPTIONS[event.to_status] || "",
      timestamp: isValidOrderTimestamp(event.created_at) ? event.created_at : null,
    });
  }

  if (typeof order.status === "string" && entries[entries.length - 1]?.status !== order.status) {
    entries.push({
      status: order.status,
      label: order.status,
      description: STATUS_DESCRIPTIONS[order.status] || "",
      timestamp: null,
    });
  }

  const currentIndex = entries.length && entries[entries.length - 1].status === order.status
    ? entries.length - 1
    : -1;
  const timeline = entries.map((entry, index) => ({
    ...entry,
    state: index === currentIndex ? "current" : "completed",
    isCurrent: index === currentIndex,
  }));

  let nextStatus = order.status;
  const upcomingStatuses = new Set([nextStatus]);
  while (typeof nextStatus === "string" && !ALTERNATE_TERMINAL_STATUSES.has(nextStatus) && nextStatus !== "Delivered") {
    const upcoming = (statusTransitions[nextStatus] || [])
      .find((status) => !ALTERNATE_TERMINAL_STATUSES.has(status) && !upcomingStatuses.has(status));
    if (!upcoming) break;
    upcomingStatuses.add(upcoming);
    timeline.push({
      status: upcoming,
      label: upcoming,
      description: STATUS_DESCRIPTIONS[upcoming] || "",
      timestamp: null,
      state: "upcoming",
      isCurrent: false,
    });
    nextStatus = upcoming;
  }

  return timeline;
}
