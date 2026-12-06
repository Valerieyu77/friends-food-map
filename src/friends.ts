import type { Entry } from "../shared/types.js";

const MIN_SHARED_PLACES = 2;

/** Each place someone rated, once, with their newest rating of it; newest first. `entries` must be newest first. */
export function latestRatings(entries: Entry[], memberId: string): Entry[] {
  const seen = new Set<string>();
  return entries.filter((entry) => {
    if (entry.member.id !== memberId || seen.has(entry.place.id)) return false;
    seen.add(entry.place.id);
    return true;
  });
}

/** The score this friend gave the same place on their visit before this one; missing for a first visit. `entries` must be newest first. */
export function previousRating(entries: Entry[], entry: Entry): number | undefined {
  const index = entries.findIndex((candidate) => candidate.id === entry.id);
  if (index === -1) return undefined;
  return entries
    .slice(index + 1)
    .find((older) => older.member.id === entry.member.id && older.place.id === entry.place.id)?.rating;
}

/** "Was 7 → now 9", or "Same 8 as last visit", for a friend's repeat visit; undefined for a first visit. */
export function scoreChange(entries: Entry[], entry: Entry): string | undefined {
  const before = previousRating(entries, entry);
  if (before === undefined) return undefined;
  return before === entry.rating ? `Same ${before} as last visit` : `Was ${before} → now ${entry.rating}`;
}

/** The best-rated places first, ties to the newer rating. */
export function topRated(ratings: Entry[], count: number): Entry[] {
  return [...ratings]
    .sort((first, second) => second.rating - first.rating || second.createdAt.localeCompare(first.createdAt))
    .slice(0, count);
}

/** One place both people rated, with each one's newest score. */
export interface SharedPlace {
  place: Entry["place"];
  mine: number;
  theirs: number;
}

export interface TasteMatch {
  /** How many places both people rated. */
  shared: number;
  /** 100 when they always agree, 10 points less per point they differ on average; missing until 2 places are shared. */
  percent: number | undefined;
  /** The places both rated, newest of the friend's ratings first. */
  places: SharedPlace[];
}

export function tasteMatch(entries: Entry[], myId: string, friendId: string): TasteMatch {
  const mine = new Map(latestRatings(entries, myId).map((entry) => [entry.place.id, entry.rating]));
  const places = latestRatings(entries, friendId)
    .filter((entry) => mine.has(entry.place.id))
    .map((entry) => ({ place: entry.place, mine: mine.get(entry.place.id)!, theirs: entry.rating }));
  if (places.length < MIN_SHARED_PLACES) return { shared: places.length, percent: undefined, places };
  const averageDifference = places.reduce((total, shared) => total + Math.abs(shared.mine - shared.theirs), 0) / places.length;
  return { shared: places.length, percent: Math.round(100 - averageDifference * 10), places };
}

/** Within a point of each other: agreeing. Three or more apart: a real difference of taste. */
const AGREE_WITHIN = 1;
const DIFFER_BY = 3;
const HIGHLIGHTS = 2;

function gap(shared: SharedPlace): number {
  return Math.abs(shared.mine - shared.theirs);
}

/** The places two people agree on most (the best-loved first) and differ on most, a couple of each. */
export function matchHighlights(match: TasteMatch): { agree: SharedPlace[]; differ: SharedPlace[] } {
  return {
    agree: match.places
      .filter((shared) => gap(shared) <= AGREE_WITHIN)
      .sort((first, second) => gap(first) - gap(second) || second.mine + second.theirs - (first.mine + first.theirs))
      .slice(0, HIGHLIGHTS),
    differ: match.places
      .filter((shared) => gap(shared) >= DIFFER_BY)
      .sort((first, second) => gap(second) - gap(first))
      .slice(0, HIGHLIGHTS),
  };
}

export interface TasteScore {
  /** The friends' scores averaged, each counting as much as their taste matches yours; one decimal. */
  score: number;
  /** The friends whose scores went into it, with their taste match, closest taste first. */
  friends: { member: Entry["member"]; percent: number }[];
}

/**
 * A place's score for your taste: friends who rated it, each weighted by their taste match with you. Missing when
 * you rated it yourself, or when no friend who rated it has a taste match with you yet.
 */
export function tasteScore(entries: Entry[], myId: string, placeId: string): TasteScore | undefined {
  const ratings = entries.filter((entry) => entry.place.id === placeId);
  if (ratings.some((entry) => entry.member.id === myId)) return undefined;
  const weighted = latestRatingsOfAll(ratings)
    .map((entry) => ({ entry, weight: tasteMatch(entries, myId, entry.member.id).percent ?? 0 }))
    .filter(({ weight }) => weight > 0)
    .sort((first, second) => second.weight - first.weight);
  const totalWeight = weighted.reduce((total, { weight }) => total + weight, 0);
  if (totalWeight === 0) return undefined;
  const score = weighted.reduce((total, { entry, weight }) => total + entry.rating * weight, 0) / totalWeight;
  return { score: Math.round(score * 10) / 10, friends: weighted.map(({ entry, weight }) => ({ member: entry.member, percent: weight })) };
}

/** Each person's newest rating among these, once per person. `entries` must be newest first. */
function latestRatingsOfAll(entries: Entry[]): Entry[] {
  const seen = new Set<string>();
  return entries.filter((entry) => {
    if (seen.has(entry.member.id)) return false;
    seen.add(entry.member.id);
    return true;
  });
}
