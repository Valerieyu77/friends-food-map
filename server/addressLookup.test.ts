import { describe, expect, it } from "vitest";
import { findAddress, placeFromCensus } from "./addressLookup.js";

// What the Census address service answered for Jokbal Night Market's address on 2026-11-29, trimmed.
const jokbalAnswer = {
  result: {
    addressMatches: [
      {
        coordinates: { x: -87.871538957843, y: 42.088171177241 },
        addressComponents: { city: "NORTHBROOK", state: "IL", zip: "60062" },
        matchedAddress: "3580 MILWAUKEE AVE, NORTHBROOK, IL, 60062",
      },
    ],
  },
};

describe("a place found by its address", () => {
  it("gets the spot and a readable street and city", () => {
    expect(placeFromCensus("Jokbal Night Market", jokbalAnswer)).toEqual({
      name: "Jokbal Night Market",
      address: "3580 Milwaukee Ave",
      city: "Northbrook",
      lat: 42.088171177241,
      lon: -87.871538957843,
    });
  });

  it("is missing when the address matched nothing, or the answer is not what was expected", () => {
    expect(placeFromCensus("Nowhere", { result: { addressMatches: [] } })).toBeUndefined();
    expect(placeFromCensus("Nowhere", { error: "bad request" })).toBeUndefined();
    expect(placeFromCensus("Nowhere", null)).toBeUndefined();
  });

  it("sends the typed address to the Census service", async () => {
    const asked: string[] = [];
    const fakeFetch = (async (url: URL) => {
      asked.push(url.searchParams.get("address") ?? "");
      return new Response(JSON.stringify(jokbalAnswer));
    }) as unknown as typeof fetch;
    const place = await findAddress("Jokbal Night Market", "3580 Milwaukee Ave, Northbrook, IL 60062", fakeFetch);
    expect(asked).toEqual(["3580 Milwaukee Ave, Northbrook, IL 60062"]);
    expect(place?.city).toBe("Northbrook");
  });

  it("fails loudly when the service is down, so the form can say so", async () => {
    const downFetch = (async () => new Response("", { status: 503 })) as unknown as typeof fetch;
    await expect(findAddress("Avec", "615 W Randolph St, Chicago", downFetch)).rejects.toThrow("503");
  });
});
