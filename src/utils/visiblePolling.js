export function startVisiblePolling({
  callback,
  intervalMs,
  shouldPoll = () => true,
  backoffAfterErrors = false,
  maxBackoffMs = 120_000,
  documentTarget = globalThis.document,
  timerTarget = globalThis.window,
}) {
  let active = true;
  let pendingController = null;
  let consecutiveErrors = 0;
  let scheduledTimer = null;

  async function poll() {
    if (!active || !shouldPoll() || documentTarget.visibilityState !== "visible" || pendingController) return;
    const controller = new AbortController();
    pendingController = controller;
    try {
      await callback(controller.signal);
      consecutiveErrors = 0;
      if (backoffAfterErrors) scheduleNext();
    } catch {
      consecutiveErrors += 1;
      if (backoffAfterErrors) scheduleNext();
    } finally {
      if (pendingController === controller) pendingController = null;
    }
  }

  function scheduleNext() {
    if (!backoffAfterErrors || !active || scheduledTimer) return;
    const delay = consecutiveErrors === 0
      ? intervalMs
      : Math.min(maxBackoffMs, intervalMs * (2 ** Math.min(consecutiveErrors - 1, 4)));
    scheduledTimer = timerTarget.setTimeout(() => {
      scheduledTimer = null;
      if (shouldPoll()) void poll();
    }, delay);
  }

  const onVisibilityChange = () => {
    if (documentTarget.visibilityState === "visible" && shouldPoll()) void poll();
  };
  const timer = backoffAfterErrors
    ? null
    : timerTarget.setInterval(() => void poll(), intervalMs);
  if (backoffAfterErrors) scheduleNext();
  documentTarget.addEventListener("visibilitychange", onVisibilityChange);

  return () => {
    active = false;
    if (timer !== null) timerTarget.clearInterval(timer);
    if (scheduledTimer) timerTarget.clearTimeout(scheduledTimer);
    documentTarget.removeEventListener("visibilitychange", onVisibilityChange);
    pendingController?.abort();
  };
}
