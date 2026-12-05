import type { CuisineId } from "../shared/cuisines.js";
import { milesBetween } from "../shared/distance.js";
import type { Coordinates } from "../shared/distance.js";
import type { PlaceKind } from "../shared/placeKinds.js";
import { rankPlaces, summarizePlaces } from "./places.js";
import type { PlaceSummary } from "./places.js";
import type { WishItem } from "./saved.js";

/** What narrows the places on Explore. Every filter that is set must match. */
export interface MapFilters {
  cuisine: CuisineId | null;
  /** Restaurant, café, bar…; places whose kind nobody has set yet are left out while one is chosen. */
  kind: PlaceKind | null;
  /** The lowest score to show: the group average, or the chosen friend's own score. */
  minScore: number | null;
  /** Only places this friend rated, each scored by their newest rating. */
  friendId: string | null;
  /** Hide places you have rated. */
  notBeenOnly: boolean;
  /** Leave your own ratings out, so every score is your friends' alone; places only you rated drop out. */
  friendsOnly: boolean;
}

export const NO_FILTERS: MapFilters = { cuisine: null, kind: null, minScore: null, friendId: null, notBeenOnly: false, friendsOnly: false };

export const SCORE_STEPS = [7, 8, 9];

export function hasFilters(filters: MapFilters): boolean {
  return (
    filters.cuisine !== null ||
    filters.kind !== null ||
    filters.minScore !== null ||
    filters.friendId !== null ||
    filters.notBeenOnly ||
    filters.friendsOnly
  );
}

/** How the list of places is ordered: best score, most friends, newest rating, or nearest to you. */
export type PlaceOrder = "top" | "friends" | "newest" | "nearest";

/**
 * The places in the chosen order; ties go to the better score. Nearest needs to know where you are: without it,
 * and for places that are not on the map, places come best score first.
 */
export function orderPlaces(places: PlaceSummary[], order: PlaceOrder, here?: Coordinates): PlaceSummary[] {
  const byScore = rankPlaces(places, null);
  const position = new Map(byScore.map((summary, index) => [summary, index]));
  const thenByScore = (first: PlaceSummary, second: PlaceSummary) => position.get(first)! - position.get(second)!;
  if (order === "friends") return [...byScore].sort((first, second) => second.friendCount - first.friendCount || thenByScore(first, second));
  if (order === "newest") {
    // Entries are newest first, so a place's first entry is its newest rating.
    return [...byScore].sort((first, second) => second.entries[0].createdAt.localeCompare(first.entries[0].createdAt));
  }
  if (order === "nearest" && here) {
    const distance = (summary: PlaceSummary) =>
      summary.place.lat === undefined || summary.place.lon === undefined
        ? Infinity
        : milesBetween(here, { lat: summary.place.lat, lon: summary.place.lon });
    return [...byScore].sort((first, second) => distance(first) - distance(second) || thenByScore(first, second));
  }
  return byScore;
}

/** How many filters behind the Filters button are set (kind, score, friend, not been); cuisines have their own buttons. */
export function hiddenFilterCount(filters: MapFilters): number {
  return Number(filters.kind !== null) + Number(filters.minScore !== null) + Number(filters.friendId !== null) + Number(filters.notBeenOnly);
}

/**
 * The want-to-go places nobody has rated yet that match the filters. They have no score, so a score filter hides
 * them; with a friend chosen, only the ones that friend wants to go to show; Friends only hides the ones only you want.
 */
export function filterWishes(wishes: WishItem[], filters: MapFilters, myMemberId: string): WishItem[] {
  return wishes.filter((wish) => {
    if (wish.summary || filters.minScore !== null) return false;
    if (filters.cuisine !== null && wish.place.cuisine !== filters.cuisine) return false;
    if (filters.kind !== null && wish.place.kind !== filters.kind) return false;
    if (filters.friendId !== null && !wish.wanters.some((item) => item.memberId === filters.friendId)) return false;
    if (filters.friendsOnly && !wish.wanters.some((item) => item.memberId !== myMemberId)) return false;
    return true;
  });
}

/** The places that match, in the order given. With a friend chosen, each place carries only that friend's newest rating. */
export function filterPlaces(places: PlaceSummary[], filters: MapFilters, myMemberId: string): PlaceSummary[] {
  const shown: PlaceSummary[] = [];
  for (const summary of places) {
    if (filters.cuisine !== null && summary.place.cuisine !== filters.cuisine) continue;
    if (filters.kind !== null && summary.place.kind !== filters.kind) continue;
    if (filters.notBeenOnly && summary.entries.some((entry) => entry.member.id === myMemberId)) continue;
    let candidate = summary;
    if (filters.friendsOnly) {
      const friendsEntries = summary.entries.filter((entry) => entry.member.id !== myMemberId);
      if (friendsEntries.length === 0) continue;
      // Scored again from friends' ratings alone, each friend counted once with their newest.
      candidate = summarizePlaces(friendsEntries)[0];
    }
    if (filters.friendId !== null) {
      // Entries are newest first, so the first one is the friend's newest rating.
      const newest = candidate.entries.find((entry) => entry.member.id === filters.friendId);
      if (!newest) continue;
      candidate = { place: summary.place, entries: [newest], averageRating: newest.rating, friendCount: 1 };
    }
    if (filters.minScore !== null && candidate.averageRating < filters.minScore) continue;
    shown.push(candidate);
  }
  return shown;
}

/** The part of the map on screen, as its west, south, east and north edges. */
export interface MapView {
  west: number;
  south: number;
  east: number;
  north: number;
}

/** Whether two views show the same part of the map, so a map that stopped where it was changes nothing. */
export function sameView(first: MapView, second: MapView): boolean {
  const close = (a: number, b: number) => Math.abs(a - b) < 1e-7;
  return close(first.west, second.west) && close(first.south, second.south) && close(first.east, second.east) && close(first.north, second.north);
}

/**
 * The places to list for what the map shows: those inside the view, plus places typed by hand that have no spot on
 * the map; and how many map places are outside it. Before the map reports a view, every place is listed.
 */
export function placesInView(places: PlaceSummary[], view: MapView | null): { listed: PlaceSummary[]; outside: number } {
  if (!view) return { listed: places, outside: 0 };
  const listed = places.filter(({ place }) => {
    if (place.lat === undefined || place.lon === undefined) return true;
    return place.lat >= view.south && place.lat <= view.north && place.lon >= view.west && place.lon <= view.east;
  });
  return { listed, outside: places.length - listed.length };
}
