
import { FaInstagram, FaFacebookF, FaTwitter } from "react-icons/fa";
import { useEffect, useState } from "react";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";
const DEFAULT_CONTACT = { address: "Chennai, India", phone: "+91 98765 43210", opening_hours: "Monday - Friday\n9:00 AM - 10:00 PM\nSaturday - Sunday\n10:00 AM - 11:00 PM" };

function Footer() {
  const [contact, setContact] = useState(DEFAULT_CONTACT);
  const openingHours = String(contact.opening_hours || DEFAULT_CONTACT.opening_hours).split(/\r?\n/);
  useEffect(() => {
    const controller = new AbortController();
    fetch(`${API_URL}/api/homepage-content`, { signal: controller.signal, cache: "no-store" })
      .then((response) => response.ok ? response.json() : Promise.reject(new Error("Could not load contact details")))
      .then((result) => {
        const item = (result.data || []).find((entry) => entry.content_key === "contact-us");
        if (item) {
          let details = item.content_json || {};
          if (typeof details === "string") { try { details = JSON.parse(details); } catch { details = {}; } }
          setContact({ address: details.address || DEFAULT_CONTACT.address, phone: details.phone || DEFAULT_CONTACT.phone, opening_hours: details.opening_hours || DEFAULT_CONTACT.opening_hours });
        }
      })
      .catch((error) => { if (error.name !== "AbortError") console.warn("Contact content unavailable:", error.message); });
    return () => controller.abort();
  }, []);
  return (
    <footer className="footer" id="contact">
      <div className="footer-container">
        <div className="footer-brand">
          <a href="#home" className="footer-logo">
            foodie<span>.</span>
          </a>

          <p>
            Delicious food, fresh ingredients and unforgettable
            taste. Your favorite food is just a click away.
          </p>

          <div className="footer-socials">
            <a href="#" aria-label="Instagram">
              <FaInstagram />
            </a>
            <a href="#" aria-label="Facebook">
              <FaFacebookF />
            </a>
            <a href="#" aria-label="Twitter">
              <FaTwitter />
            </a>
          </div>
        </div>

        <div className="footer-links">
          <h3>Quick Links</h3>
          <a href="#home">Home</a>
          <a href="#menu">Menu</a>
          <a href="#about">About</a>
        </div>

        <div className="footer-contact">
          <h3>Contact</h3>
          <p>Email: foodie@example.com</p>
          <p>Phone: {contact.phone}</p>
          <p>Location: {contact.address}</p>
        </div>

        <div className="footer-hours">
          <h3>Opening Hours</h3>
          <p>{openingHours[0] || ""}</p>
          <p>{openingHours[1] || ""}</p>
          <p>{openingHours[2] || ""}</p>
          <p>{openingHours[3] || ""}</p>
        </div>
      </div>

      <div className="footer-bottom">
        <p>© 2026 Foodie. All rights reserved.</p>
        <p>Made with love for food lovers.</p>
      </div>
    </footer>
  );
}

export default Footer;
