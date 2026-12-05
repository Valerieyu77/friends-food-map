import type { PlaceInput } from "../shared/types.js";

// The US Census Bureau's free address service: no account, US street addresses only, and better than OpenStreetMap
// at addresses (it put 3580 Milwaukee Ave, Northbrook on the right Milwaukee Avenue).
const CENSUS_URL = "https://geocoding.geo.census.gov/geocoder/locations/onelineaddress";
const TIMEOUT_MILLISECONDS = 10_000;

interface CensusMatch {
  matchedAddress?: string;
  coordinates?: { x?: number; y?: number };
  addressComponents?: { city?: string };
}

/** "3580 MILWAUKEE AVE" → "3580 Milwaukee Ave". */
function titleCase(text: string): string {
  return text.toLowerCase().replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}

/**
 * The place at the first address the Census answer matched, or undefined when it matched none. The street comes
 * from the matched address (before its first comma), so a typo the service corrected shows corrected.
 */
export function placeFromCensus(name: string, answer: unknown): PlaceInput | undefined {
  const matches = (answer as { result?: { addressMatches?: CensusMatch[] } })?.result?.addressMatches;
  const match = Array.isArray(matches) ? matches[0] : undefined;
  const lon = match?.coordinates?.x;
  const lat = match?.coordinates?.y;
  if (typeof lat !== "number" || typeof lon !== "number" || !match?.matchedAddress) return undefined;
  // Kept like the search's places: the street, then the city on its own.
  const street = match.matchedAddress.split(",")[0].trim();
  const city = match.addressComponents?.city;
  return {
    name,
    address: titleCase(street),
    ...(city ? { city: titleCase(city) } : {}),
    lat,
    lon,
  };
}

/** Finds a US street address on the map, for a place no search knows. Throws when the service cannot be reached. */
export async function findAddress(name: string, address: string, fetchImpl: typeof fetch = fetch): Promise<PlaceInput | undefined> {
  const url = new URL(CENSUS_URL);
  url.searchParams.set("address", address);
  url.searchParams.set("benchmark", "Public_AR_Current");
  url.searchParams.set("format", "json");
  const response = await fetchImpl(url, { signal: AbortSignal.timeout(TIMEOUT_MILLISECONDS) });
  if (!response.ok) throw new Error(`The address service answered ${response.status}`);
  return placeFromCensus(name, await response.json());
}
