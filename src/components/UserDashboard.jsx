import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext.jsx";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export default function UserDashboard({ onBack, onOrders, onLogout }) {
  const { token } = useAuth();
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${API_URL}/api/profile`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
    }).then(async (response) => {
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message || "Could not load your profile.");
      setProfile(result.user);
    }).catch((requestError) => {
      if (requestError.name !== "AbortError") setError(requestError.message);
    });
    return () => controller.abort();
  }, [token]);

  return (
    <main className="user-dashboard">
      <header className="user-dashboard-header">
        <a className="user-dashboard-brand" href="/" onClick={(event) => { event.preventDefault(); onBack(); }}>foodie<span>.</span></a>
        <button type="button" className="user-dashboard-logout" onClick={onLogout}>Sign out</button>
      </header>
      <div className="user-dashboard-content">
        <p className="user-dashboard-eyebrow">YOUR FOODIE ACCOUNT</p>
        <h1>My account</h1>
        <p className="user-dashboard-intro">Your details, orders, and everything you need for your next meal.</p>
        {error && <p className="user-dashboard-error" role="alert">{error}</p>}
        <section className="user-profile-card" aria-labelledby="user-profile-title">
          <div className="user-profile-avatar">{(profile?.name || "F").trim().charAt(0).toUpperCase()}</div>
          <div><p className="user-dashboard-eyebrow">PROFILE</p><h2 id="user-profile-title">{profile?.name || "Loading profile…"}</h2><p>{profile?.email || " "}</p></div>
        </section>
        <div className="user-dashboard-actions">
          <button type="button" onClick={onOrders}><span aria-hidden="true">▤</span><strong>Order history</strong><small>Track orders and manage your reviews</small><b aria-hidden="true">→</b></button>
          <button type="button" onClick={onBack}><span aria-hidden="true">⌕</span><strong>Browse the menu</strong><small>Find something delicious to order</small><b aria-hidden="true">→</b></button>
        </div>
      </div>
    </main>
  );
}

