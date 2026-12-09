import { useEffect, useState } from "react";
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { buildNominatimReverseUrl, formatNominatimAddress } from "../utils/reverseGeocode.js";

const markerIcon = new L.Icon({
  iconUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png",
  iconRetinaUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png",
  shadowUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});

function MapClickHandler({ setPosition }) {
  useMapEvents({
    click(event) {
      setPosition([event.latlng.lat, event.latlng.lng]);
    },
  });
  return null;
}

function MapUpdater({ position }) {
  const map = useMap();
  useEffect(() => {
    map.setView(position, map.getZoom());
  }, [map, position]);
  return null;
}

export default function LocationPicker({ onConfirm, onClose }) {
  const [position, setPosition] = useState([11.1271, 78.6569]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  function useCurrentLocation() {
    setError("");
    if (!navigator.geolocation) {
      setError("Geolocation is not supported by your browser.");
      return;
    }

    setLoading(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setPosition([coords.latitude, coords.longitude]);
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        if (err.code === 1) setError("Location permission denied.");
        else if (err.code === 3) setError("Location request timed out.");
        else setError("Unable to fetch current location.");
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  }

  async function confirmLocation() {
    setLoading(true);
    setError("");
    try {
      const [latitude, longitude] = position;
      const response = await fetch(buildNominatimReverseUrl(latitude, longitude));
      if (!response.ok) throw new Error("Unable to fetch address.");

      const data = await response.json();
      onConfirm({
        latitude,
        longitude,
        ...formatNominatimAddress(data),
      });
    } catch (err) {
      setError(err.message || "Could not retrieve the address.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="location-picker-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="location-picker" role="dialog" aria-modal="true" aria-labelledby="location-picker-title">
        <div className="location-picker-header">
          <h2 id="location-picker-title">Select delivery location</h2>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close map">×</button>
        </div>
        <p className="location-picker-help">Click the map or drag the pin to select your delivery location.</p>
        <button type="button" className="current-location-btn" onClick={useCurrentLocation} disabled={loading}>
          {loading ? "📍 Detecting location…" : "📍 Use my current location"}
        </button>
        <div className="location-map">
          <MapContainer center={position} zoom={15} scrollWheelZoom style={{ height: "100%", width: "100%" }}>
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <MapClickHandler setPosition={setPosition} />
            <MapUpdater position={position} />
            <Marker
              position={position}
              icon={markerIcon}
              draggable
              eventHandlers={{
                dragend(event) {
                  const { lat, lng } = event.target.getLatLng();
                  setPosition([lat, lng]);
                },
              }}
            />
          </MapContainer>
        </div>
        <div className="location-coordinates">
          <small>Selected coordinates</small>
          <span>{position[0].toFixed(5)}, {position[1].toFixed(5)}</span>
        </div>
        {error && <p className="location-error" role="alert">{error}</p>}
        <button type="button" className="confirm-location-btn" onClick={confirmLocation} disabled={loading}>
          {loading ? "Fetching address…" : "Confirm location"}
        </button>
      </section>
    </div>
  );
}
