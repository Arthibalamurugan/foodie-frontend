export const OPENING_DAYS = [
  ["Mon", "Monday"],
  ["Tue", "Tuesday"],
  ["Wed", "Wednesday"],
  ["Thu", "Thursday"],
  ["Fri", "Friday"],
  ["Sat", "Saturday"],
  ["Sun", "Sunday"],
];

export function toMinutes(time) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time || "");
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

export function to12Hour(time) {
  const minutes = toMinutes(time);
  if (minutes === null) return "";
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  return `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${hour >= 12 ? "PM" : "AM"}`;
}

export function to24Hour(time) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(time || "") ? time : "";
}

export function normalizeOpeningHours(openingHours) {
  const source = openingHours && typeof openingHours === "object" ? openingHours : {};
  return Object.fromEntries(OPENING_DAYS.map(([key]) => [
    key,
    Array.isArray(source[key])
      ? source[key].filter((slot) => slot && /^([01]\d|2[0-3]):[0-5]\d$/.test(slot.open) && /^([01]\d|2[0-3]):[0-5]\d$/.test(slot.close))
        .map((slot) => ({ open: slot.open, close: slot.close }))
      : [],
  ]));
}

export function validateOpeningHours(openingHours) {
  const schedule = normalizeOpeningHours(openingHours);
  for (const [key, dayName] of OPENING_DAYS) {
    const slots = schedule[key];
    const ordered = [];
    for (let index = 0; index < slots.length; index += 1) {
      const slot = slots[index];
      const open = toMinutes(slot.open);
      const close = toMinutes(slot.close);
      if (open === null || close === null) return `${dayName}: choose valid opening and closing times.`;
      if (open >= close) return `${dayName}: closing time must be later than opening time for Slot ${index + 1}.`;
      ordered.push({ open, close, index });
    }
    ordered.sort((first, second) => first.open - second.open);
    for (let index = 1; index < ordered.length; index += 1) {
      if (ordered[index].open < ordered[index - 1].close) {
        return `${dayName}: Slot ${ordered[index].index + 1} overlaps another time slot.`;
      }
    }
  }
  return "";
}
