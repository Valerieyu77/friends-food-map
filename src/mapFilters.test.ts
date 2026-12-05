import { describe, expect, it } from "vitest";
import type { CuisineId } from "../shared/cuisines.js";
import type { Entry } from "../shared/types.js";
import { NO_FILTERS, filterPlaces, filterWishes, hasFilters, hiddenFilterCount, orderPlaces, placesInView, sameView } from "./mapFilters.js";
import type { WishItem } from "./saved.js";
import { summarizePlaces } from "./places.js";

function rating(id: string, memberId: string, placeId: string, score: number, createdAt: string, cuisine?: CuisineId): Entry {
  return {
    id,
    createdAt,
    rating: score,
    place: { id: placeId, name: `Place ${placeId}`, cuisine },
    member: { id: memberId, name: memberId },
    dishes: [],
    photoUrls: [],
    reactions: [],
  };
}

// Entries arrive newest first, as the server sends them.
const places = summarizePlaces([
  rating("e6", "ana", "tacos", 9, "2026-11-06T00:00:00Z", "mexican"),
  rating("e5", "me", "noodles", 8, "2026-11-05T00:00:00Z", "chinese"),
  rating("e4", "ben", "noodles", 6, "2026-11-04T00:00:00Z", "chinese"),
  rating("e3", "ana", "noodles", 9, "2026-11-03T00:00:00Z", "chinese"),
  rating("e2", "ben", "pizza", 9, "2026-11-02T00:00:00Z", "italian"),
  rating("e1", "ana", "tacos", 5, "2026-11-01T00:00:00Z", "mexican"),
]);
const ids = (shown: { place: { id: string } }[]) => shown.map((summary) => summary.place.id).sort();

describe("filterPlaces", () => {
  it("keeps every place with no filters", () => {
    expect(ids(filterPlaces(places, NO_FILTERS, "me"))).toEqual(["noodles", "pizza", "tacos"]);
  });

  it("keeps places whose group score reaches the score, each friend counted once with their newest rating", () => {
    // noodles averages 7.67; tacos is 9, since Ana's newest rating replaced her 5; pizza is 9.
    expect(ids(filterPlaces(places, { ...NO_FILTERS, minScore: 7 }, "me"))).toEqual(["noodles", "pizza", "tacos"]);
    expect(ids(filterPlaces(places, { ...NO_FILTERS, minScore: 8 }, "me"))).toEqual(["pizza", "tacos"]);
  });

  it("with a friend, keeps only their places and scores each by their newest rating", () => {
    const shown = filterPlaces(places, { ...NO_FILTERS, friendId: "ana" }, "me");
    expect(shown.map((summary) => [summary.place.id, summary.averageRating, summary.entries.map((entry) => entry.id)])).toEqual([
      ["tacos", 9, ["e6"]],
      ["noodles", 9, ["e3"]],
    ]);
  });

  it("applies the score to the friend's own score when a friend is chosen", () => {
    // Ben gave noodles 6 and pizza 9; the group average for noodles is higher than his 6.
    expect(ids(filterPlaces(places, { ...NO_FILTERS, friendId: "ben", minScore: 8 }, "me"))).toEqual(["pizza"]);
  });

  it("hides places you rated when only new places are wanted", () => {
    expect(ids(filterPlaces(places, { ...NO_FILTERS, notBeenOnly: true }, "me"))).toEqual(["pizza", "tacos"]);
  });

  it("hides places you rated even when filtering by a friend", () => {
    expect(ids(filterPlaces(places, { ...NO_FILTERS, friendId: "ana", notBeenOnly: true }, "me"))).toEqual(["tacos"]);
  });

  it("with Friends only, scores each place from friends' ratings alone and drops places only you rated", () => {
    // Your 8 at noodles no longer counts: Ana 9 and Ben 6 make 7.5. Ben's pizza and Ana's tacos have no rating of yours.
    const withMe = summarizePlaces([rating("e7", "me", "curry", 10, "2026-11-07T00:00:00Z"), ...places.flatMap((summary) => summary.entries)]);
    const shown = filterPlaces(withMe, { ...NO_FILTERS, friendsOnly: true }, "me");
    expect(shown.map((summary) => [summary.place.id, summary.averageRating, summary.friendCount])).toEqual([
      ["tacos", 9, 1],
      ["noodles", 7.5, 2],
      ["pizza", 9, 1],
    ]);
  });

  it("applies the score to friends' scores alone with Friends only", () => {
    expect(ids(filterPlaces(places, { ...NO_FILTERS, friendsOnly: true, minScore: 8 }, "me"))).toEqual(["pizza", "tacos"]);
    expect(ids(filterPlaces(places, { ...NO_FILTERS, friendsOnly: true, minScore: 7.5 }, "me"))).toEqual(["noodles", "pizza", "tacos"]);
  });

  it("combines with the cuisine filter", () => {
    expect(ids(filterPlaces(places, { ...NO_FILTERS, cuisine: "chinese", minScore: 7 }, "me"))).toEqual(["noodles"]);
    expect(filterPlaces(places, { ...NO_FILTERS, cuisine: "italian", friendId: "ana" }, "me")).toEqual([]);
  });
});

describe("hasFilters", () => {
  it("is false with nothing chosen and true with any one filter", () => {
    expect(hasFilters(NO_FILTERS)).toBe(false);
    expect(hasFilters({ ...NO_FILTERS, notBeenOnly: true })).toBe(true);
    expect(hasFilters({ ...NO_FILTERS, friendId: "ana" })).toBe(true);
    expect(hasFilters({ ...NO_FILTERS, friendsOnly: true })).toBe(true);
  });
});

describe("hiddenFilterCount", () => {
  it("counts score, friend and not-been, but not the cuisine or Friends only, which have their own buttons", () => {
    expect(hiddenFilterCount(NO_FILTERS)).toBe(0);
    expect(hiddenFilterCount({ ...NO_FILTERS, cuisine: "thai" })).toBe(0);
    expect(hiddenFilterCount({ cuisine: "thai", kind: null, minScore: 8, friendId: "ana", notBeenOnly: true, friendsOnly: true })).toBe(3);
    expect(hiddenFilterCount({ ...NO_FILTERS, kind: "dessert" })).toBe(1);
  });
});

describe("orderPlaces", () => {
  const order = (shown: { place: { id: string } }[]) => shown.map((summary) => summary.place.id);

  it("puts the best score first, then the place more friends rated", () => {
    // pizza and tacos are both 9; noodles is 7.67. pizza and tacos tie on friends too, so tacos, rated more recently, goes first.
    expect(order(orderPlaces(places, "top"))).toEqual(["tacos", "pizza", "noodles"]);
  });

  it("puts the place most friends rated first, best score next", () => {
    expect(order(orderPlaces(places, "friends"))).toEqual(["noodles", "tacos", "pizza"]);
  });

  it("puts the place with the newest rating first", () => {
    expect(order(orderPlaces(places, "newest"))).toEqual(["tacos", "noodles", "pizza"]);
  });

  it("puts the nearest place first, and places off the map last", () => {
    const placed = summarizePlaces([
      { ...rating("n1", "ana", "far", 9, "2026-11-01T00:00:00Z"), place: { id: "far", name: "Far", lat: 41.88, lon: -87.63 } },
      { ...rating("n2", "ana", "near", 6, "2026-11-02T00:00:00Z"), place: { id: "near", name: "Near", lat: 40.11, lon: -88.23 } },
      { ...rating("n3", "ana", "nowhere", 10, "2026-11-03T00:00:00Z"), place: { id: "nowhere", name: "Nowhere" } },
    ]);
    expect(order(orderPlaces(placed, "nearest", { lat: 40.1, lon: -88.2 }))).toEqual(["near", "far", "nowhere"]);
  });

  it("goes by score when asked for the nearest but your location is not known", () => {
    expect(order(orderPlaces(places, "nearest"))).toEqual(order(orderPlaces(places, "top")));
  });
});

describe("placesInView", () => {
  // Champaign on screen; Chicago is off to the north, and one place was typed by hand with no spot on the map.
  const champaign = { west: -88.3, south: 40.05, east: -88.15, north: 40.15 };
  const spread = summarizePlaces([
    { ...rating("v1", "ana", "campus", 8, "2026-11-03T00:00:00Z"), place: { id: "campus", name: "Campus", lat: 40.11, lon: -88.23 } },
    { ...rating("v2", "ana", "chicago", 9, "2026-11-02T00:00:00Z"), place: { id: "chicago", name: "Chicago", lat: 41.88, lon: -87.63 } },
    { ...rating("v3", "ana", "typed", 7, "2026-11-01T00:00:00Z"), place: { id: "typed", name: "Typed by hand" } },
  ]);

  it("lists the places on screen and the ones with no spot on the map, and counts the rest", () => {
    const { listed, outside } = placesInView(spread, champaign);
    expect(listed.map((summary) => summary.place.id)).toEqual(["campus", "typed"]);
    expect(outside).toBe(1);
  });

  it("treats a map that stopped where it already was as the same view, so the list is not worked out again", () => {
    expect(sameView(champaign, { ...champaign })).toBe(true);
    expect(sameView(champaign, { ...champaign, north: 40.2 })).toBe(false);
  });

  it("lists everything before the map has said what it shows", () => {
    expect(placesInView(spread, null)).toEqual({ listed: spread, outside: 0 });
  });
});

describe("filterWishes", () => {
  const wish = (placeId: string, wanters: string[], place: Partial<WishItem["place"]> = {}): WishItem => ({
    place: { id: placeId, name: placeId, ...place },
    wanters: wanters.map((memberId) => ({ memberId, placeId, savedAt: "2026-11-29T00:00:00Z", place: { id: placeId, name: placeId }, photoUrls: [] })),
  });
  const wishes = [
    wish("boba", ["ana"], { kind: "drinks" }),
    wish("cake", ["me"], { kind: "dessert", cuisine: "japanese" }),
    wish("rated", ["ana"]),
  ];
  wishes[2].summary = places[0];
  const shown = (filters: object) => filterWishes(wishes, { ...NO_FILTERS, ...filters }, "me").map((item) => item.place.id);

  it("shows the places nobody has rated yet, which the rated pins do not cover", () => {
    expect(shown({})).toEqual(["boba", "cake"]);
  });

  it("follows the kind, cuisine, friend and Friends only filters, and hides them all for a score", () => {
    expect(shown({ kind: "dessert" })).toEqual(["cake"]);
    expect(shown({ cuisine: "japanese" })).toEqual(["cake"]);
    expect(shown({ friendId: "ana" })).toEqual(["boba"]);
    expect(shown({ friendsOnly: true })).toEqual(["boba"]);
    expect(shown({ minScore: 7 })).toEqual([]);
  });
});

