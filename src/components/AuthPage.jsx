import { useEffect, useState } from "react";
import { useLayoutEffect, useRef } from "react";
import { FaEye, FaEyeSlash, FaArrowLeft, FaArrowRight } from "react-icons/fa";
import { GoogleLogin } from "@react-oauth/google";
import { useAuth } from "../context/AuthContext.jsx";
import { Button, ErrorState, Toast } from "./ui/UIComponents.jsx";
import { cooldownRemainingSeconds, customerPasswordHint, isValidCustomerResetPassword, isValidResetEmail, resetPasswordsMatch } from "../utils/passwordResetForm.js";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";
const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;
const AUTH_SLIDES = [
  {
    name: "Burger",
    image: "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=1600&q=90",
    alt: "Juicy gourmet burger served with fresh greens",
    script: <>A little joy<br />in every bite.</>,
    headline: <>Good food.<br /><em>Good mood.</em></>,
    caption: "Find your next favourite, from the first tap to the last bite.",
  },
  {
    name: "Pizza",
    image: "https://images.unsplash.com/photo-1579751626657-72bc17010498?auto=format&fit=crop&w=1600&q=90",
    alt: "Freshly baked pizza topped with herbs and cheese",
    script: <>Made to share,<br />impossible to resist.</>,
    headline: <>A slice of<br /><em>happiness.</em></>,
    caption: "Your comfort-food favourites are only a few taps away.",
  },
  {
    name: "Biryani",
    image: "https://images.unsplash.com/photo-1589302168068-964664d93dc0?auto=format&fit=crop&w=1600&q=90",
    alt: "A fragrant platter of biryani with fresh herbs",
    script: <>Big flavour,<br />beautifully served.</>,
    headline: <>Find your<br /><em>feel-good.</em></>,
    caption: "Discover the dish you'll be thinking about tomorrow.",
  },
];

function AuthPage({ initialMode = "login", requiredRole = "user", onClose, onAuthenticated, onNavigate }) {
  const { login } = useAuth();
  const [activeSlide, setActiveSlide] = useState(0);
  const [mode, setMode] = useState(initialMode);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loginUser, setLoginUser] = useState(null);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotError, setForgotError] = useState("");
  const [forgotSuccess, setForgotSuccess] = useState("");
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [cooldownNow, setCooldownNow] = useState(Date.now());
  const [resetToken, setResetToken] = useState("");
  const resetTokenRef = useRef(null);
  const [resetChecking, setResetChecking] = useState(initialMode === "reset");
  const [resetValid, setResetValid] = useState(false);
  const [resetError, setResetError] = useState("");
  const [resetPassword, setResetPassword] = useState("");
  const [resetConfirmation, setResetConfirmation] = useState("");
  const [resetClientError, setResetClientError] = useState("");
  const [resetLoading, setResetLoading] = useState(false);
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [showResetConfirmation, setShowResetConfirmation] = useState(false);
  const [resetSuccessToast, setResetSuccessToast] = useState(false);
  const [rememberMe, setRememberMe] = useState(() => {
    try { return Boolean(localStorage.getItem("foodie-remembered-email")); } catch { return false; }
  });
  const slide = AUTH_SLIDES[activeSlide];
  const googleButtonWidth = Math.min(360, Math.max(240, window.innerWidth - 56));

  useEffect(() => {
    const timer = window.setInterval(() => {
      setActiveSlide((current) => (current + 1) % AUTH_SLIDES.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (initialMode !== "reset") return undefined;
    setMode("reset");
    if (resetTokenRef.current === null) {
      resetTokenRef.current = new URLSearchParams(window.location.search).get("token") || "";
      window.history.replaceState(window.history.state, "", window.location.pathname);
    }
    const token = resetTokenRef.current;
    setResetToken(token);
    setResetError("");
    setResetValid(false);
    if (!token) {
      setResetChecking(false);
      setResetError("This reset link is invalid or has expired. Request a new link and try again.");
      return undefined;
    }
    let active = true;
    setResetChecking(true);
    fetch(`${API_URL}/api/auth/reset-password/validate?token=${encodeURIComponent(token)}`)
      .then(async (response) => ({ response, result: await response.json().catch(() => ({})) }))
      .then(({ response, result }) => {
        if (!active) return;
        if (response.status === 429) {
          setResetError(result.message || "Too many authentication attempts. Please try again later.");
          setResetValid(false);
        } else if (response.ok && result.valid === true) {
          setResetValid(true);
        } else {
          setResetError("This reset link is invalid or has expired. Request a new link and try again.");
          setResetValid(false);
        }
      })
      .catch(() => {
        if (active) {
          setResetError("We couldn't verify this reset link. Request a new link and try again.");
          setResetValid(false);
        }
      })
      .finally(() => { if (active) setResetChecking(false); });
    return () => { active = false; };
  }, [initialMode]);

  useLayoutEffect(() => {
    if (mode !== "reset") return undefined;
    const meta = document.createElement("meta");
    meta.name = "referrer";
    meta.content = "no-referrer";
    document.head.appendChild(meta);
    return () => meta.remove();
  }, [mode]);

  useEffect(() => {
    if (!cooldownUntil) return undefined;
    const timer = window.setInterval(() => setCooldownNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [cooldownUntil]);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSuccess("");
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") || "").trim();
    const email = String(form.get("email") || "").trim().toLowerCase();
    const password = String(form.get("password") || "");

    if (mode === "signup") {
      const confirmPassword = String(form.get("confirmPassword") || "");
      if (password.length < 8) {
        setError("Use a password with at least 8 characters.");
        return;
      }
      if (password !== confirmPassword) {
        setError("Those passwords don't match yet.");
        return;
      }
    }

    setLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/auth/${mode === "signup" ? "register" : "login"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mode === "signup" ? { name, email, password } : { email, password }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message || "We couldn't complete that request. Please try again.");

      if (mode === "signup") {
        setSuccess("Your Foodie account is ready. Sign in to continue.");
        return;
      }

      if (requiredRole === "admin" ? !["admin", "super_admin"].includes(result.user?.role) : result.user?.role !== requiredRole) {
        throw new Error(requiredRole === "admin"
          ? "This account does not have administrator access."
          : "Administrator accounts must sign in through the admin portal.");
      }

      if (rememberMe) {
        try { localStorage.setItem("foodie-remembered-email", email); } catch { /* storage may be unavailable */ }
      } else {
        try { localStorage.removeItem("foodie-remembered-email"); } catch { /* storage may be unavailable */ }
      }
      login(result.token, result.user);
      setLoginUser(result.user);
      setSuccess(`Welcome back${result.user?.name ? `, ${result.user.name}` : ""}!`);
    } catch (requestError) {
      setError(requestError.message || "Could not reach Foodie. Check that the backend is running.");
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleSuccess(credentialResponse) {
    setError("");
    setSuccess("");
    setLoading(true);

    try {
      if (!credentialResponse?.credential) {
        throw new Error("Google did not return a sign-in credential. Please try again.");
      }

      const response = await fetch(`${API_URL}/api/auth/google`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ credential: credentialResponse.credential }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message || "Google login failed.");
      if (!result.token || !result.user) throw new Error("Google login response was incomplete. Please try again.");
      if (requiredRole === "admin" ? !["admin", "super_admin"].includes(result.user.role) : result.user.role !== requiredRole) {
        throw new Error(requiredRole === "admin"
          ? "This account does not have administrator access."
          : "Administrator accounts must sign in through the admin portal.");
      }

      login(result.token, result.user);
      setLoginUser(result.user);
      setSuccess(`Welcome${result.user?.name ? `, ${result.user.name}` : ""}!`);
    } catch (requestError) {
      setError(requestError.message || "Google login failed.");
    } finally {
      setLoading(false);
    }
  }

  async function handleForgotSubmit(event) {
    event.preventDefault();
    setForgotError("");
    setForgotSuccess("");
    if (!isValidResetEmail(forgotEmail)) {
      setForgotError("Enter a valid email address.");
      return;
    }
    setForgotLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: forgotEmail.trim() }),
      });
      const result = await response.json().catch(() => ({}));
      if (response.status === 429) {
        setForgotError(result.message || "Too many authentication attempts. Please try again later.");
        return;
      }
      if (!response.ok) throw new Error(result.message || "We couldn't send the reset request. Please try again.");
      setForgotSuccess("If an eligible account exists, a reset link will be sent. Check your inbox.");
      const nextCooldown = Date.now() + 60_000;
      setCooldownNow(Date.now());
      setCooldownUntil(nextCooldown);
    } catch (requestError) {
      setForgotError(requestError.message || "We couldn't reach Foodie. Please try again.");
    } finally {
      setForgotLoading(false);
    }
  }

  async function handleResetSubmit(event) {
    event.preventDefault();
    setResetClientError("");
    if (!isValidCustomerResetPassword(resetPassword)) {
      setResetClientError("Use a password with at least 8 characters.");
      return;
    }
    if (!resetPasswordsMatch(resetPassword, resetConfirmation)) {
      setResetClientError("Those passwords don't match yet.");
      return;
    }
    if (!resetToken || !resetValid) {
      setResetValid(false);
      setResetError("This reset link is invalid or has expired. Request a new link and try again.");
      return;
    }
    setResetLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/auth/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: resetToken, new_password: resetPassword, confirm_password: resetConfirmation }),
      });
      const result = await response.json().catch(() => ({}));
      if (response.status === 429) {
        setResetClientError(result.message || "Too many authentication attempts. Please try again later.");
        return;
      }
      if (!response.ok) {
        if (response.status === 400) {
          setResetError(result.message || "This reset link is invalid or has expired. Request a new link and try again.");
          setResetValid(false);
          setResetToken("");
          resetTokenRef.current = "";
          setResetPassword("");
          setResetConfirmation("");
        } else {
          setResetClientError(result.message || "We couldn't change your password. Please try again.");
        }
        return;
      }
      setResetToken("");
      resetTokenRef.current = "";
      setResetPassword("");
      setResetConfirmation("");
      setResetClientError("");
      setResetError("");
      setResetSuccessToast(true);
      setMode("login");
      onNavigate?.("/login");
    } catch (requestError) {
      setResetClientError(requestError.message || "We couldn't reach Foodie. Please try again.");
    } finally {
      setResetLoading(false);
    }
  }

  function requestAnotherResetLink() {
    setResetToken("");
    resetTokenRef.current = "";
    setResetPassword("");
    setResetConfirmation("");
    setResetClientError("");
    setForgotError("");
    setForgotSuccess("");
    setMode("forgot");
    onNavigate?.("/login");
  }

  function switchMode(nextMode) {
    setMode(nextMode);
    setError("");
    setSuccess("");
    setLoginUser(null);
    setShowPassword(false);
    setShowConfirmPassword(false);
    if (nextMode !== "reset") {
      setResetToken("");
      resetTokenRef.current = null;
      setResetPassword("");
      setResetConfirmation("");
      setResetClientError("");
      setShowResetPassword(false);
      setShowResetConfirmation(false);
    }
    if (nextMode !== "forgot") {
      setForgotError("");
      setForgotSuccess("");
    }
  }

  const cooldownSeconds = cooldownRemainingSeconds(cooldownUntil, cooldownNow);

  return (
    <main className="auth-page">
      <section className="auth-form-panel">
        <button type="button" className="auth-back" onClick={onClose}><FaArrowLeft aria-hidden="true" /> <span>Back to Foodie</span></button>
        <div className="auth-form-wrap">
          <a className="auth-logo" href="/" onClick={(event) => { event.preventDefault(); onClose(); }}>foodie<span>.</span></a>
          {resetSuccessToast && mode === "login" && <Toast tone="success" onDismiss={() => setResetSuccessToast(false)}>Your password was changed. Sign in with your new password.</Toast>}
          {success ? (
            <div className="auth-success" role="status">
              <span className="auth-success-mark">✓</span>
              <p className="auth-kicker">MADE FOR GOOD FOOD DAYS</p>
              <h1>{mode === "signup" ? "You're in good taste." : "Welcome back."}</h1>
              <p>{success}</p>
              {mode === "signup" ? <button className="auth-submit" onClick={() => switchMode("login")}>Go to login <FaArrowRight aria-hidden="true" /></button> : <button className="auth-submit" onClick={() => onAuthenticated(loginUser)}>Continue to Foodie <FaArrowRight aria-hidden="true" /></button>}
            </div>
          ) : mode === "forgot" ? (
            <>
              <p className="auth-kicker">ACCOUNT ACCESS</p>
              <h1>Forgot password?</h1>
              <p className="auth-subtitle">Enter your email and we'll send reset instructions if an eligible account exists.</p>
              <form className="auth-form" onSubmit={handleForgotSubmit} noValidate>
                <label className="auth-field" htmlFor="forgot-password-email"><span>Email address</span></label>
                <input id="forgot-password-email" className="auth-reset-input" name="email" type="email" autoComplete="email" placeholder="you@example.com" required value={forgotEmail} onChange={(event) => setForgotEmail(event.target.value)} />
                <div className="auth-reset-feedback" aria-live="polite">
                  {forgotError && <p className="auth-error" role="alert">{forgotError}</p>}
                  {forgotSuccess && <p className="auth-reset-success" role="status">{forgotSuccess}</p>}
                  {!forgotError && !forgotSuccess && <span aria-hidden="true">&nbsp;</span>}
                </div>
                <Button type="submit" className="auth-submit" loading={forgotLoading} loadingText="Sending reset link…" disabled={forgotLoading || cooldownSeconds > 0}>
                  {cooldownSeconds > 0 ? `Send again in ${cooldownSeconds}s` : "Send reset link"}
                </Button>
                <a className="auth-reset-link" href="/login" onClick={(event) => { event.preventDefault(); switchMode("login"); }}>Back to login</a>
              </form>
            </>
          ) : mode === "reset" ? (
            <>
              <p className="auth-kicker">ACCOUNT ACCESS</p>
              <h1>Reset your password</h1>
              <p className="auth-subtitle">Choose a new password for your Foodie account.</p>
              {resetChecking ? <p className="auth-reset-feedback" role="status" aria-live="polite">Checking your reset link…</p> : !resetValid ? (
                <>
                  <ErrorState title="Reset link unavailable">{resetError || "This reset link is invalid or has expired. Request a new link and try again."}</ErrorState>
                  <Button type="button" variant="secondary" onClick={requestAnotherResetLink}>Request a new link</Button>
                </>
              ) : (
                <form className="auth-form" onSubmit={handleResetSubmit} noValidate>
                  <label className="auth-field" htmlFor="reset-new-password"><span>New password</span></label>
                  <span className="auth-password-wrap">
                    <input id="reset-new-password" name="new-password" type={showResetPassword ? "text" : "password"} autoComplete="new-password" placeholder="At least 8 characters" required minLength={8} value={resetPassword} aria-describedby="reset-password-hint" onChange={(event) => { setResetPassword(event.target.value); setResetClientError(""); }} />
                    <button type="button" onClick={() => setShowResetPassword((visible) => !visible)} aria-label={showResetPassword ? "Hide new password" : "Show new password"}>{showResetPassword ? <FaEyeSlash aria-hidden="true" /> : <FaEye aria-hidden="true" />}</button>
                  </span>
                  <p id="reset-password-hint" className="auth-password-hint" aria-live="polite">{customerPasswordHint(resetPassword)}</p>
                  <label className="auth-field" htmlFor="reset-confirm-password"><span>Confirm new password</span></label>
                  <span className="auth-password-wrap">
                    <input id="reset-confirm-password" name="confirm-password" type={showResetConfirmation ? "text" : "password"} autoComplete="new-password" placeholder="Enter your new password again" required value={resetConfirmation} onChange={(event) => { setResetConfirmation(event.target.value); setResetClientError(""); }} />
                    <button type="button" onClick={() => setShowResetConfirmation((visible) => !visible)} aria-label={showResetConfirmation ? "Hide confirmation password" : "Show confirmation password"}>{showResetConfirmation ? <FaEyeSlash aria-hidden="true" /> : <FaEye aria-hidden="true" />}</button>
                  </span>
                  <div className="auth-reset-feedback" aria-live="polite">
                    {resetClientError && <p className="auth-error" role="alert">{resetClientError}</p>}
                    {!resetClientError && resetConfirmation && !resetPasswordsMatch(resetPassword, resetConfirmation) && <p className="auth-error" role="alert">Those passwords don't match yet.</p>}
                    {!resetClientError && (!resetConfirmation || resetPasswordsMatch(resetPassword, resetConfirmation)) && <span aria-hidden="true">&nbsp;</span>}
                  </div>
                  <Button type="submit" className="auth-submit" loading={resetLoading} loadingText="Changing password…" disabled={resetLoading || !resetValid}>Set new password</Button>
                  <a className="auth-reset-link" href="/login" onClick={(event) => { event.preventDefault(); switchMode("login"); onNavigate?.("/login"); }}>Back to login</a>
                </form>
              )}
            </>
          ) : (
            <>
              <p className="auth-kicker">MADE FOR GOOD FOOD DAYS</p>
              <h1>{requiredRole === "admin" ? "Admin sign in" : mode === "signup" ? "Create Your Account" : "Welcome Back"}</h1>
              <p className="auth-subtitle">{requiredRole === "admin" ? "Sign in with your Foodie administrator account." : mode === "signup" ? "Join Foodie and discover delicious meals." : "Login to continue your food journey."}</p>

              <form className="auth-form" onSubmit={handleSubmit}>
                {mode === "signup" && <label className="auth-field"><span>Full name</span><input name="name" type="text" autoComplete="name" placeholder="Your name" required minLength={2} /></label>}
                <label className="auth-field"><span>Email address</span><input name="email" type="email" autoComplete="email" placeholder="you@example.com" required defaultValue={(() => { try { return localStorage.getItem("foodie-remembered-email") || ""; } catch { return ""; } })()} /></label>
                <label className="auth-field"><span>Password</span><span className="auth-password-wrap"><input name="password" type={showPassword ? "text" : "password"} autoComplete={mode === "signup" ? "new-password" : "current-password"} placeholder={mode === "signup" ? "At least 8 characters" : "Enter your password"} required minLength={mode === "signup" ? 8 : undefined} /><button type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? <FaEyeSlash /> : <FaEye />}</button></span></label>
                {mode === "signup" && <label className="auth-field"><span>Confirm password</span><span className="auth-password-wrap"><input name="confirmPassword" type={showConfirmPassword ? "text" : "password"} autoComplete="new-password" placeholder="Enter your password again" required minLength={8} /><button type="button" onClick={() => setShowConfirmPassword((visible) => !visible)} aria-label={showConfirmPassword ? "Hide password" : "Show password"}>{showConfirmPassword ? <FaEyeSlash /> : <FaEye />}</button></span></label>}

                {mode === "signup" ? <label className="auth-check"><input type="checkbox" name="terms" required /><span>I agree to the <a href="#terms" onClick={(event) => event.preventDefault()}>Terms &amp; Conditions</a></span></label> : <div className="auth-form-options"><label className="auth-check"><input type="checkbox" checked={rememberMe} onChange={(event) => setRememberMe(event.target.checked)} /><span>Remember me</span></label><button type="button" className="auth-text-button" onClick={() => { setForgotError(""); setForgotSuccess(""); setForgotEmail(""); switchMode("forgot"); }}>Forgot password?</button></div>}

                <button className="auth-submit" type="submit" disabled={loading}>{loading ? <><span className="auth-spinner" /> {mode === "signup" ? "Creating your account…" : "Signing you in…"}</> : <>{mode === "signup" ? "Create Account" : "Login"} <FaArrowRight aria-hidden="true" /></>}</button>
              </form>

              <div className="auth-divider"><span>OR</span></div>
              {error && <p className="auth-error auth-social-error" role="alert">{error}</p>}
              <div className={`auth-google ${loading ? "is-loading" : ""}`}>
                {GOOGLE_CLIENT_ID ? <GoogleLogin onSuccess={handleGoogleSuccess} onError={() => setError("Google sign-in failed. Please try again.")} text="continue_with" theme="outline" shape="rectangular" width={`${googleButtonWidth}`} /> : <button type="button" disabled title="Set VITE_GOOGLE_CLIENT_ID to enable Google sign-in">G <span>Continue with Google</span><small>Setup required</small></button>}
              </div>
              {requiredRole === "user" && <p className="auth-switch">{mode === "signup" ? "Already have an account?" : "New to Foodie?"} <button type="button" onClick={() => switchMode(mode === "signup" ? "login" : "signup")}>{mode === "signup" ? "Login" : "Create an account"}</button></p>}

              <p className="auth-api-note">Secure account access powered by Foodie.</p>
            </>
          )}
        </div>
      </section>

      <aside className="auth-visual" aria-label="Foodie, made for food lovers">
        <img key={slide.image} className="auth-food-image" src={slide.image} alt={slide.alt} referrerPolicy={mode === "reset" ? "no-referrer" : undefined} />
        <div className="auth-visual-shade" />
        <div className="auth-visual-content" key={activeSlide}>
          <span className="auth-visual-label"><i /> FRESHLY MADE, ALWAYS</span>
          <p className="auth-visual-script">{slide.script}</p>
          <h2>{slide.headline}</h2>
          <p className="auth-visual-caption">{slide.caption}</p>
          <div className="auth-visual-dots" role="group" aria-label="Featured food images">{AUTH_SLIDES.map((foodSlide, index) => <button type="button" key={foodSlide.name} className={activeSlide === index ? "active" : ""} aria-label={`Show ${foodSlide.name} image`} aria-current={activeSlide === index ? "true" : undefined} onClick={() => setActiveSlide(index)} />)}</div>
        </div>
        <span className="auth-visual-stamp">MADE<br />WITH<br />LOVE</span>
      </aside>
    </main>
  );
}

export default AuthPage;

