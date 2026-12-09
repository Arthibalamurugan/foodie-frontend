export function getFocusableElements(root, selector = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])') {
  if (!root) return [];
  return [...root.querySelectorAll(selector)].filter((element) => !element.hasAttribute("hidden"));
}

export function handleModalKeyDown(root, event, onEscape) {
  if (event.key === "Escape") {
    onEscape?.();
    return true;
  }
  if (event.key !== "Tab") return false;
  const elements = getFocusableElements(root);
  if (!elements.length) {
    event.preventDefault();
    root?.focus();
    return true;
  }
  const first = elements[0];
  const last = elements[elements.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
    return true;
  }
  if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
    return true;
  }
  return false;
}
