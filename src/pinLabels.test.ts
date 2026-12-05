import { describe, expect, it } from "vitest";
import type { Entry } from "../shared/types.js";
import { bestScore, friendCountLabel, starScore } from "./pinLabels.js";
import { summarizePlaces } from "./places.js";

function entry(placeId: string, memberId: string, rating: number, createdAt: string): Entry {
  return {
    id: `${placeId}-${memberId}-${createdAt}`,
    createdAt,
    rating,
    dishes: [],
    photoUrls: [],
    reactions: [],
    place: { id: placeId, name: placeId, lat: 40.1, lon: -88.2 },
    member: { id: memberId, name: memberId },
  };
}

describe("pin labels", () => {
  it("shows the score with a star, whole numbers without a decimal", () => {
    expect(starScore(9.25)).toBe("★ 9.3");
    expect(starScore(8)).toBe("★ 8");
  });

  it("counts friends in the singular and the plural", () => {
    expect(friendCountLabel(1)).toBe("1 friend");
    expect(friendCountLabel(3)).toBe("3 friends");
  });

  it("puts the best place's score on a bubble of merged places, each friend counted once", () => {
    // Ana went back to Noodles and now gives it 9; her first visit's 4 no longer counts.
    const places = summarizePlaces([
      entry("noodles", "ana", 9, "2026-11-20"),
      entry("noodles", "ana", 4, "2026-11-01"),
      entry("noodles", "ben", 10, "2026-11-02"),
      entry("tacos", "ben", 7, "2026-11-03"),
    ]);
    expect(bestScore(places)).toBe(9.5);
  });
});
