import { useEffect, useState } from "react";
import { FaStar } from "react-icons/fa";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";
const PAGE_SIZE = 20;
const dateText = (value) => new Date(value).toLocaleDateString("en-IN", { dateStyle: "medium" });

function Stars({ rating }) {
  return <span className="food-review-stars" aria-label={`${rating} out of 5 stars`}>{Array.from({ length: 5 }, (_, index) => {
    if (index + 1 <= rating) return <FaStar key={index} className="filled" aria-hidden="true" />;
    if (index < rating) return <span className="food-review-half-star" key={index} aria-hidden="true"><FaStar /><FaStar className="filled" /></span>;
    return <FaStar key={index} aria-hidden="true" />;
  })}</span>;
}

export default function FoodReviewsModal({ food }) {
  const [page, setPage] = useState(1);
  const [reviews, setReviews] = useState([]);
  const [summary, setSummary] = useState({ average_rating: null, review_count: 0 });
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    async function loadReviews() {
      setLoading(true);
      setError("");
      try {
        const response = await fetch(`${API_URL}/api/reviews/food/${food.id}?page=${page}&limit=${PAGE_SIZE}`, { signal: controller.signal, cache: "no-store" });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.message || "Could not load food reviews.");
        setSummary(result.summary || { average_rating: null, review_count: 0 });
        setReviews((current) => page === 1 ? result.data || [] : [...current, ...(result.data || [])]);
        setHasMore(Number(result.pagination?.total || 0) > page * PAGE_SIZE);
      } catch (requestError) {
        if (requestError.name !== "AbortError") setError(requestError.message || "Could not reach Foodie. Please try again.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void loadReviews();
    return () => controller.abort();
  }, [food.id, page]);

  return (
    <div className="review-modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && food.onClose()}>
      <section className="food-reviews-modal" role="dialog" aria-modal="true" aria-labelledby="food-reviews-title">
        <div className="review-modal-heading">
          <div><p className="checkout-eyebrow">CUSTOMER REVIEWS</p><h2 id="food-reviews-title">{food.name}</h2><div className="food-review-summary"><strong>{summary.review_count ? Number(summary.average_rating).toFixed(1) : "—"}</strong>{summary.review_count > 0 && <Stars rating={Number(summary.average_rating)} />}<span>{summary.review_count} {summary.review_count === 1 ? "review" : "reviews"}</span></div></div>
          <button type="button" className="review-close" aria-label="Close food reviews" onClick={food.onClose}>×</button>
        </div>
        {loading && <p className="food-reviews-state" role="status">Loading reviews…</p>}
        {!loading && error && <p className="food-reviews-state review-error" role="alert">{error}</p>}
        {!loading && !error && reviews.length === 0 && <div className="food-reviews-empty"><span aria-hidden="true">★</span><strong>No reviews yet</strong><p>Be the first to review this dish after it’s delivered.</p></div>}
        {reviews.length > 0 && <div className="food-review-list">{reviews.map((review) => <article className="food-review-card" key={review.id}><div className="food-review-card-heading"><div><strong>{review.customer_name}</strong><time dateTime={review.created_at}>{dateText(review.created_at)}</time></div><Stars rating={review.rating} /></div>{review.comment && <p>{review.comment}</p>}</article>)}</div>}
        {hasMore && !loading && !error && <button type="button" className="food-reviews-more" onClick={() => setPage((current) => current + 1)}>Show more reviews</button>}
      </section>
    </div>
  );
}
