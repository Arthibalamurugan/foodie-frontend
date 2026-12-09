function formatLocalDate(date) {
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function isValidDateInput(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return year >= 1000 && date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

export function resolveOrderDateRange(preset, customFrom = "", customTo = "", now = new Date()) {
  if (preset === "custom") {
    if ((customFrom && !isValidDateInput(customFrom)) || (customTo && !isValidDateInput(customTo))) {
      return { from: "", to: "", error: "Enter valid start and end dates." };
    }
    if (customFrom && customTo && customFrom > customTo) {
      return { from: "", to: "", error: "Start date must be on or before the end date." };
    }
    return { from: customFrom, to: customTo, error: "" };
  }
  if (preset === "all") return { from: "", to: "", error: "" };

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (preset === "today") {
    const date = formatLocalDate(today);
    return { from: date, to: date, error: "" };
  }
  if (preset === "yesterday") {
    today.setDate(today.getDate() - 1);
    const date = formatLocalDate(today);
    return { from: date, to: date, error: "" };
  }
  if (preset === "last7" || preset === "last30") {
    today.setDate(today.getDate() - (preset === "last7" ? 6 : 29));
    return { from: formatLocalDate(today), to: formatLocalDate(now), error: "" };
  }
  return { from: "", to: "", error: "Choose a valid date range." };
}
