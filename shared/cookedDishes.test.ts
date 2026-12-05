import { describe, expect, it } from "vitest";
import { cookingTime, verdictFromStars, verdictText } from "./cookedDishes.js";

describe("cookingTime", () => {
  it("reads in hours and minutes, leaving out whichever is zero", () => {
    expect([5, 45, 60, 90, 125].map(cookingTime)).toEqual(["5 min", "45 min", "1 h", "1 h 30 min", "2 h 5 min"]);
  });
});

describe("verdicts", () => {
  it("reads as an emoji and a few words", () => {
    expect(verdictText("again")).toBe("🤤 Make it again");
  });

  it("gives a dish from before verdicts the one closest to its stars", () => {
    expect([verdictFromStars(1, 1, 1), verdictFromStars(3, 4, 4), verdictFromStars(5, 5, 5)]).toEqual(["fail", "again", "restaurant"]);
  });
});
