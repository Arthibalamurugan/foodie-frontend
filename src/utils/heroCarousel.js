function slideCount(value) {
  return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

export function clampHeroSlideIndex(index, count) {
  const total = slideCount(count);
  if (!total || !Number.isFinite(index)) return 0;
  return Math.min(Math.max(Math.floor(index), 0), total - 1);
}

export function nextHeroSlideIndex(index, count) {
  const total = slideCount(count);
  return total ? (clampHeroSlideIndex(index, total) + 1) % total : 0;
}

export function previousHeroSlideIndex(index, count) {
  const total = slideCount(count);
  return total ? (clampHeroSlideIndex(index, total) - 1 + total) % total : 0;
}

export function nextAvailableHeroSlideIndex(index, count, failedIndexes = new Set()) {
  const total = slideCount(count);
  if (total <= 1) return null;
  const current = clampHeroSlideIndex(index, total);
  for (let offset = 1; offset < total; offset += 1) {
    const candidate = (current + offset) % total;
    if (!failedIndexes.has(candidate)) return candidate;
  }
  return null;
}

export function previousAvailableHeroSlideIndex(index, count, failedIndexes = new Set()) {
  const total = slideCount(count);
  if (total <= 1) return null;
  const current = clampHeroSlideIndex(index, total);
  for (let offset = 1; offset < total; offset += 1) {
    const candidate = (current - offset + total) % total;
    if (!failedIndexes.has(candidate)) return candidate;
  }
  return null;
}
