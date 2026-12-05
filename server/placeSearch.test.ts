import { describe, expect, it } from "vitest";
import { mergeResults, normalizeResults, rankResults, searchPlaces, sortByDistance } from "./placeSearch.js";

const feature = (properties: object, coordinates: [number, number] = [-87.64, 41.88]) => ({
  geometry: { coordinates },
  properties,
});

describe("normalizeResults", () => {
  it("turns a search result into a place with address and coordinates", () => {
    const places = normalizeResults({
      features: [
        feature({ osm_id: 5, osm_type: "N", osm_key: "amenity", name: "Girl & The Goat", street: "West Randolph Street", housenumber: "809", city: "Chicago" }),
      ],
    });
    expect(places).toEqual([
      { osmKey: "N5", name: "Girl & The Goat", address: "809 West Randolph Street", city: "Chicago", lat: 41.88, lon: -87.64 },
    ]);
  });

  it("guesses what kind of place it is from the map's tags", () => {
    const places = normalizeResults({
      features: [
        feature({ osm_id: 1, osm_type: "N", osm_key: "amenity", osm_value: "cafe", name: "Sawada Coffee" }),
        feature({ osm_id: 2, osm_type: "N", osm_key: "shop", osm_value: "bakery", name: "Bake Shop" }),
        feature({ osm_id: 3, osm_type: "N", osm_key: "amenity", osm_value: "restaurant", name: "Au Cheval" }),
      ],
    });
    expect(places.map((place) => place.kind)).toEqual(["cafe", "dessert", "restaurant"]);
  });

  it("drops cities, counties and results without a name", () => {
    const places = normalizeResults({
      features: [
        feature({ osm_id: 1, osm_type: "R", osm_key: "place", name: "Champaign" }),
        feature({ osm_id: 2, osm_type: "N", osm_key: "amenity" }),
        feature({ osm_id: 3, osm_type: "N", osm_key: "amenity", name: "Sam's Cafe" }),
      ],
    });
    expect(places.map((place) => place.name)).toEqual(["Sam's Cafe"]);
  });

  it("drops a second listing of the same place that has no address", () => {
    const places = normalizeResults({
      features: [
        feature({ osm_id: 1, osm_type: "N", osm_key: "amenity", name: "Girl & The Goat", street: "West Randolph Street", housenumber: "809" }),
        feature({ osm_id: 2, osm_type: "N", osm_key: "amenity", name: "Girl & The Goat" }),
      ],
    });
    expect(places.map((place) => place.osmKey)).toEqual(["N1"]);
  });

  it("returns nothing when the service sends no results", () => {
    expect(normalizeResults({})).toEqual([]);
  });
});

describe("sortByDistance", () => {
  it("puts the closest place first and places without coordinates last", () => {
    const champaign = { lat: 40.1164, lon: -88.2434 };
    const sorted = sortByDistance(
      [
        { name: "Starbucks Chicago", lat: 41.88, lon: -87.63 },
        { name: "Typed by hand" },
        { name: "Starbucks Green Street", lat: 40.11, lon: -88.22 },
      ],
      champaign,
    );
    expect(sorted.map((place) => place.name)).toEqual(["Starbucks Green Street", "Starbucks Chicago", "Typed by hand"]);
  });
});

describe("mergeResults", () => {
  const mappedAvec = { osmKey: "N1", name: "avec", address: "615 West Randolph Street", city: "Chicago", lat: 41.8843, lon: -87.6432 };
  const knownAvec = { osmKey: "ov:a3", name: "avec Restaurant", address: "615 W Randolph St", city: "Chicago", lat: 41.8844, lon: -87.6431, kind: "bar" as const };
  const knownOtherAvec = { osmKey: "ov:a2", name: "Avec River North", city: "Chicago", lat: 41.8941, lon: -87.6332, cuisine: "mediterranean" as const };
  const knownAmbar = { osmKey: "ov:a1", name: "AMBAR Restaurant, Chicago", city: "Chicago", lat: 41.8946, lon: -87.6311 };

  it("lists a place both sources know once, as the map's, with the known place's kind", () => {
    expect(mergeResults([mappedAvec], [knownAvec])).toEqual([{ ...mappedAvec, kind: "bar" }]);
  });

  it("keeps places only one source knows, and the same name a mile away as another place", () => {
    expect(mergeResults([mappedAvec], [knownAvec, knownOtherAvec, knownAmbar]).map((place) => place.osmKey)).toEqual(["N1", "ov:a2", "ov:a1"]);
  });
});

describe("mergeResults with generic words", () => {
  it("treats Topo Gigio Ristorante and Topo Gigio Inc at the same address as one place", () => {
    const merged = mergeResults(
      [{ osmKey: "N9", name: "Topo Gigio Ristorante", lat: 41.9101, lon: -87.6347 }],
      [
        { osmKey: "ov:t1", name: "Topo Gigio Ristorante", lat: 41.9102, lon: -87.6346, cuisine: "italian" },
        { osmKey: "ov:t2", name: "Topo Gigio Inc", lat: 41.9101, lon: -87.6346 },
      ],
    );
    expect(merged).toEqual([{ osmKey: "N9", name: "Topo Gigio Ristorante", lat: 41.9101, lon: -87.6347, cuisine: "italian" }]);
  });
});

describe("rankResults", () => {
  it("puts the place whose name has every searched word first, even when others are closer", () => {
    const champaign = { lat: 40.11, lon: -88.23 };
    const ranked = rankResults(
      [
        { osmKey: "N1", name: "The Berghoff Restaurant", lat: 41.879, lon: -87.629 },
        { osmKey: "ov:a1", name: "AMBAR Restaurant, Chicago", lat: 41.895, lon: -87.631 },
        { osmKey: "N2", name: "Lou Mitchell's Restaurant", lat: 41.878, lon: -87.641 },
      ],
      "AMBAR Restaurant, Chicago",
      champaign,
    );
    expect(ranked.map((place) => place.osmKey)).toEqual(["ov:a1", "N2", "N1"]);
  });
});

describe("searchPlaces", () => {
  it("still finds known places when the map's search is down", async () => {
    const realFetch = globalThis.fetch;
    globalThis.fetch = async () => new Response("down", { status: 503 });
    try {
      const found = await searchPlaces("ambar", undefined, async () => [{ osmKey: "ov:a1", name: "AMBAR Restaurant, Chicago" }]);
      expect(found.map((place) => place.name)).toEqual(["AMBAR Restaurant, Chicago"]);
      await expect(searchPlaces("ambar", undefined, async () => Promise.reject(new Error("database down")))).rejects.toThrow();
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});

