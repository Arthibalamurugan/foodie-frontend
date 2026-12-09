import { forwardRef, useEffect } from "react";

export function Button({ variant = "primary", loading = false, loadingText = "Loading…", className = "", disabled, children, ...props }) {
  const classes = `foodie-button foodie-button-${variant}${className ? ` ${className}` : ""}`;
  return (
    <button className={classes} disabled={disabled || loading} aria-busy={loading} {...props}>
      {loading ? loadingText : children}
    </button>
  );
}

export const IconButton = forwardRef(function IconButton({ label, className = "", children, ...props }, ref) {
  return (
    <button ref={ref} type="button" className={`foodie-icon-button${className ? ` ${className}` : ""}`} aria-label={label} {...props}>
      {children}
    </button>
  );
});

export function Toast({ tone = "info", children, onDismiss, duration = 5000 }) {
  useEffect(() => {
    if (!onDismiss || duration <= 0) return undefined;
    const timer = window.setTimeout(onDismiss, duration);
    return () => window.clearTimeout(timer);
  }, [onDismiss, duration]);
  return (
    <div className={`foodie-toast foodie-toast-${tone}`} role="status" aria-live="polite">
      <span>{children}</span>
      {onDismiss && <IconButton label="Dismiss notification" onClick={onDismiss}>×</IconButton>}
    </div>
  );
}

export function Skeleton({ variant = "text", className = "" }) {
  return <span className={`foodie-skeleton foodie-skeleton-${variant}${className ? ` ${className}` : ""}`} aria-hidden="true" />;
}

export function EmptyState({ title, children, action }) {
  return (
    <div className="foodie-empty-state" role="status">
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ title = "Something went wrong", children, onRetry }) {
  return (
    <div className="foodie-error-state" role="alert">
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {onRetry && <Button variant="secondary" type="button" onClick={onRetry}>Retry</Button>}
    </div>
  );
}
