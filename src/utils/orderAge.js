export function isValidOrderTimestamp(value) {
  if (value === null || value === undefined || value === "") return false;
  if (!(typeof value === "string" || typeof value === "number" || value instanceof Date)) return false;
  return Number.isFinite(new Date(value).getTime());
}

export function formatOrderAge(value, now = Date.now()) {
  if (!isValidOrderTimestamp(value)) return "Time unavailable";

  const createdAt = new Date(value).getTime();
  const currentTime = now instanceof Date ? now.getTime() : Number(now);
  if (!Number.isFinite(currentTime)) return "Time unavailable";

  const minutes = Math.max(0, Math.floor((currentTime - createdAt) / 60_000));
  if (minutes === 0) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr${hours === 1 ? "" : "s"} ago`;

  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}
