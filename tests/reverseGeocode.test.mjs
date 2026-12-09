import test from "node:test";
import assert from "node:assert/strict";
import { buildNominatimReverseUrl, formatNominatimAddress } from "../src/utils/reverseGeocode.js";

test("Nominatim reverse geocoding requests English results and preserves coordinates", () => {
  const url = new URL(buildNominatimReverseUrl(13.0827, 80.2707));

  assert.equal(url.origin, "https://nominatim.openstreetmap.org");
  assert.equal(url.pathname, "/reverse");
  assert.equal(url.searchParams.get("format"), "jsonv2");
  assert.equal(url.searchParams.get("accept-language"), "en");
  assert.equal(url.searchParams.get("lat"), "13.0827");
  assert.equal(url.searchParams.get("lon"), "80.2707");
});

test("reverse-geocoded delivery addresses retain street, locality, city, state, postal code and country", () => {
  assert.deepEqual(formatNominatimAddress({
    display_name: "12, Mount Road, Anna Salai, Chennai, Tamil Nadu, 600001, India",
    address: {
      house_number: "12",
      road: "Mount Road",
      neighbourhood: "Anna Salai",
      city: "Chennai",
      state: "Tamil Nadu",
      postcode: "600001",
      country: "India",
    },
  }), {
    address: "12, Mount Road, Anna Salai, Tamil Nadu, India",
    city: "Chennai",
    pincode: "600001",
  });
});
