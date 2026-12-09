import { useCallback, useEffect, useRef, useState } from "react";
import { FaStar } from "react-icons/fa";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";
const REVIEW_REFRESH_INTERVAL_MS = 30_000;

async function fetchRecentReviews(signal) {
  const response = await fetch(`${API_URL}/api/reviews/recent?limit=6`, { signal, cache: "no-store" });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.message || "Could not load customer reviews.");
  return Array.isArray(result.data) ? result.data : [];
}

function ReviewStars({ rating }) {
  return (
    <span className="testimonial-stars" aria-label={`${rating} out of 5 stars`}>
      {Array.from({ length: 5 }, (_, index) => (
        <FaStar key={index} className={index < Number(rating) ? "filled" : "empty"} aria-hidden="true" />
      ))}
    </span>
  );
}

function Testimonials() {
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const refreshActive = useRef(false);

  const loadReviews = useCallback(async () => {
    if (refreshActive.current) return;
    refreshActive.current = true;
    try {
      setReviews(await fetchRecentReviews());
      setError("");
    } catch (requestError) {
      setError(requestError.message || "Could not reach Foodie. Please try again.");
    } finally {
      refreshActive.current = false;
    }
  }, []);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    refreshActive.current = true;
    const loadInitialReviews = async () => {
      try {
        const latestReviews = await fetchRecentReviews(controller.signal);
        if (active) {
          setReviews(latestReviews);
          setError("");
        }
      } catch (requestError) {
        if (active && requestError.name !== "AbortError") {
          setError(requestError.message || "Could not reach Foodie. Please try again.");
        }
      } finally {
        refreshActive.current = false;
        if (active) setLoading(false);
      }
    };
    void loadInitialReviews();
    window.addEventListener("foodie:reviews-updated", loadReviews);
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") void loadReviews();
    };
    document.addEventListener("visibilitychange", refreshWhenVisible);
    const refreshInterval = window.setInterval(() => {
      if (document.visibilityState === "visible") void loadReviews();
    }, REVIEW_REFRESH_INTERVAL_MS);
    return () => {
      active = false;
      controller.abort();
      refreshActive.current = false;
      window.clearInterval(refreshInterval);
      window.removeEventListener("foodie:reviews-updated", loadReviews);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [loadReviews]);

  return (
    <section className="testimonials-section" aria-labelledby="testimonials-title">
      <div className="testimonials-heading">
        <p className="testimonials-label">CUSTOMER REVIEWS</p>
        <h2 id="testimonials-title">What Our Customers <span>Say</span></h2>
        <p>Reviews shared by Foodie customers after their meals.</p>
      </div>

      {loading && <p className="testimonials-state" role="status">Loading customer reviews…</p>}
      {!loading && error && <p className="testimonials-state testimonials-error" role="alert">{error}</p>}
      {!loading && !error && reviews.length === 0 && (
        <div className="testimonials-empty" role="status">
          <strong>No written customer reviews yet</strong>
          <p>Reviews will appear here after customers share feedback on delivered orders.</p>
        </div>
      )}

      {!loading && !error && reviews.length > 0 && (
        <div className="testimonials-grid">
          {reviews.map((review) => (
            <article className="testimonial-card" key={review.id}>
              <ReviewStars rating={review.rating} />
              <p className="testimonial-review">“{review.comment}”</p>
              <p className="testimonial-food">Reviewed: <strong>{review.food_name}</strong></p>
              <div className="testimonial-user">
                <div className="testimonial-avatar" aria-hidden="true">
                  {(review.customer_name || "F").trim().charAt(0).toUpperCase()}
                </div>
                <div><h3>{review.customer_name || "Foodie customer"}</h3><span>Verified order review</span></div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

export default Testimonials;
