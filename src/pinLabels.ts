import { formatRating } from "./places.js";
import type { PlaceSummary } from "./places.js";

/** "★ 9.2": a place's score as its pin shows it. */
export function starScore(rating: number): string {
  return `★ ${formatRating(rating)}`;
}

/** "1 friend", "3 friends": how many people's ratings make up a place's score. */
export function friendCountLabel(count: number): string {
  return `${count} ${count === 1 ? "friend" : "friends"}`;
}

/** The best score among places merged into one bubble on the map. */
export function bestScore(places: PlaceSummary[]): number {
  return Math.max(...places.map((summary) => summary.averageRating));
}
