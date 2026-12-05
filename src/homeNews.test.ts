import { describe, expect, it } from "vitest";
import type { CookedDish } from "../shared/cookedDishes.js";
import type { Entry, SavedPlace } from "../shared/types.js";
import { homeNews, newsKey } from "./homeNews.js";

function rating(id: string, createdAt: string): Entry {
  return {
    id,
    createdAt,
    rating: 8,
    place: { id: `place-${id}`, name: id },
    member: { id: "mia", name: "Mia" },
    dishes: [],
    photoUrls: [],
    reactions: [],
  };
}

function dish(id: string, createdAt: string): CookedDish {
  return { id, createdAt, name: id, verdict: "tasty", photoUrls: ["https://photos.test/a.jpg"], reactions: [], learners: [], member: { id: "mia", name: "Mia" } };
}

function wish(placeId: string, savedAt: string): SavedPlace {
  return { placeId, memberId: "jess", savedAt, place: { id: placeId, name: placeId }, photoUrls: [] };
}

describe("Home's news", () => {
  it("puts ratings, dishes and want-to-go adds together, newest first", () => {
    const news = homeNews(
      [rating("malatang", "2026-11-10T12:00:00Z"), rating("tacos", "2026-11-20T12:00:00Z")],
      [dish("stew", "2026-11-25T12:00:00Z")],
      [wish("avec", "2026-11-15T12:00:00Z")],
    );
    expect(news.map(newsKey)).toEqual(["dish-stew", "rating-tacos", "wish-jess-avec", "rating-malatang"]);
  });

  it("is empty when the group has done nothing yet", () => {
    expect(homeNews([], [], [])).toEqual([]);
  });
});
