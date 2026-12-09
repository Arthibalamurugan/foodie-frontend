import { useAuth } from "../context/AuthContext.jsx";

/**
 * Guards account-only page content in Foodie's state-based navigation.
 * Pass onLoginRequired to open the existing login screen when access is denied.
 */
function ProtectedRoute({ children, onLoginRequired, fallback, requiredRole = "user" }) {
  const { isAuthenticated, user } = useAuth();

  if (isAuthenticated && user?.role === requiredRole) return children;
  if (fallback) return fallback;

  const wrongRole = isAuthenticated && user?.role !== requiredRole;

  return (
    <main className="protected-route-block" aria-labelledby="protected-route-title">
      <div className="protected-route-card">
        <span aria-hidden="true" className="protected-route-icon">🔒</span>
        <p className="protected-route-eyebrow">YOUR FOODIE ACCOUNT</p>
        <h1 id="protected-route-title">{wrongRole ? "Customer account required" : "Please log in to continue"}</h1>
        <p>{wrongRole ? "This area is for customer accounts. Sign out of the current account and sign in as a customer to continue." : "This page is for signed-in Foodie members. Log in to pick up where you left off."}</p>
        {!wrongRole && onLoginRequired && (
          <button type="button" className="protected-route-login" onClick={onLoginRequired}>
            Go to login
          </button>
        )}
      </div>
    </main>
  );
}

export default ProtectedRoute;
