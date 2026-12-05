import type { Entry, Member, Place, SavedPlace } from "../shared/types.js";
import type { PlaceSummary } from "./places.js";
import type { WishPin } from "./screens/FoodMap.js";

/** A saved place you have since been to, with the rating you posted after saving it. */
export interface BeenThere {
  summary: PlaceSummary;
  visit: Entry;
}

/**
 * Your newest rating of a saved place posted after you saved it. A rating from before the save
 * does not count, so saving a place to go back to keeps it on the want-to-go list.
 */
export function visitAfterSaving(entries: Entry[], item: SavedPlace): Entry | undefined {
  const savedAt = Date.parse(item.savedAt);
  // Entries are newest first, so the first match is the newest visit.
  return entries.find(
    (entry) => entry.member.id === item.memberId && entry.place.id === item.placeId && Date.parse(entry.createdAt) >= savedAt,
  );
}

/** Splits your saved places into those still to visit (in saved order) and those you have rated since (newest visit first). */
export function splitSaved(saved: SavedPlace[], places: PlaceSummary[], memberId: string) {
  const wantToGo: PlaceSummary[] = [];
  const beenThere: BeenThere[] = [];
  for (const item of saved) {
    if (item.memberId !== memberId) continue;
    // A place drops off when every review of it is deleted.
    const summary = places.find((candidate) => candidate.place.id === item.placeId);
    if (!summary) continue;
    const visit = visitAfterSaving(summary.entries, item);
    if (visit) beenThere.push({ summary, visit });
    else wantToGo.push(summary);
  }
  beenThere.sort((first, second) => Date.parse(second.visit.createdAt) - Date.parse(first.visit.createdAt));
  return { wantToGo, beenThere };
}

/** A place on the group's want-to-go list: who wants to go (each with their note and link), and the group's ratings if any. */
export interface WishItem {
  place: Place;
  /** The group's ratings of the place; missing when nobody has been yet. */
  summary?: PlaceSummary;
  /** Everyone still wanting to go, newest first; someone who rated it after saving it has been. */
  wanters: SavedPlace[];
}

/** The group's want-to-go list, one item per place, the place saved most recently first. */
export function groupWishlist(saved: SavedPlace[], places: PlaceSummary[]): WishItem[] {
  const byPlace = new Map<string, WishItem>();
  // Saved items arrive newest first, so places come out in the order they were last saved.
  for (const item of saved) {
    const summary = places.find((candidate) => candidate.place.id === item.placeId);
    if (summary && visitAfterSaving(summary.entries, item)) continue;
    const wish = byPlace.get(item.placeId) ?? { place: summary?.place ?? item.place, ...(summary ? { summary } : {}), wanters: [] };
    wish.wanters.push(item);
    byPlace.set(item.placeId, wish);
  }
  return [...byPlace.values()];
}

/** The photos friends added to a want-to-go place, the newest saver's first. */
export function wishPhotos(wish: WishItem): string[] {
  return wish.wanters.flatMap((item) => item.photoUrls);
}

/** Want-to-go places nobody has rated, as bookmark pins with the people who want to go; places without a spot are left out. */
export function wishPinsFor(wishes: WishItem[], members: Member[]): WishPin[] {
  return wishes.flatMap((wish): WishPin[] => {
    const { lat, lon } = wish.place;
    if (wish.summary || lat === undefined || lon === undefined) return [];
    const wanters = wish.wanters.flatMap((item) => members.filter((member) => member.id === item.memberId));
    return [{ place: { ...wish.place, lat, lon }, wanters }];
  });
}
