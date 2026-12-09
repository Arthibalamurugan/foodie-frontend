import { useEffect, useRef } from "react";
import { FaTimes, FaTrash, FaPlus, FaMinus } from "react-icons/fa";
import { formatPrice } from "../utils/format";
import { getCartSubtotal } from "../utils/cart.js";
import Modal from "./ui/Modal.jsx";
import { Button, EmptyState, IconButton } from "./ui/UIComponents.jsx";

function Cart({ cart, closeCart, changeQuantity, removeItem, onCheckout, onBrowseMenu, validationIssues = [], validationLoading = false, validationError = "", revalidateCart, acceptCartPrice }) {
  const closeRef = useRef(null);
  const total = getCartSubtotal(cart);

  useEffect(() => {
    const previouslyFocused = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden"; // stop page scrolling behind the drawer
    closeRef.current?.focus();

    const onKeyDown = (e) => e.key === "Escape" && closeCart();
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
      previouslyFocused?.focus?.();
    };
  }, [closeCart]);

  return (
    <Modal
      open
      title="Your cart"
      titleId="cart-title"
      onClose={closeCart}
      backdropClassName="cart-overlay"
      className="cart-drawer"
      closeOnBackdrop
      initialFocusRef={closeRef}
    >
        <div className="cart-header">
          <IconButton
            ref={closeRef}
            className="close-cart"
            onClick={closeCart}
            label="Close cart"
          >
            <FaTimes aria-hidden="true" />
          </IconButton>
        </div>

        {cart.length === 0 ? (
          <EmptyState
            title="Your cart is empty"
            action={<Button type="button" onClick={onBrowseMenu}>Browse menu</Button>}
          >
            Add something from the menu to get started.
          </EmptyState>
        ) : (
          <>
            {(validationLoading || validationError || validationIssues.length > 0) && <div className="cart-validation" role="status">
              {validationLoading && <p>Checking your cart…</p>}
              {validationError && <p className="cart-validation-error" role="alert">{validationError}</p>}
              {validationIssues.map((issue) => <div className="cart-validation-item" key={issue.cartItemId}>
                <span>{issue.message}</span>
                <button type="button" onClick={() => removeItem(issue.cartItemId)}>Remove</button>
                {issue.type === "changed" && <button type="button" onClick={() => acceptCartPrice(issue.cartItemId, issue)}>Accept ₹{issue.currentPrice}</button>}
              </div>)}
              {!validationLoading && <button type="button" className="cart-revalidate" onClick={() => void revalidateCart?.()}>Check again</button>}
            </div>}
            <div className="cart-items">
              {cart.map((item) => (
                <div className="cart-item" key={item.cartItemId}>
                  <img src={item.image || "/food-placeholder.svg"} alt="" onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = "/food-placeholder.svg"; }} />

                  <div className="cart-item-info">
                    <h4>{item.name}</h4>
                    <p>{formatPrice(item.price)} each</p>
                    {item.type === "combo" && item.items?.length > 0 && <p className="cart-item-option">Includes: {item.items.map((part) => `${part.quantity} × ${part.name}`).join(", ")}</p>}
                    {item.selectedVariant && (
                      <p className="cart-item-option">Variant: {item.selectedVariant.name} ({formatPrice(item.selectedVariant.price)})</p>
                    )}
                    {item.selectedAddons?.length > 0 && (
                      <p className="cart-item-option">Add-ons: {item.selectedAddons.map((addon) => `${addon.name} (+${formatPrice(addon.price)})`).join(", ")}</p>
                    )}
                    <p className="cart-item-subtotal">Item total: {formatPrice(item.price * item.quantity)}</p>

                    <div className="quantity-controls">
                      <button
                        onClick={() => changeQuantity(item.cartItemId, -1)}
                        aria-label={`Decrease quantity of ${item.name}${item.selectedVariant ? ` ${item.selectedVariant.name}` : ""}`}
                      >
                        <FaMinus aria-hidden="true" />
                      </button>
                      <span aria-live="polite">{item.quantity}</span>
                      <button
                        onClick={() => changeQuantity(item.cartItemId, 1)}
                        aria-label={`Increase quantity of ${item.name}${item.selectedVariant ? ` ${item.selectedVariant.name}` : ""}`}
                      >
                        <FaPlus aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <button
                    className="remove-btn"
                    onClick={() => removeItem(item.cartItemId)}
                    aria-label={`Remove ${item.name}${item.selectedVariant ? ` ${item.selectedVariant.name}` : ""}`}
                  >
                    <FaTrash aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>

            <div className="cart-footer">
              <div className="total-row">
                <span>Total</span>
                <strong>{formatPrice(total)}</strong>
              </div>
              <button className="checkout-btn" onClick={onCheckout} disabled={validationLoading || validationIssues.length > 0 || Boolean(validationError)}>
                Proceed to checkout
              </button>
            </div>
          </>
        )}
    </Modal>
  );
}

export default Cart;
