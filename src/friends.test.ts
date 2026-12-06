import { describe, expect, it } from "vitest";
import type { Entry } from "../shared/types.js";
import { latestRatings, matchHighlights, previousRating, scoreChange, tasteMatch, tasteScore, topRated } from "./friends.js";

function rating(id: string, memberId: string, placeId: string, score: number, createdAt: string): Entry {
  return {
    id,
    createdAt,
    rating: score,
    place: { id: placeId, name: `Place ${placeId}` },
    member: { id: memberId, name: memberId },
    dishes: [],
    photoUrls: [],
    reactions: [],
  };
}

// Entries arrive newest first, as the server sends them.
const entries = [
  rating("e5", "ana", "tacos", 9, "2026-11-05T00:00:00Z"),
  rating("e4", "ben", "noodles", 6, "2026-11-04T00:00:00Z"),
  rating("e3", "ana", "noodles", 7, "2026-11-03T00:00:00Z"),
  rating("e2", "ben", "tacos", 8, "2026-11-02T00:00:00Z"),
  rating("e1", "ana", "tacos", 4, "2026-11-01T00:00:00Z"),
];

describe("latestRatings", () => {
  it("lists each place a friend rated once, with their newest score, newest first", () => {
    expect(latestRatings(entries, "ana").map((entry) => [entry.place.id, entry.rating])).toEqual([
      ["tacos", 9],
      ["noodles", 7],
    ]);
  });

  it("is empty for someone who has not rated anything", () => {
    expect(latestRatings(entries, "cleo")).toEqual([]);
  });
});

describe("previousRating", () => {
  it("is the same friend's score from their visit before this one", () => {
    expect(previousRating(entries, entries[0])).toBe(4);
  });

  it("is missing for a first visit, and ignores other friends' scores", () => {
    expect(previousRating(entries, entries[4])).toBeUndefined();
    expect(previousRating(entries, entries[3])).toBeUndefined();
  });
});

describe("scoreChange", () => {
  it("says how a repeat visit's score moved, or that it stayed the same", () => {
    expect(scoreChange(entries, entries[0])).toBe("Was 4 → now 9");
    expect(scoreChange([entries[0], { ...entries[4], rating: 9 }], entries[0])).toBe("Same 9 as last visit");
    expect(scoreChange(entries, entries[4])).toBeUndefined();
  });
});

describe("topRated", () => {
  it("takes the best scores first, ties to the newer rating", () => {
    const list = [
      rating("a", "ana", "p1", 8, "2026-11-01T00:00:00Z"),
      rating("b", "ana", "p2", 9, "2026-11-02T00:00:00Z"),
      rating("c", "ana", "p3", 8, "2026-11-03T00:00:00Z"),
    ];
    expect(topRated(list, 2).map((entry) => entry.place.id)).toEqual(["p2", "p3"]);
  });
});

describe("tasteMatch", () => {
  it("compares the places both rated, using each person's newest score", () => {
    // Tacos: 9 vs 8, noodles: 7 vs 6, so they are 1 point apart on average.
    const match = tasteMatch(entries, "ana", "ben");
    expect(match.shared).toBe(2);
    expect(match.percent).toBe(90);
    expect(match.places.map((shared) => [shared.place.id, shared.mine, shared.theirs])).toEqual([["noodles", 7, 6], ["tacos", 9, 8]]);
  });

  it("has no percent until two places are shared", () => {
    expect(tasteMatch(entries.slice(0, 2), "ana", "ben")).toMatchObject({ shared: 0, percent: undefined });
    expect(tasteMatch([entries[0], entries[3]], "ana", "ben")).toMatchObject({ shared: 1, percent: undefined });
  });
});

describe("matchHighlights", () => {
  const both = [
    rating("a1", "me", "kasama", 9, "2026-11-09T00:00:00Z"),
    rating("b1", "ann", "kasama", 9, "2026-11-08T00:00:00Z"),
    rating("a2", "me", "diner", 6, "2026-11-07T00:00:00Z"),
    rating("b2", "ann", "diner", 7, "2026-11-06T00:00:00Z"),
    rating("a3", "me", "sushi", 9, "2026-11-05T00:00:00Z"),
    rating("b3", "ann", "sushi", 4, "2026-11-04T00:00:00Z"),
    rating("a4", "me", "pizza", 5, "2026-11-03T00:00:00Z"),
    rating("b4", "ann", "pizza", 7, "2026-11-02T00:00:00Z"),
  ];

  it("puts the closest scores first among agreements, and only real gaps among differences", () => {
    const { agree, differ } = matchHighlights(tasteMatch(both, "me", "ann"));
    expect(agree.map((shared) => shared.place.id)).toEqual(["kasama", "diner"]);
    // Pizza is only 2 apart, which is not a real difference.
    expect(differ.map((shared) => shared.place.id)).toEqual(["sushi"]);
  });
});

describe("tasteScore", () => {
  // Ann agrees with me (100%), Ben does not (60%): both rated tacos and noodles with me.
  const group = [
    rating("n1", "ann", "new", 9, "2026-11-10T00:00:00Z"),
    rating("n2", "ben", "new", 4, "2026-11-10T00:00:00Z"),
    rating("t1", "me", "tacos", 8, "2026-11-01T00:00:00Z"),
    rating("t2", "ann", "tacos", 8, "2026-11-01T00:00:00Z"),
    rating("t3", "ben", "tacos", 4, "2026-11-01T00:00:00Z"),
    rating("o1", "me", "noodles", 6, "2026-11-01T00:00:00Z"),
    rating("o2", "ann", "noodles", 6, "2026-11-01T00:00:00Z"),
    rating("o3", "ben", "noodles", 2, "2026-11-01T00:00:00Z"),
  ];

  it("leans toward the friends whose taste matches mine", () => {
    // (9 × 100 + 4 × 60) / 160 = 7.125, closer to Ann's 9 than the plain average of 6.5.
    expect(tasteScore(group, "me", "new")).toEqual({
      score: 7.1,
      friends: [
        { member: { id: "ann", name: "ann" }, percent: 100 },
        { member: { id: "ben", name: "ben" }, percent: 60 },
      ],
    });
  });

  it("is missing for a place I rated, or when no friend who rated it has a match with me", () => {
    expect(tasteScore(group, "me", "tacos")).toBeUndefined();
    expect(tasteScore(group.slice(0, 2), "me", "new")).toBeUndefined();
  });
});
