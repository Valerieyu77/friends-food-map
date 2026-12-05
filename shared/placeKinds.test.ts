import { describe, expect, it } from "vitest";
import { isPlaceKind, kindFromMapTags, placeKindById } from "./placeKinds.js";

describe("place kinds", () => {
  it("guesses the kind from the map's tags", () => {
    expect(kindFromMapTags("amenity", "restaurant")).toBe("restaurant");
    expect(kindFromMapTags("amenity", "fast_food")).toBe("quick-bite");
    expect(kindFromMapTags("amenity", "cafe")).toBe("cafe");
    expect(kindFromMapTags("shop", "bakery")).toBe("dessert");
    expect(kindFromMapTags("amenity", "pub")).toBe("bar");
    expect(kindFromMapTags("shop", "tea")).toBe("drinks");
  });

  it("does not guess for places that are not about food or drink", () => {
    expect(kindFromMapTags("tourism", "hotel")).toBeUndefined();
    expect(kindFromMapTags(undefined, undefined)).toBeUndefined();
  });

  it("knows its own kinds and nothing else", () => {
    expect(isPlaceKind("brunch")).toBe(true);
    expect(isPlaceKind("Brunch")).toBe(false);
    expect(placeKindById("dessert")?.label).toBe("Dessert");
    expect(placeKindById(null)).toBeUndefined();
  });
});
