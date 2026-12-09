import { useCallback, useEffect, useRef, useState } from "react";
import { FaChevronLeft, FaChevronRight, FaTimes, FaMinus, FaPlus } from "react-icons/fa";
import { formatPrice } from "../utils/format.js";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";
const money = (value) => Number.isFinite(Number(value)) ? Number(value) : 0;

function ClassicCombosSection({ addToCart }) {
  const [combos, setCombos] = useState([]);
  const [loadState, setLoadState] = useState("loading");
  const [activeIndex, setActiveIndex] = useState(0);
  const [selected, setSelected] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [notice, setNotice] = useState("");
  const [reducedMotion, setReducedMotion] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [interactionPaused, setInteractionPaused] = useState(false);
  const touchStart = useRef(null);
  const timer = useRef(null);
  const resumeTimer = useRef(null);

  const pauseAfterInteraction = useCallback(() => {
    setInteractionPaused(true);
    window.clearTimeout(resumeTimer.current);
    resumeTimer.current = window.setTimeout(() => setInteractionPaused(false), 8000);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${API_URL}/api/combos`, { signal: controller.signal, cache: "no-store" })
      .then((response) => response.ok ? response.json() : Promise.reject(new Error("Special offers could not be loaded.")))
      .then((result) => {
        const active = Array.isArray(result.data) ? result.data.filter((combo) => combo.is_available !== false && combo.items?.length) : [];
        setCombos(active);
        setLoadState("ready");
      })
      .catch((error) => { if (error.name !== "AbortError") setLoadState("error"); });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(query.matches);
    update();
    query.addEventListener?.("change", update);
    return () => query.removeEventListener?.("change", update);
  }, []);

  const step = useCallback((direction) => {
    setActiveIndex((index) => (index + direction + combos.length) % combos.length);
  }, [combos.length]);

  useEffect(() => {
    window.clearInterval(timer.current);
    if (combos.length < 2 || reducedMotion || hovered || focused || selected || interactionPaused) return undefined;
    timer.current = window.setInterval(() => setActiveIndex((index) => (index + 1) % combos.length), 4000);
    return () => window.clearInterval(timer.current);
  }, [combos.length, reducedMotion, hovered, focused, selected, interactionPaused]);

  useEffect(() => () => window.clearTimeout(resumeTimer.current), []);

  useEffect(() => {
    if (!selected) return undefined;
    const oldOverflow = document.body.style.overflow;
    const onKeyDown = (event) => { if (event.key === "Escape") setSelected(null); };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => { document.body.style.overflow = oldOverflow; window.removeEventListener("keydown", onKeyDown); };
  }, [selected]);

  function openDetails(combo) {
    setSelected(combo);
    setQuantity(1);
    setNotice("");
  }

  function addSelected() {
    if (!selected || !addToCart?.(selected, quantity)) {
      setNotice("This combo could not be added. Please refresh the offers and try again.");
      return;
    }
    setNotice(`${selected.name} added to your cart.`);
    setSelected(null);
  }

  const combo = combos[activeIndex];
  const price = money(combo?.price);
  const originalPrice = money(combo?.original_price);
  const savings = Math.max(0, Math.round((originalPrice - price) * 100) / 100);
  const image = combo?.image || combo?.items?.find((item) => item.image)?.image;
  const fallbackImage = combo?.items?.find((item) => item.image && item.image !== image)?.image;
  const selectedImage = selected?.image || selected?.items?.find((item) => item.image)?.image;
  const selectedFallbackImage = selected?.items?.find((item) => item.image && item.image !== selectedImage)?.image;

  return <>
    <section className="classic-combos-section" id="combos" aria-labelledby="classic-combos-title" onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)} onFocusCapture={() => { setFocused(true); pauseAfterInteraction(); }} onBlurCapture={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }} onTouchStart={(event) => { touchStart.current = event.changedTouches[0]?.clientX ?? null; pauseAfterInteraction(); }} onTouchEnd={(event) => { const end = event.changedTouches[0]?.clientX; if (touchStart.current !== null && Number.isFinite(end) && Math.abs(end - touchStart.current) > 45 && combos.length > 1) step(end < touchStart.current ? 1 : -1); touchStart.current = null; }}>
      <div className="classic-combos-heading"><div><p className="classic-combos-eyebrow">FOOD COMBOS</p><h2 id="classic-combos-title">Special <span>Combo Offers</span></h2><p className="classic-combos-intro">Great combinations from our kitchen, all in one offer.</p></div>
        {combos.length > 1 && <div className="classic-combo-controls"><button type="button" aria-label="Previous combo offer" onClick={() => { pauseAfterInteraction(); step(-1); }}><FaChevronLeft /></button><button type="button" aria-label="Next combo offer" onClick={() => { pauseAfterInteraction(); step(1); }}><FaChevronRight /></button></div>}
      </div>
      {loadState === "loading" && <p className="classic-combo-state" role="status">Loading special offers…</p>}
      {loadState === "error" && <p className="classic-combo-state" role="status">Special offers are temporarily unavailable.</p>}
      {loadState === "ready" && combos.length === 0 && <p className="classic-combo-state">No special combo offers are available right now.</p>}
      {combo && <div className={`classic-combo-slide ${reducedMotion ? "reduced-motion" : ""}`} key={combo.id}>
        <article className="classic-combo-card">
          <div className="classic-combo-image-wrap">{image ? <img className="classic-combo-image" src={image} alt={combo.name} loading="lazy" onError={(event) => { const img = event.currentTarget; if (fallbackImage && img.dataset.fallbackAttempted !== "true") { img.dataset.fallbackAttempted = "true"; img.src = fallbackImage; } else img.style.visibility = "hidden"; }} /> : <div className="classic-combo-image-placeholder">Foodie</div>}<span className="classic-combo-image-caption">COMBO OFFER</span></div>
          <div className="classic-combo-content"><h3>{combo.name}</h3>{combo.description && <p className="classic-combo-description">{combo.description}</p>}
            <div className="classic-combo-includes"><span className="classic-combo-includes-label">INCLUDES</span><ul>{combo.items.map((item) => <li key={item.food_id}><span>{item.name}</span><span className="classic-combo-quantity">× {item.quantity}</span></li>)}</ul></div>
            <div className="classic-combo-price-row"><div><span className="classic-combo-price-label">Combo price</span><strong className="classic-combo-price">{formatPrice(price)}</strong></div>{savings > 0 && <div className="classic-combo-savings"><del>{formatPrice(originalPrice)}</del><span>Individual total · Save {formatPrice(savings)}</span></div>}</div>
            <button type="button" className="classic-combo-view" onClick={() => openDetails(combo)}>View Details</button>
          </div>
        </article>
      </div>}
      {combos.length > 1 && <div className="classic-combo-dots" role="group" aria-label="Choose a combo offer">{combos.map((entry, index) => <button key={entry.id} type="button" aria-label={`Show offer ${index + 1}: ${entry.name}`} aria-current={index === activeIndex ? "true" : undefined} className={index === activeIndex ? "active" : ""} onClick={() => { pauseAfterInteraction(); setActiveIndex(index); }} />)}</div>}
      {notice && <p className="classic-combo-notice" role="status">{notice}</p>}
    </section>
    {selected && <div className="combo-detail-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null); }}><section className="combo-detail-dialog" role="dialog" aria-modal="true" aria-labelledby="combo-detail-title">
      <button type="button" className="combo-detail-close" aria-label="Close combo details" onClick={() => setSelected(null)}><FaTimes /></button>
      <div className="combo-detail-image">{selectedImage && <img src={selectedImage} alt={selected.name} onError={(event) => { const img = event.currentTarget; if (selectedFallbackImage && img.dataset.fallbackAttempted !== "true") { img.dataset.fallbackAttempted = "true"; img.src = selectedFallbackImage; } else img.style.visibility = "hidden"; }} />}</div>
      <div className="combo-detail-copy"><p className="classic-combos-eyebrow">SPECIAL COMBO</p><h2 id="combo-detail-title">{selected.name}</h2>{selected.description && <p>{selected.description}</p>}
        <h3>Included foods</h3><ul>{selected.items.map((item) => <li key={item.food_id}><span>{item.name}</span><strong>× {item.quantity}</strong></li>)}</ul>
        <div className="combo-detail-price"><strong>{formatPrice(money(selected.price))}</strong>{money(selected.original_price) > money(selected.price) && <><del>{formatPrice(money(selected.original_price))}</del><span>Save {formatPrice(money(selected.original_price) - money(selected.price))}</span></>}</div>
        <div className="combo-detail-actions"><div className="combo-detail-quantity" aria-label="Combo quantity"><button type="button" aria-label="Decrease quantity" onClick={() => setQuantity((value) => Math.max(1, value - 1))}><FaMinus /></button><span>{quantity}</span><button type="button" aria-label="Increase quantity" onClick={() => setQuantity((value) => Math.min(99, value + 1))}><FaPlus /></button></div><button type="button" className="combo-detail-add" onClick={addSelected}>Add to Cart · {formatPrice(money(selected.price) * quantity)}</button></div>
        {notice && <p className="classic-combo-notice" role="alert">{notice}</p>}
      </div>
    </section></div>}
  </>;
}

export default ClassicCombosSection;
