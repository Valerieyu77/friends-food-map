import { describe, expect, it } from "vitest";
import { nearbyWishes } from "./nearby.js";
import type { WishItem } from "./saved.js";

const wish = (id: string, lat?: number): WishItem => ({
  place: { id, name: id, ...(lat === undefined ? {} : { lat, lon: -87.63 }) },
  wanters: [],
});

describe("nearbyWishes", () => {
  it("puts the closest place first and places with no coordinates last", () => {
    const list = [wish("typed-by-hand"), wish("far-diner", 41.95), wish("near-cafe", 41.885)];
    const nearby = nearbyWishes(list, { lat: 41.88, lon: -87.63 });
    expect(nearby.map((item) => item.wish.place.id)).toEqual(["near-cafe", "far-diner", "typed-by-hand"]);
    expect(nearby[0].miles).toBeCloseTo(0.35, 1);
    expect(nearby[2].miles).toBeUndefined();
  });
});
