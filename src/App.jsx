import { useState, useEffect, useCallback, useRef, lazy, Suspense } from "react";
import Navbar from "./components/Navbar";
import Hero from "./components/Hero";
import FoodSection from "./components/FoodSection";
import ClassicCombosSection from "./components/ClassicCombosSection.jsx";
import Cart from "./components/Cart";
import { LazyChunkBoundary, LazyChunkSkeleton } from "./components/LazyChunkBoundary.jsx";
import UserDashboard from "./components/UserDashboard";
import ProtectedRoute from "./components/ProtectedRoute";
import AuthPage from "./components/AuthPage";
import AboutSection from "./components/AboutSection";
import Testimonials from "./components/Testimonials";
import Footer from "./components/Footer";
import { useAuth } from "./context/AuthContext.jsx";
import { acceptCartPrice, addCartItem, changeCartItemQuantity, createCartItem, createComboCartItem, getCartSubtotal, parseCartStorage, removeCartItem, revalidateCartWithApi } from "./utils/cart.js";
import { formatPrice } from "./utils/format.js";
import { Button, Toast } from "./components/ui/UIComponents.jsx";
import "./App.css";

const Checkout = lazy(() => import("./components/Checkout.jsx"));
const MyOrders = lazy(() => import("./components/MyOrders.jsx"));

const CART_KEY = "foodie-cart";
const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

function resolveRoute(pathname) {
  if (pathname === "/login") return { page: "auth", authMode: "login" };
  if (pathname === "/register") return { page: "auth", authMode: "signup" };
  if (pathname === "/reset-password") return { page: "auth", authMode: "reset" };
  if (pathname === "/profile") return { page: "profile" };
  if (pathname === "/my-orders") return { page: "orders" };
  if (pathname === "/menu") return { page: "home", section: "menu" };
  if (pathname === "/cart") return { page: "cart" };
  if (pathname === "/checkout") return { page: "checkout" };
  return { page: "home" };
}

function loadCart() {
  try { return parseCartStorage(sessionStorage.getItem(CART_KEY)); }
  catch { return []; }
}

function App() {
  const { user, logout, isAuthenticated } = useAuth();
  const [cart, setCart] = useState(loadCart);
  const [restaurantStatus, setRestaurantStatus] = useState(null);
  const [route, setRoute] = useState(() => resolveRoute(window.location.pathname));
  const [cartOpen, setCartOpen] = useState(() => window.location.pathname === "/cart");
  const [checkoutOpen, setCheckoutOpen] = useState(() => window.location.pathname === "/checkout");
  const [cartValidationIssues, setCartValidationIssues] = useState([]);
  const [cartValidationLoading, setCartValidationLoading] = useState(false);
  const [cartValidationError, setCartValidationError] = useState("");
  const [toast, setToast] = useState(null);
  const toastSequence = useRef(0);

  const showToast = useCallback((message) => {
    toastSequence.current += 1;
    setToast({ id: toastSequence.current, message });
  }, []);
  const dismissToast = useCallback(() => setToast(null), []);

  const revalidateCart = useCallback(async (options = {}, cartToValidate = cart) => {
    if (!cartToValidate.length) {
      setCartValidationIssues([]);
      setCartValidationError("");
      return [];
    }
    setCartValidationLoading(true);
    setCartValidationError("");
    try {
      const issues = await revalidateCartWithApi(cartToValidate, API_URL, globalThis.fetch, options);
      setCartValidationIssues(issues);
      return issues;
    } catch (error) {
      setCartValidationIssues([]);
      setCartValidationError(error.message || "Could not verify your cart. Try again.");
      return null;
    } finally {
      setCartValidationLoading(false);
    }
  }, [cart]);

  useEffect(() => {
    if (cartOpen || checkoutOpen) void revalidateCart();
  }, [cartOpen, checkoutOpen, revalidateCart]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    let requestSequence = 0;
    const loadAvailability = async () => {
      const requestId = ++requestSequence;
      try {
        const response = await fetch(`${API_URL}/api/config`, { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error("Could not load restaurant availability.");
        const result = await response.json();
        if (active && requestId === requestSequence) setRestaurantStatus(result.config?.restaurant_status || "Closed");
      } catch (error) {
        if (active && requestId === requestSequence && error.name !== "AbortError") setRestaurantStatus("Unavailable");
      }
    };
    void loadAvailability();
    const timer = window.setInterval(() => void loadAvailability(), 15_000);
    return () => { active = false; controller.abort(); window.clearInterval(timer); };
  }, []);

  function navigate(path) {
    if (window.location.pathname !== path) window.history.pushState({}, "", path);
    setRoute(resolveRoute(path));
    setCartOpen(path === "/cart");
    setCheckoutOpen(path === "/checkout");
  }

  useEffect(() => {
    const handlePopState = () => {
      setRoute(resolveRoute(window.location.pathname));
      setCartOpen(window.location.pathname === "/cart");
      setCheckoutOpen(window.location.pathname === "/checkout");
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  useEffect(() => {
    if (route.section) window.setTimeout(() => document.getElementById(route.section)?.scrollIntoView({ behavior: "smooth" }), 0);
  }, [route]);

  useEffect(() => {
    try { sessionStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch { /* Session storage may be unavailable. */ }
  }, [cart]);

  useEffect(() => { window.scrollTo(0, 0); }, [checkoutOpen]);

  function addToCart(food, customization = null) {
    const item = createCartItem(food, customization);
    if (!item) return false;
    setCart((previousCart) => addCartItem(previousCart, item));
    showToast(`${food.name} added to your cart.`);
    return true;
  }

  function addComboToCart(combo, quantity = 1) {
    const item = createComboCartItem(combo, quantity);
    if (!item) return false;
    setCart((previousCart) => addCartItem(previousCart, item));
    showToast(`${combo.name} added to your cart.`);
    return true;
  }

  function changeQuantity(cartItemId, delta) {
    setCart((previousCart) => changeCartItemQuantity(previousCart, cartItemId, delta));
  }

  function removeItem(cartItemId) {
    const removedItem = cart.find((item) => item.cartItemId === cartItemId);
    setCart((previousCart) => removeCartItem(previousCart, cartItemId));
    setCartValidationIssues((current) => current.filter((issue) => issue.cartItemId !== cartItemId));
    if (removedItem) showToast(`${removedItem.name} removed from your cart.`);
  }

  function acceptPrice(cartItemId, issue) {
    setCart((previousCart) => acceptCartPrice(previousCart, cartItemId, issue));
    setCartValidationIssues((current) => current.filter((entry) => entry.cartItemId !== cartItemId));
  }

  const cartCount = cart.reduce((total, item) => total + item.quantity, 0);
  const handleOrderPlaced = useCallback(() => setCart([]), []);

  function navigateHomeSection(section) {
    navigate("/");
    window.setTimeout(() => document.getElementById(section)?.scrollIntoView({ behavior: "smooth" }), 0);
  }

  async function handleLogout() {
    await logout();
    navigate("/");
  }

  if (checkoutOpen || route.page === "checkout") {
    return <LazyChunkBoundary><Suspense fallback={<LazyChunkSkeleton label="Loading checkout" />}><Checkout
      cart={cart}
      changeQuantity={changeQuantity}
      goBack={() => navigate("/")}
      onOrderPlaced={handleOrderPlaced}
      cartValidationIssues={cartValidationIssues}
      cartValidationLoading={cartValidationLoading}
      cartValidationError={cartValidationError}
      revalidateCart={revalidateCart}
      acceptCartPrice={(cartItemId, issue) => acceptPrice(cartItemId, issue)}
    /></Suspense></LazyChunkBoundary>;
  }

  if (route.page === "auth") {
    return <AuthPage initialMode={route.authMode} requiredRole="user" onClose={() => navigate("/")} onAuthenticated={() => navigate("/")} onNavigate={navigate} />;
  }

  if (route.page === "profile") {
    return <ProtectedRoute onLoginRequired={() => navigate("/login")}>
      <UserDashboard onBack={() => navigate("/")} onOrders={() => navigate("/my-orders")} onLogout={handleLogout} />
    </ProtectedRoute>;
  }

  return <>
    <Navbar
      cartCount={cartCount}
      openCart={() => navigate("/cart")}
      openAuth={() => navigate("/login")}
      openProfile={() => navigate("/profile")}
      openOrders={() => navigate("/my-orders")}
      navigateHomeSection={navigateHomeSection}
      user={isAuthenticated ? user : null}
      onLogout={handleLogout}
    />
    {toast && <Toast key={toast.id} tone="success" onDismiss={dismissToast}>{toast.message}</Toast>}
    {restaurantStatus && restaurantStatus !== "Open" && <aside className={`restaurant-home-availability ${restaurantStatus.toLowerCase()}`} role="status">
      <strong>{restaurantStatus === "Offline" ? "Restaurant currently offline" : restaurantStatus === "Paused" ? "Ordering temporarily paused" : restaurantStatus === "Closed" ? "Restaurant currently closed" : "Availability unavailable"}</strong>
      <span>{restaurantStatus === "Offline" ? "You can browse the menu; new orders are unavailable right now." : restaurantStatus === "Paused" ? "Please check back soon to place an order." : restaurantStatus === "Closed" ? "Ordering will be available during configured opening hours." : "Please refresh the page before placing an order."}</span>
    </aside>}
    {route.page === "orders" ? (
      <ProtectedRoute onLoginRequired={() => navigate("/login")}><LazyChunkBoundary><Suspense fallback={<LazyChunkSkeleton label="Loading your orders" />}><MyOrders onBack={() => navigate("/")} cart={cart} setCart={setCart} revalidateCart={revalidateCart} showToast={showToast} /></Suspense></LazyChunkBoundary></ProtectedRoute>
    ) : <main className={route.page === "home" && cartCount > 0 ? "has-mobile-cart-bar" : ""}><Hero /><ClassicCombosSection addToCart={addComboToCart} /><FoodSection addToCart={addToCart} /><AboutSection /><Testimonials /><Footer /></main>}
    {!cartOpen && route.page === "home" && cartCount > 0 && <Button
      type="button"
      className="mobile-cart-bar"
      onClick={() => navigate("/cart")}
      aria-label={`View cart, ${cartCount} ${cartCount === 1 ? "item" : "items"}, ${formatPrice(getCartSubtotal(cart))}`}
    >
      <span>{cartCount} {cartCount === 1 ? "item" : "items"} · {formatPrice(getCartSubtotal(cart))}</span>
      <strong>View cart</strong>
    </Button>}
    {cartOpen && <Cart
      cart={cart}
      closeCart={() => navigate("/")}
      onBrowseMenu={() => navigateHomeSection("menu")}
      changeQuantity={changeQuantity}
      removeItem={removeItem}
      onCheckout={() => navigate("/checkout")}
      validationIssues={cartValidationIssues}
      validationLoading={cartValidationLoading}
      validationError={cartValidationError}
      revalidateCart={revalidateCart}
      acceptCartPrice={acceptPrice}
    />}
  </>;
}

export default App;
