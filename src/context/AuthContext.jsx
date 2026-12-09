import { createContext, useContext, useEffect, useState } from "react";

const AuthContext = createContext(null);
const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => {
    try {
      return sessionStorage.getItem("token");
    } catch {
      return null;
    }
  });

  const [user, setUser] = useState(() => {
    try {
      const storedUser = sessionStorage.getItem("user");
      return storedUser ? JSON.parse(storedUser) : null;
    } catch {
      try {
        localStorage.removeItem("user");
      } catch {
        // Browser storage may be unavailable.
      }
      return null;
    }
  });

  useEffect(() => {
    // Remove legacy shared-origin credentials after switching to per-tab sessions.
    try {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
    } catch {
      // Storage may be unavailable.
    }
  }, []);

  const login = (newToken, newUser) => {
    try {
      sessionStorage.setItem("token", newToken);
      sessionStorage.setItem("user", JSON.stringify(newUser));
    } catch {
      // Keep the in-memory session available if storage is unavailable.
    }

    setToken(newToken);
    setUser(newUser);
  };

  const logout = async () => {
    const activeToken = token;
    if (activeToken) {
      try {
        await fetch(`${API_URL}/api/auth/logout`, {
          method: "POST",
          headers: { Authorization: `Bearer ${activeToken}` },
          signal: AbortSignal.timeout(2500),
        });
      } catch {
        // The local tab still signs out if the server cannot be reached.
      }
    }
    try {
      sessionStorage.removeItem("token");
      sessionStorage.removeItem("user");
    } catch {
      // Keep logout available if storage is unavailable.
    }

    setToken(null);
    setUser(null);
  };

  const value = {
    token,
    user,
    isAuthenticated: Boolean(token && user),
    login,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }

  return context;
}
