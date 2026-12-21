// Distance and ETA helpers. Pure functions — unit tested.

export interface LatLng {
  lat: number;
  lng: number;
}

/** Documented deterministic city-level fallback locations (city centres). */
export const CITY_FALLBACKS: Record<string, LatLng> = {
  Bengaluru: { lat: 12.9716, lng: 77.5946 },
  Mumbai: { lat: 19.076, lng: 72.8777 },
  Delhi: { lat: 28.6139, lng: 77.209 },
  Hyderabad: { lat: 17.385, lng: 78.4867 },
  Chennai: { lat: 13.0827, lng: 80.2707 },
  Pune: { lat: 18.5204, lng: 73.8567 },
};

const EARTH_KM = 6371;

/** Great-circle distance in kilometres. */
export function haversineKm(a: LatLng, b: LatLng): number {
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s1 = Math.sin(dLat / 2);
  const s2 = Math.sin(dLng / 2);
  const h =
    s1 * s1 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * s2 * s2;
  return 2 * EARTH_KM * Math.asin(Math.sqrt(h));
}

/** City delivery speed assumption: 20 km/h => 3 min per km, minimum 5 min. */
export function travelMinutes(distanceKm: number): number {
  return Math.max(5, Math.ceil(distanceKm * 3));
}

/**
 * Order ETA = slowest dish prep (kitchen works in parallel) + travel time.
 * prepMinutes: per-item prep times in the order; from/to: coordinates.
 */
export function etaMinutes(prepMinutes: number[], from: LatLng, to: LatLng): number {
  const prep = prepMinutes.length > 0 ? Math.max(...prepMinutes) : 0;
  return prep + travelMinutes(haversineKm(from, to));
}
