import { describe, expect, it } from "vitest";
import type { CookedDish } from "../shared/cookedDishes.js";
import type { CuisineId } from "../shared/cuisines.js";
import type { Entry, SavedPlace } from "../shared/types.js";
import { isEmptyRecap, monthName, monthRecap, recapMonthFor, recapMonths } from "./recap.js";

const me = { id: "me", name: "Valerie" };
const friend = { id: "friend", name: "Ann" };
const november = { year: 2026, month: 10 };
// Local dates, the way the phone sees them.
const on = (month: number, day: number) => new Date(2026, month, day, 12).toISOString();

let nextId = 0;
function rating(day: number, score: number, extra: Partial<Entry> & { cuisine?: CuisineId } = {}): Entry {
  nextId += 1;
  const { cuisine, ...rest } = extra;
  return {
    id: `e${nextId}`,
    createdAt: on(10, day),
    rating: score,
    dishes: [],
    photoUrls: [],
    reactions: [],
    place: { id: `p${nextId}`, name: `Place ${nextId}`, cuisine },
    member: me,
    ...rest,
  };
}

function dish(day: number, verdict: CookedDish["verdict"], photoUrls: string[] = []): CookedDish {
  nextId += 1;
  return { id: `d${nextId}`, createdAt: on(10, day), name: `Dish ${nextId}`, verdict, photoUrls, reactions: [], learners: [], member: me };
}

function save(month: number, day: number, memberId = "me"): SavedPlace {
  return { placeId: `s${day}`, memberId, savedAt: on(month, day), place: { id: `s${day}`, name: "Saved" }, photoUrls: [] };
}

describe("monthRecap", () => {
  it("counts only my own ratings, dishes and saves from that month", () => {
    const entries = [rating(3, 8), rating(9, 6), { ...rating(4, 10), member: friend }, { ...rating(1, 9), createdAt: on(9, 30) }];
    const recap = monthRecap(entries, [dish(5, "tasty"), { ...dish(6, "again"), member: friend }], [save(10, 2), save(10, 3, "friend"), save(11, 1)], "me", november);
    expect(recap.placesTried).toBe(2);
    expect(recap.averageScore).toBe(7);
    expect(recap.dishesCooked).toBe(1);
    expect(recap.wantToGoAdded).toBe(1);
    expect(isEmptyRecap(recap)).toBe(false);
  });

  it("picks the top score as the favorite, preferring one with a photo", () => {
    const plain = rating(20, 9);
    const withPhoto = rating(10, 9, { photoUrls: ["a.jpg"] });
    expect(monthRecap([plain, withPhoto, rating(5, 7)], [], [], "me", november).favorite).toBe(withPhoto);
  });

  it("finds the most eaten cuisine, leaving out Other", () => {
    const entries = [rating(1, 7, { cuisine: "other" }), rating(2, 7, { cuisine: "other" }), rating(3, 7, { cuisine: "chinese" })];
    expect(monthRecap(entries, [], [], "me", november).topCuisine).toEqual({ cuisine: "chinese", count: 1 });
  });

  it("finds the biggest spend and a cheap place that was still good", () => {
    const fancy = rating(1, 8, { priceAmount: 120 });
    const cheapButBad = rating(2, 4, { priceAmount: 5 });
    const cheapAndGood = rating(3, 9, { priceAmount: 12 });
    const recap = monthRecap([fancy, cheapButBad, cheapAndGood, rating(4, 10)], [], [], "me", november);
    expect(recap.biggestSpend).toBe(fancy);
    expect(recap.cheapestFind).toBe(cheapAndGood);
  });

  it("does not call one priced place both the biggest spend and the cheapest find", () => {
    const only = rating(1, 9, { priceAmount: 30 });
    const recap = monthRecap([only], [], [], "me", november);
    expect(recap.biggestSpend).toBe(only);
    expect(recap.cheapestFind).toBeUndefined();
  });

  it("picks the best cooked dish by its verdict", () => {
    const best = dish(8, "restaurant");
    expect(monthRecap([], [dish(2, "tasty", ["x.jpg"]), best, dish(9, "fail")], [], "me", november).bestDish).toBe(best);
  });

  it("is empty for a month with nothing from me", () => {
    const recap = monthRecap([{ ...rating(4, 10), member: friend }], [], [], "me", november);
    expect(isEmptyRecap(recap)).toBe(true);
    expect(recap.averageScore).toBeUndefined();
    expect(recap.favorite).toBeUndefined();
  });
});

describe("which month", () => {
  it("opens on last month during the first week, then on this month", () => {
    expect(recapMonthFor(new Date(2026, 11, 4))).toEqual(november);
    expect(recapMonthFor(new Date(2026, 11, 8))).toEqual({ year: 2026, month: 11 });
    expect(recapMonthFor(new Date(2027, 0, 2))).toEqual({ year: 2026, month: 11 });
  });

  it("names the year only when it is not this year", () => {
    expect(monthName(november, new Date(2026, 11, 4))).toBe("November");
    expect(monthName(november, new Date(2027, 0, 2))).toBe("November 2026");
  });

  it("lists every month from my first rating to now", () => {
    const months = recapMonths([{ ...rating(1, 8), createdAt: on(8, 20) }], [], [], "me", new Date(2026, 11, 4));
    expect(months.map((month) => month.month)).toEqual([8, 9, 10, 11]);
  });

  it("lists just this month for someone with nothing yet", () => {
    expect(recapMonths([], [], [], "me", new Date(2026, 11, 4))).toEqual([{ year: 2026, month: 11 }]);
  });
});
