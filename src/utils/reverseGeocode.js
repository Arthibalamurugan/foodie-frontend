const NOMINATIM_REVERSE_URL = "https://nominatim.openstreetmap.org/reverse";

export function buildNominatimReverseUrl(latitude, longitude) {
  const params = new URLSearchParams({
    format: "jsonv2",
    lat: String(latitude),
    lon: String(longitude),
    "accept-language": "en",
  });
  return `${NOMINATIM_REVERSE_URL}?${params}`;
}

function uniqueParts(parts) {
  const seen = new Set();
  return parts.filter((part) => {
    if (typeof part !== "string" || !part.trim()) return false;
    const normalized = part.trim().toLocaleLowerCase("en");
    if (seen.has(normalized)) return false;
    seen.add(normalized);
    return true;
  }).map((part) => part.trim());
}

export function formatNominatimAddress(data) {
  const address = data?.address || {};
  const street = [address.house_number, address.road || address.street || address.residential]
    .filter(Boolean)
    .join(", ");
  const city = address.city || address.town || address.village || address.county || "";
  const addressParts = uniqueParts([
    street,
    address.neighbourhood,
    address.suburb,
    address.village,
    address.state,
    address.country,
  ]).filter((part) => part.toLocaleLowerCase("en") !== city.trim().toLocaleLowerCase("en"));

  return {
    address: addressParts.join(", ") || data?.display_name || "",
    city,
    pincode: address.postcode || "",
  };
}
