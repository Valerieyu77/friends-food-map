import { milesBetween } from "../shared/distance.js";
import type { Coordinates } from "../shared/distance.js";
import { matchingText } from "../shared/matchingText.js";
import { kindFromMapTags } from "../shared/placeKinds.js";
import type { PlaceInput } from "../shared/types.js";

const SEARCH_URL = "https://photon.komoot.io/api/";
const CACHE_MILLISECONDS = 10 * 60 * 1000;
const MAX_RESULTS = 6;
// The most places a search shows once the map's results and the known places are put together.
const MAX_MERGED_RESULTS = 8;
// Two results for one name closer than this are the same place, listed by both sources.
const SAME_PLACE_MILES = 0.1;
// Photon marks cities, roads and boundaries with these keys; none of them is somewhere you would rate.
const SKIPPED_KEYS = new Set(["place", "boundary", "highway", "railway", "waterway", "natural"]);

interface PhotonFeature {
  geometry?: { coordinates?: [number, number] };
  properties?: {
    osm_id?: number;
    osm_type?: string;
    osm_key?: string;
    osm_value?: string;
    name?: string;
    street?: string;
    housenumber?: string;
    city?: string;
    district?: string;
  };
}

export function normalizeResults(body: { features?: PhotonFeature[] }): PlaceInput[] {
  const places: PlaceInput[] = [];
  for (const feature of body.features ?? []) {
    const properties = feature.properties;
    const coordinates = feature.geometry?.coordinates;
    if (!properties?.name || !coordinates || !properties.osm_id || !properties.osm_type) continue;
    if (properties.osm_key && SKIPPED_KEYS.has(properties.osm_key)) continue;
    const street = [properties.housenumber, properties.street].filter(Boolean).join(" ");
    const kind = kindFromMapTags(properties.osm_key, properties.osm_value);
    places.push({
      osmKey: `${properties.osm_type}${properties.osm_id}`,
      name: properties.name,
      address: street || undefined,
      city: properties.city ?? properties.district,
      lat: coordinates[1],
      lon: coordinates[0],
      ...(kind ? { kind } : {}),
    });
  }
  // The same restaurant is often mapped twice (the building and its outdoor seating); keep the one with an address.
  const distinct = places.filter(
    (place, index) =>
      place.address || !places.some((other, otherIndex) => otherIndex < index && other.name.toLowerCase() === place.name.toLowerCase()),
  );
  return distinct.slice(0, MAX_RESULTS);
}

const cache = new Map<string, { savedAt: number; places: PlaceInput[] }>();

/** Closest first; places without coordinates go last. */
export function sortByDistance(places: PlaceInput[], near: Coordinates): PlaceInput[] {
  const distance = (place: PlaceInput) =>
    place.lat === undefined || place.lon === undefined ? Infinity : milesBetween(near, { lat: place.lat, lon: place.lon });
  return [...places].sort((first, second) => distance(first) - distance(second));
}

// Words that say what a place is rather than which one, so "Topo Gigio Ristorante" and "Topo Gigio Inc" are one name.
const GENERIC_WORDS = new Set(["the", "restaurant", "ristorante", "cafe", "inc", "llc", "co", "bar", "grill", "kitchen", "and"]);

/** A name without its generic words; the whole name when nothing else is left. */
function coreName(name: string): string {
  const words = matchingText(name).split(" ");
  const core = words.filter((word) => !GENERIC_WORDS.has(word));
  return (core.length > 0 ? core : words).join(" ");
}

/** Whether two results are one place: one name contains the other, and they are within a block of each other. */
function samePlace(first: PlaceInput, second: PlaceInput): boolean {
  const [a, b] = [coreName(first.name), coreName(second.name)];
  if (!a || !b || !(a.includes(b) || b.includes(a))) return false;
  if (first.lat === undefined || first.lon === undefined || second.lat === undefined || second.lon === undefined) return false;
  return milesBetween({ lat: first.lat, lon: first.lon }, { lat: second.lat, lon: second.lon }) <= SAME_PLACE_MILES;
}

/**
 * Puts the map's results and the known places together, each place once. When both list a place, the map's result
 * is kept, since places saved before the known places existed carry its key, and gains the known place's kind and cuisine.
 */
export function mergeResults(mapped: PlaceInput[], known: PlaceInput[]): PlaceInput[] {
  const kept: PlaceInput[] = [];
  // The map's results go first, so a place both list keeps the map's key; a later twin only fills in what is missing.
  for (const place of [...mapped, ...known]) {
    const index = kept.findIndex((candidate) => samePlace(candidate, place));
    if (index === -1) {
      kept.push(place);
      continue;
    }
    const twin = kept[index];
    kept[index] = {
      ...twin,
      kind: twin.kind ?? place.kind,
      cuisine: twin.cuisine ?? place.cuisine,
      address: twin.address ?? place.address,
      website: twin.website ?? place.website,
    };
  }
  return kept.map((place) => Object.fromEntries(Object.entries(place).filter(([, value]) => value !== undefined)) as PlaceInput);
}

/** How many of the searched words are in the place's name: the more, the better the match. */
function wordsInName(place: PlaceInput, words: string[]): number {
  const name = ` ${matchingText(place.name)} `;
  return words.filter((word) => name.includes(` ${word}`)).length;
}

/** Best match first (most searched words in the name); among equal matches, the closest first when `near` is known. */
export function rankResults(places: PlaceInput[], query: string, near?: Coordinates): PlaceInput[] {
  const words = matchingText(query).split(" ").filter(Boolean);
  const byDistance = near ? sortByDistance(places, near) : places;
  const position = new Map(byDistance.map((place, index) => [place, index]));
  return [...byDistance].sort((first, second) => wordsInName(second, words) - wordsInName(first, words) || position.get(first)! - position.get(second)!);
}

/** Known places for a search, from Food Map's own copy of outside data; see Repository.searchKnownPlaces. */
export type KnownPlaceSearch = (query: string, near?: Coordinates) => Promise<PlaceInput[]>;

/**
 * Searches the map's data and the known places together, each place once, best match first. Either source
 * failing still gives the other's places; only both failing is an error.
 */
export async function searchPlaces(query: string, near?: Coordinates, searchKnown?: KnownPlaceSearch): Promise<PlaceInput[]> {
  const [mapped, known] = await Promise.allSettled([searchMap(query, near), searchKnown ? searchKnown(query, near) : Promise.resolve([])]);
  if (mapped.status === "rejected" && known.status === "rejected") throw mapped.reason;
  if (mapped.status === "rejected") console.error("Map search failed:", mapped.reason instanceof Error ? mapped.reason.message : mapped.reason);
  if (known.status === "rejected") console.error("Known place search failed:", known.reason instanceof Error ? known.reason.message : known.reason);
  const merged = mergeResults(mapped.status === "fulfilled" ? mapped.value : [], known.status === "fulfilled" ? known.value : []);
  return rankResults(merged, query, near).slice(0, MAX_MERGED_RESULTS);
}

/** Searches the map's data by name; with `near`, the service prefers places around that point. */
async function searchMap(query: string, near?: Coordinates): Promise<PlaceInput[]> {
  // Rounded to about a kilometre so a phone moving slightly still reuses the cache.
  const key = [query.toLowerCase(), near?.lat.toFixed(2), near?.lon.toFixed(2)].join("|");
  const cached = cache.get(key);
  if (cached && Date.now() - cached.savedAt < CACHE_MILLISECONDS) return cached.places;

  const parameters = new URLSearchParams({ q: query, limit: "12" });
  if (near) {
    parameters.set("lat", String(near.lat));
    parameters.set("lon", String(near.lon));
  }
  const url = `${SEARCH_URL}?${parameters}`;
  const response = await fetch(url, {
    headers: { "User-Agent": "friends-food-map (https://friends-food-map.vercel.app)" },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`Place search failed with status ${response.status}`);
  const found = normalizeResults((await response.json()) as { features?: PhotonFeature[] });
  const places = near ? sortByDistance(found, near) : found;
  cache.set(key, { savedAt: Date.now(), places });
  return places;
}
