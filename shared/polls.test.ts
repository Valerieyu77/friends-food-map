import { describe, expect, it } from "vitest";
import { pollClosed, pollTimeLeft, pollWinners, questionFor } from "./polls.js";

const now = Date.parse("2026-12-03T18:00:00Z");
const places = [{ id: "a", name: "A" }, { id: "b", name: "B" }, { id: "c", name: "C" }];
const vote = (memberId: string, placeId: string) => ({ member: { id: memberId, name: memberId }, placeId, votedAt: "2026-12-03T17:00:00Z" });

describe("polls", () => {
  it("is open until its time or until it is ended", () => {
    expect(pollClosed({ closesAt: "2026-12-03T19:00:00Z" }, now)).toBe(false);
    expect(pollClosed({ closesAt: "2026-12-03T17:59:00Z" }, now)).toBe(true);
    expect(pollClosed({ closesAt: "2026-12-03T19:00:00Z", endedAt: "2026-12-03T17:30:00Z" }, now)).toBe(true);
  });

  it("says how long is left", () => {
    expect(pollTimeLeft({ closesAt: "2026-12-03T18:45:00Z" }, now)).toBe("Closes in 45 min");
    expect(pollTimeLeft({ closesAt: "2026-12-03T21:00:00Z" }, now)).toBe("Closes in 3 h");
    expect(pollTimeLeft({ closesAt: "2026-12-03T17:00:00Z" }, now)).toBe("Ended");
  });

  it("picks the most voted place, all of them on a tie, and none before any vote", () => {
    expect(pollWinners({ options: places, votes: [vote("x", "b"), vote("y", "b"), vote("z", "a")] })).toEqual(["b"]);
    expect(pollWinners({ options: places, votes: [vote("x", "a"), vote("y", "c")] })).toEqual(["a", "c"]);
    expect(pollWinners({ options: places, votes: [] })).toEqual([]);
  });

  it("asks a question that fits the kind of place", () => {
    expect(questionFor("restaurant")).toBe("Where should we eat?");
    expect(questionFor("dessert")).toBe("Where should we go for dessert?");
  });
});
