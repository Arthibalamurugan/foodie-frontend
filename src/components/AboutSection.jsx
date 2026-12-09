
import React, { useEffect, useState } from "react";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";
const DEFAULT_ABOUT = {
  firstParagraph: "We believe great food brings people together. Our food is prepared with fresh ingredients, passion and care to give you an unforgettable taste.",
  secondParagraph: "From delicious burgers to tasty pizzas, every bite is made to satisfy your cravings.",
  image: "https://images.unsplash.com/photo-1550547660-d9450f859349?auto=format&fit=crop&w=800&q=80",
};

function AboutSection() {
  const [about, setAbout] = useState(DEFAULT_ABOUT);
  useEffect(() => {
    const controller = new AbortController();
    fetch(`${API_URL}/api/homepage-content`, { signal: controller.signal, cache: "no-store" })
      .then((response) => response.ok ? response.json() : Promise.reject(new Error("Could not load restaurant information")))
      .then((result) => {
        const item = (result.data || []).find((entry) => entry.content_key === "about-us");
        if (item) {
          let details = item.content_json || {};
          if (typeof details === "string") { try { details = JSON.parse(details); } catch { details = {}; } }
          setAbout({ firstParagraph: item.subtitle || DEFAULT_ABOUT.firstParagraph, secondParagraph: details.secondary_description || DEFAULT_ABOUT.secondParagraph, image: item.image_url || DEFAULT_ABOUT.image });
        }
      })
      .catch((error) => { if (error.name !== "AbortError") console.warn("About content unavailable:", error.message); });
    return () => controller.abort();
  }, []);
  return (
    <section className="about-section" id="about">
      <div className="about-image">
        <img
          src={about.image}
          alt="Freshly prepared burger"
          onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = DEFAULT_ABOUT.image; }}
        />
      </div>

      <div className="about-content">
        <p className="about-label">ABOUT OUR FOOD</p>

        <h2>
          We Serve The Best
          <span> Food In Town</span>
        </h2>

        <p>{about.firstParagraph}</p>

        <p>{about.secondParagraph}</p>

        <a href="#menu" className="about-button">
          Explore Menu →
        </a>
      </div>
    </section>
  );
}

export default AboutSection;
