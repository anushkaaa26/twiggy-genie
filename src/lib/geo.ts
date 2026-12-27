export const CITY_DEFAULT_COORDS: Record<string, { lat: number; lng: number }> = {
  Bengaluru: { lat: 12.9716, lng: 77.5946 },
  Mumbai: { lat: 19.076, lng: 72.8777 },
  Delhi: { lat: 28.6139, lng: 77.209 },
  Hyderabad: { lat: 17.385, lng: 78.4867 },
  Chennai: { lat: 13.0827, lng: 80.2707 },
  Pune: { lat: 18.5204, lng: 73.8567 },
};

export function getCityCoords(city: string): { lat: number; lng: number } {
  const normalized = Object.keys(CITY_DEFAULT_COORDS).find(
    (k) => k.toLowerCase() === city.trim().toLowerCase()
  );
  return normalized ? CITY_DEFAULT_COORDS[normalized] : CITY_DEFAULT_COORDS.Bengaluru;
}

export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Delivery ETA = prep_minutes + travel time (min 6 mins, ~3.5 mins/km in city traffic).
 */
export function calculateEtaMinutes(
  prepMinutes: number,
  userLat: number,
  userLng: number,
  restLat: number,
  restLng: number
): number {
  const distKm = haversineKm(userLat, userLng, restLat, restLng);
  const travelMinutes = Math.max(6, Math.round(distKm * 3.5 + 4));
  return prepMinutes + travelMinutes;
}

/**
 * Format current time in IST (Asia/Kolkata) for time-of-day suggestions & display.
 */
export function getIstHour(now: Date = new Date()): number {
  const istStr = now.toLocaleString("en-US", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    hour12: false,
  });
  return Number.parseInt(istStr, 10) % 24;
}

export function getTimeOfDayLabel(now: Date = new Date()): string {
  const hour = getIstHour(now);
  if (hour >= 6 && hour < 11) return "morning breakfast";
  if (hour >= 11 && hour < 16) return "lunch";
  if (hour >= 16 && hour < 19) return "evening snacks & chai";
  if (hour >= 19 && hour < 23) return "dinner";
  return "late-night cravings";
}
