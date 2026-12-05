import { describe, expect, it } from "vitest";
import { nameLines, sliceAt, spinTarget, wheelLabel } from "./spin.js";

describe("the wheel", () => {
  it("stops with the chosen slice under the pointer, after at least five whole turns", () => {
    for (const [current, index, count] of [[0, 0, 4], [123, 2, 5], [1980, 6, 7], [37, 11, 12]]) {
      const target = spinTarget(current, index, count);
      expect(sliceAt(target, count)).toBe(index);
      expect(target - current).toBeGreaterThanOrEqual(5 * 360);
      expect(target - current).toBeLessThan(6 * 360);
    }
  });

  it("reads the slice under the pointer from a rotation", () => {
    expect(sliceAt(0, 4)).toBe(0);
    expect(sliceAt(-10, 4)).toBe(0);
    expect(sliceAt(10, 4)).toBe(3);
  });
});

describe("names on the wheel", () => {
  it("keeps short names on one line and splits long ones at the space nearest the middle", () => {
    expect(nameLines("Kasama")).toEqual(["Kasama"]);
    expect(nameLines("Jokbal Night Market Glenview")).toEqual(["Jokbal Night", "Market Glenview"]);
    expect(nameLines("Supercalifragilistic")).toEqual(["Supercalif", "ragilistic"]);
  });

  it("shrinks the letters to fit the whole name, and more when there are many slices", () => {
    const short = wheelLabel("Kasama", 3);
    const long = wheelLabel("AMBAR Restaurant, Chicago", 3);
    expect(short.fontSize).toBe(11);
    expect(long.fontSize).toBeLessThan(short.fontSize);
    expect(long.lines.join(" ")).toBe("AMBAR Restaurant, Chicago");
    expect(wheelLabel("AMBAR Restaurant, Chicago", 20).fontSize).toBeLessThan(long.fontSize);
  });
});
