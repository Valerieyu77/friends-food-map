import type { CookedDish } from "../shared/cookedDishes.js";
import type { Entry, SavedPlace } from "../shared/types.js";

/** One thing new in the group on Home: a rating, a dish someone cooked, or someone adding a place to Want to go. */
export type NewsItem =
  | { kind: "rating"; entry: Entry; at: string }
  | { kind: "dish"; dish: CookedDish; at: string }
  | { kind: "wish"; saved: SavedPlace; at: string };

/** Everything new from the group, newest first: ratings, dishes and want-to-go adds together. */
export function homeNews(entries: Entry[], dishes: CookedDish[], saved: SavedPlace[]): NewsItem[] {
  const items: NewsItem[] = [
    ...entries.map((entry): NewsItem => ({ kind: "rating", entry, at: entry.createdAt })),
    ...dishes.map((dish): NewsItem => ({ kind: "dish", dish, at: dish.createdAt })),
    ...saved.map((item): NewsItem => ({ kind: "wish", saved: item, at: item.savedAt })),
  ];
  return items.sort((first, second) => Date.parse(second.at) - Date.parse(first.at));
}

export function newsKey(item: NewsItem): string {
  if (item.kind === "rating") return `rating-${item.entry.id}`;
  if (item.kind === "dish") return `dish-${item.dish.id}`;
  return `wish-${item.saved.memberId}-${item.saved.placeId}`;
}
