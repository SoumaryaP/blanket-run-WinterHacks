import { validPoint } from "./geography.js";

// Only explicit searches for public centres go to the geocoder.
export async function findPlaces(query, signal) {
  const url = new URL(import.meta.env.VITE_PHOTON_URL || "https://photon.komoot.io/api/");
  url.search = new URLSearchParams({ q: query, limit: "5", lang: "en" });
  const response = await fetch(url, { signal, credentials: "omit" });
  if (!response.ok) throw new Error("Place search failed");
  const { features } = await response.json();
  if (!Array.isArray(features)) throw new Error("Unknown place result");
  const matches = new Map();
  for (const item of features) {
    if (item?.geometry?.type !== "Point" || !Array.isArray(item.geometry.coordinates)) continue;
    const [lon, lat] = item.geometry.coordinates;
    if (!validPoint(lat, lon)) continue;
    const p = item.properties || {};
    const parts = [p.name, [p.housenumber,p.street].filter(Boolean).join(" "), p.district,
      p.city, p.county, p.state, p.postcode, p.country].filter(Boolean);
    const label = [...new Set(parts)].join(", ");
    const id = [lat, lon].join(",");
    if (label && !matches.has(id)) matches.set(id, { id, label, lat, lon });
  }
  return [...matches.values()].slice(0, 5);
}

