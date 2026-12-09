import { useEffect, useRef, useState } from "react";
import { getCloudinaryImageUrl } from "../utils/cloudinaryImage.js";
import {
  clampHeroSlideIndex,
  nextAvailableHeroSlideIndex,
  previousAvailableHeroSlideIndex,
} from "../utils/heroCarousel.js";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

const heroFoods = [
  {
    name: "",
    highlight: "",
    description: "Juicy burgers, fresh ingredients and unforgettable taste.",
    image:
      "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=1000&q=85",
    label: "FRESH • HOT • DELICIOUS",
  },
  {
    name: "HOT",
    highlight: "PIZZA",
    description: "Cheesy, crispy and loaded with your favourite toppings.",
    image:
      "https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=1000&q=85",
    label: "CHEESY • FRESH • TASTY",
  },
  {
    name: "CRISPY",
    highlight: "FRIES",
    description: "Golden, crispy fries made for your snack cravings.",
    image:
      "https://images.unsplash.com/photo-1518013431117-eb1465fa5752?auto=format&fit=crop&w=1000&q=85",
    label: "CRUNCHY • YUMMY • FUN",
  },
  {
    name: "SWEET",
    highlight: "SHAKE",
    description: "Creamy, chilled shakes to make every moment sweeter.",
    image:
      "https://images.unsplash.com/photo-1572490122747-3968b75cc699?auto=format&fit=crop&w=1000&q=85",
    label: "COOL • CREAMY • SWEET",
  },
];

function parseDetails(value) {
  if (value && typeof value === "object" && !Array.isArray(value)) return value;
  if (typeof value === "string") {
    try {
      const details = JSON.parse(value);
      return details && typeof details === "object" && !Array.isArray(details) ? details : {};
    } catch {
      return {};
    }
  }
  return {};
}

function sortHeroRows(rows) {
  return [...rows].sort((left, right) => {
    const displayOrderDifference = Number(left.display_order || 0) - Number(right.display_order || 0);
    if (displayOrderDifference) return displayOrderDifference;
    return Number(left.id || 0) - Number(right.id || 0);
  });
}

function Hero() {
  const [publishedHero, setPublishedHero] = useState(null);
  const [activeSlide, setActiveSlide] = useState(0);
  const [failedSlides, setFailedSlides] = useState(() => new Set());
  const [useDefaultImage, setUseDefaultImage] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [documentHidden, setDocumentHidden] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches),
  );
  const touchStartX = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${API_URL}/api/homepage-content`, { signal: controller.signal, cache: "no-store" })
      .then((response) => response.ok ? response.json() : Promise.reject(new Error("Could not load homepage content")))
      .then((result) => {
        const row = sortHeroRows((result.data || []).filter((item) => item.content_key === "hero"))[0];
        if (!row) {
          setPublishedHero(null);
          return;
        }
        const details = parseDetails(row.content_json);
        const slides = Array.isArray(details.slides)
          ? details.slides.filter((slide) => slide && typeof slide.url === "string" && slide.url.trim()).map((slide) => ({
            url: slide.url,
            alt: typeof slide.alt === "string" ? slide.alt : "",
          }))
          : row.image_url ? [{ url: row.image_url, alt: "" }] : [];
        setPublishedHero({ row, details, slides });
      })
      .catch((error) => { if (error.name !== "AbortError") console.warn("Homepage content unavailable:", error.message); });
    return () => controller.abort();
  }, []);

  const isPublishedHero = Boolean(publishedHero);
  const slides = isPublishedHero
    ? publishedHero.slides
    : heroFoods.map((food) => ({ url: food.image, alt: `${food.name} ${food.highlight}`.trim() || food.description }));
  const slideListKey = JSON.stringify(slides.map((slide) => [slide.url, slide.alt]));
  const currentIndex = clampHeroSlideIndex(activeSlide, slides.length);
  const fallbackFood = heroFoods[currentIndex] || heroFoods[0];
  const currentSlide = slides[currentIndex];
  const heroTitle = isPublishedHero ? publishedHero.row.title || "" : fallbackFood.name;
  const heroHighlight = isPublishedHero ? publishedHero.details.highlight || "" : fallbackFood.highlight;
  const heroDescription = isPublishedHero ? publishedHero.row.subtitle || "" : fallbackFood.description;
  const heroLabel = isPublishedHero ? publishedHero.details.label || "FOODIE FEATURED" : fallbackFood.label;
  const buttonText = isPublishedHero ? publishedHero.details.button_text || "ORDER NOW" : "ORDER NOW";
  const targetUrl = isPublishedHero ? publishedHero.row.target_url || "#menu" : "#menu";
  const autoplayPaused = hovered || focused || documentHidden || reducedMotion;
  const canAutoplay = slides.length > 1 && !autoplayPaused && !useDefaultImage;
  const ariaLive = slides.length > 1 && autoplayPaused ? "polite" : "off";

  useEffect(() => {
    setActiveSlide((current) => clampHeroSlideIndex(current, slides.length));
    setFailedSlides(new Set());
    setUseDefaultImage(false);
  }, [slideListKey, slides.length]);

  useEffect(() => {
    const handleVisibilityChange = () => setDocumentHidden(document.hidden);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    handleVisibilityChange();

    const mediaQuery = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const handleMotionChange = (event) => setReducedMotion(event.matches);
    if (mediaQuery?.addEventListener) mediaQuery.addEventListener("change", handleMotionChange);
    else mediaQuery?.addListener?.(handleMotionChange);
    if (mediaQuery) setReducedMotion(mediaQuery.matches);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (mediaQuery?.removeEventListener) mediaQuery.removeEventListener("change", handleMotionChange);
      else mediaQuery?.removeListener?.(handleMotionChange);
    };
  }, [slideListKey]);

  useEffect(() => {
    if (!canAutoplay) return undefined;
    const interval = window.setInterval(() => {
      const nextIndex = nextAvailableHeroSlideIndex(currentIndex, slides.length, failedSlides);
      if (nextIndex === null) setUseDefaultImage(true);
      else setActiveSlide(nextIndex);
    }, 5000);
    return () => window.clearInterval(interval);
  }, [canAutoplay, currentIndex, failedSlides, slideListKey, slides.length]);

  function scrollToMenu() {
    if (targetUrl.startsWith("#")) document.getElementById(targetUrl.slice(1))?.scrollIntoView({ behavior: "smooth" });
    else if (targetUrl.startsWith("/") || /^https?:\/\//i.test(targetUrl)) window.location.assign(targetUrl);
  }

  function changeSlide(index) {
    if (failedSlides.has(index)) return;
    setActiveSlide(clampHeroSlideIndex(index, slides.length));
    setUseDefaultImage(false);
  }

  function navigateSlide(direction) {
    const nextIndex = direction > 0
      ? nextAvailableHeroSlideIndex(currentIndex, slides.length, failedSlides)
      : previousAvailableHeroSlideIndex(currentIndex, slides.length, failedSlides);
    if (nextIndex === null) setUseDefaultImage(true);
    else changeSlide(nextIndex);
  }

  function handleImageError(event) {
    if (useDefaultImage || (!currentSlide?.url && isPublishedHero)) {
      event.currentTarget.onerror = null;
      return;
    }
    if (!isPublishedHero) {
      event.currentTarget.onerror = null;
      event.currentTarget.src = heroFoods[0].image;
      return;
    }
    const failed = new Set(failedSlides);
    failed.add(currentIndex);
    setFailedSlides(failed);
    const nextIndex = nextAvailableHeroSlideIndex(currentIndex, slides.length, failed);
    if (nextIndex === null) setUseDefaultImage(true);
    else setActiveSlide(nextIndex);
  }

  function handleKeyDown(event) {
    if (event.target !== event.currentTarget || slides.length < 2) return;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      navigateSlide(-1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      navigateSlide(1);
    }
  }

  function handleTouchEnd(event) {
    if (touchStartX.current === null || slides.length < 2) return;
    const delta = event.changedTouches[0]?.clientX - touchStartX.current;
    touchStartX.current = null;
    if (delta <= -40) navigateSlide(1);
    else if (delta >= 40) navigateSlide(-1);
  }

  const imageUrl = useDefaultImage || !currentSlide?.url ? heroFoods[0].image : currentSlide.url;
  const imageAlt = useDefaultImage
    ? "Double burger"
    : currentSlide?.alt?.trim() || (isPublishedHero ? `${heroTitle || "Foodie"} hero image ${currentIndex + 1}` : fallbackFood.highlight || fallbackFood.name);

  return (
    <section
      className={`hero ${isPublishedHero ? "hero-published" : `hero-slide-${currentIndex}`}`}
      id="home"
      role="region"
      aria-roledescription="carousel"
      aria-label="Homepage hero carousel"
      tabIndex={0}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => setFocused(true)}
      onBlurCapture={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}
      onKeyDown={handleKeyDown}
    >
      <div className="hero-content">
        <span className="hero-label">
          <span className="hero-label-dot"></span>
          {heroLabel || "FOODIE FEATURED"}
        </span>

        {(heroTitle || heroHighlight) && <h1 key={isPublishedHero ? "published-hero-title" : currentIndex} className="hero-title">
          {heroTitle}
          <br />
          {heroHighlight && <span>{heroHighlight}</span>}
        </h1>}

        <p key={isPublishedHero ? "published-hero-description" : currentIndex} className="hero-description">{heroDescription}</p>

        <button className="order-btn" onClick={scrollToMenu}>
          {buttonText} <span>→</span>
        </button>

        <div className="hero-features">
          <span>Fresh Ingredients</span>
          <span>Fast Delivery</span>
        </div>
      </div>

      <div
        className="hero-image"
        onTouchStart={(event) => { touchStartX.current = event.changedTouches[0]?.clientX ?? null; }}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={() => { touchStartX.current = null; }}
      >
        <div className="hero-image-circle" aria-live={ariaLive}>
          <img
            key={`${imageUrl}-${currentIndex}`}
            src={getCloudinaryImageUrl(imageUrl, { width: 900 })}
            alt={imageAlt}
            width="500"
            height="500"
            loading={currentIndex === 0 ? "eager" : "lazy"}
            fetchPriority={currentIndex === 0 ? "high" : "auto"}
            className="hero-food-image hero-carousel-image"
            onError={handleImageError}
          />
        </div>

        {slides.length > 1 && <>
          <button type="button" className="hero-arrow hero-arrow-left" onClick={() => navigateSlide(-1)} aria-label="Previous hero slide">
            &#10094;
          </button>
          <button type="button" className="hero-arrow hero-arrow-right" onClick={() => navigateSlide(1)} aria-label="Next hero slide">
            &#10095;
          </button>
        </>}

        <div className="hero-badge">
          <span>100%</span>
          <small>FRESH</small>
        </div>
      </div>

      {slides.length > 1 && <div className="hero-dots" aria-label="Choose hero slide">
        {slides.map((slide, index) => <button
          type="button"
          key={`${slide.url}-${index}`}
          className={`hero-dot ${currentIndex === index ? "active" : ""}`}
          onClick={() => changeSlide(index)}
          aria-label={`Show hero slide ${index + 1}${slide.alt ? `: ${slide.alt}` : ""}`}
          aria-current={currentIndex === index ? "true" : undefined}
          aria-disabled={failedSlides.has(index) || undefined}
          disabled={failedSlides.has(index)}
        />)}
      </div>}

      <div className="hero-decoration" aria-hidden="true">
        FOODIE • FOODIE • FOODIE
      </div>
    </section>
  );
}

export default Hero;
