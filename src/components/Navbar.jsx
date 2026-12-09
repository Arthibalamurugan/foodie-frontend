import { useState } from "react";
import { FaSearch, FaShoppingBag, FaBars, FaTimes } from "react-icons/fa";

function Navbar({ cartCount, openCart, openAuth, openOrders, openProfile, navigateHomeSection, user, onLogout }) {
  const [menuOpen, setMenuOpen] = useState(false);

  function goToSection(event, section) {
    setMenuOpen(false);
    if (navigateHomeSection) {
      event.preventDefault();
      navigateHomeSection(section);
    }
  }

  function focusSearch() {
    setMenuOpen(false);
    document.getElementById("menu")?.scrollIntoView({ behavior: "smooth" });
    document.getElementById("food-search")?.focus({ preventScroll: true });
  }

  return (
    <nav className="navbar" aria-label="Main">
      <a className="logo" href="/" onClick={(event) => { event.preventDefault(); navigateHomeSection("home"); }}>
        foodie<span>.</span>
      </a>

      {/* Add Restaurants / About links here once those sections exist */}
      <div className={`nav-links ${menuOpen ? "open" : ""}`} id="nav-links">
        <a href="#home" onClick={(event) => goToSection(event, "home")}>Home</a>
        <a href="#menu" onClick={(event) => goToSection(event, "menu")}>Menu</a>
        <a href="#about" onClick={(event) => goToSection(event, "about")}>About</a>
        {user && <button className="nav-account-link" onClick={() => { setMenuOpen(false); openOrders(); }}>My orders</button>}
        {user?.role === "user" && <button className="nav-account-link" onClick={() => { setMenuOpen(false); openProfile(); }}>My account</button>}
        
      </div>

      <div className="nav-right">
        <button className="nav-icon-btn" onClick={focusSearch} aria-label="Search menu">
          <FaSearch className="nav-icon" aria-hidden="true" />
        </button>

        <button
          className="cart-icon"
          onClick={openCart}
          aria-label={`Open cart, ${cartCount} ${cartCount === 1 ? "item" : "items"}`}
        >
          <FaShoppingBag className="nav-icon" aria-hidden="true" />
          {cartCount > 0 && <span className="cart-count">{cartCount}</span>}
        </button>

        <button className="login-btn" onClick={user ? onLogout : openAuth} aria-label={user ? "Sign out" : "Open login"}>{user ? `Hi, ${user.name.split(" ")[0]} Â· Sign out` : "Login"}</button>

        <button
          className="menu-toggle"
          onClick={() => setMenuOpen((open) => !open)}
          aria-expanded={menuOpen}
          aria-controls="nav-links"
          aria-label={menuOpen ? "Close menu" : "Open menu"}
        >
          {menuOpen ? <FaTimes aria-hidden="true" /> : <FaBars aria-hidden="true" />}
        </button>
      </div>
    </nav>
  );
}

export default Navbar;

