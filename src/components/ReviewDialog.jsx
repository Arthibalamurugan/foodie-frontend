import { useState } from "react";
import { FaStar } from "react-icons/fa";
import { useAuth } from "../context/AuthContext.jsx";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";
const MAX_COMMENT_LENGTH = 1000;

export default function ReviewDialog({ orderId, foodId, foodName, review, onClose, onSaved }) {
  const { token } = useAuth();
  const [rating, setRating] = useState(review?.rating || 0);
  const [comment, setComment] = useState(review?.comment || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submitReview(event) {
    event.preventDefault();
    if (busy || rating < 1 || rating > 5) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(review ? `${API_URL}/api/reviews/${review.id}` : `${API_URL}/api/reviews`, {
        method: review ? "PUT" : "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ orderId, foodId, rating, comment }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message || "Could not save your review.");
      window.dispatchEvent(new Event("foodie:reviews-updated"));
      await onSaved();
      onClose();
    } catch (requestError) {
      setError(requestError.message || "Could not reach Foodie. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteReview() {
    if (!review || busy || !window.confirm("Delete your review? This cannot be undone.")) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`${API_URL}/api/reviews/${review.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message || "Could not delete your review.");
      window.dispatchEvent(new Event("foodie:reviews-updated"));
      await onSaved();
      onClose();
    } catch (requestError) {
      setError(requestError.message || "Could not reach Foodie. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="review-modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && !busy && onClose()}>
      <section className="review-modal" role="dialog" aria-modal="true" aria-labelledby="review-dialog-title">
        <div className="review-modal-heading">
          <div><p className="checkout-eyebrow">DELIVERED ORDER #{orderId}</p><h2 id="review-dialog-title">{review ? "Edit your review" : "Rate your meal"}</h2><p>How was the {foodName}?</p></div>
          <button type="button" className="review-close" aria-label="Close review dialog" onClick={onClose} disabled={busy}>×</button>
        </div>
        <form onSubmit={submitReview}>
          <fieldset className="review-rating-fieldset">
            <legend>Your rating</legend>
            <div className="review-star-options">
              {[1, 2, 3, 4, 5].map((value) => (
                <label key={value} className={value <= rating ? "selected" : ""}>
                  <input type="radio" name="food-rating" value={value} checked={rating === value} onChange={() => setRating(value)} required />
                  <FaStar aria-hidden="true" />
                  <span className="visually-hidden">{value} {value === 1 ? "star" : "stars"}</span>
                </label>
              ))}
              <span className="review-rating-caption">{rating ? `${rating} out of 5` : "Choose a rating"}</span>
            </div>
          </fieldset>
          <label className="review-comment-label" htmlFor="review-comment">Your review <span>Optional</span></label>
          <textarea id="review-comment" value={comment} maxLength={MAX_COMMENT_LENGTH} rows={5} placeholder="Tell others what you enjoyed…" onChange={(event) => setComment(event.target.value)} />
          <div className="review-comment-meta"><small>Your review is linked to this delivered order. New or edited reviews appear publicly after admin approval.</small><small>{comment.length}/{MAX_COMMENT_LENGTH}</small></div>
          {error && <p className="review-error" role="alert">{error}</p>}
          <div className="review-modal-actions">
            {review && <button type="button" className="review-delete-button" onClick={() => void deleteReview()} disabled={busy}>{busy ? "Saving…" : "Delete review"}</button>}
            <button type="button" className="review-cancel-button" onClick={onClose} disabled={busy}>Cancel</button>
            <button type="submit" className="review-submit-button" disabled={busy || rating < 1}>{busy ? "Saving…" : review ? "Save changes" : "Submit review"}</button>
          </div>
        </form>
      </section>
    </div>
  );
}
