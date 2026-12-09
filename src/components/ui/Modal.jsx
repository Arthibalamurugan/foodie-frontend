import { useEffect, useId, useRef } from "react";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function getModalFocusableElements(root) {
  return root ? [...root.querySelectorAll(FOCUSABLE)].filter((element) => !element.hasAttribute("hidden")) : [];
}

export function wrapModalFocus(root, event) {
  if (event.key !== "Tab") return false;
  const elements = getModalFocusableElements(root);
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

export default function Modal({
  open = true,
  title,
  titleId,
  onClose,
  children,
  className = "",
  backdropClassName = "",
  closeOnBackdrop = true,
  closeOnEscape = true,
  initialFocusRef,
  labelledBy,
}) {
  const generatedTitleId = useId();
  const dialogTitleId = titleId || labelledBy || `modal-title-${generatedTitleId}`;
  const dialogRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;
    const trigger = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusTarget = initialFocusRef?.current
      || dialogRef.current?.querySelector("[data-modal-initial-focus]")
      || getModalFocusableElements(dialogRef.current)[0]
      || dialogRef.current;
    focusTarget?.focus();

    const handleKeyDown = (event) => {
      if (closeOnEscape && event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current?.();
        return;
      }
      wrapModalFocus(dialogRef.current, event);
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      if (trigger instanceof HTMLElement) trigger.focus();
    };
  }, [open, closeOnEscape, initialFocusRef]);

  if (!open) return null;
  return (
    <div
      className={`foodie-modal-backdrop ${backdropClassName}`.trim()}
      role="presentation"
      onMouseDown={(event) => {
        if (closeOnBackdrop && event.target === event.currentTarget) onClose?.();
      }}
    >
      <section
        ref={dialogRef}
        className={`foodie-modal ${className}`.trim()}
        role="dialog"
        aria-modal="true"
        aria-labelledby={dialogTitleId}
        tabIndex={-1}
      >
        {title ? <h2 id={dialogTitleId}>{title}</h2> : labelledBy ? null : null}
        {children}
      </section>
    </div>
  );
}
