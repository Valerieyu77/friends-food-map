import { describe, expect, it } from "vitest";
import { loadState } from "./loadState.js";

const ratings = [{ id: "entry-1" }];

describe("loadState", () => {
  it("is loading while anything the page needs is still on its way", () => {
    expect(loadState({ data: null, error: null })).toBe("loading");
    expect(loadState({ data: ratings, error: null }, { data: null, error: null })).toBe("loading");
  });

  it("has failed when any piece could not load, even if the rest arrived", () => {
    expect(loadState({ data: ratings, error: null }, { data: null, error: "Could not reach the app." })).toBe("failed");
    expect(loadState({ data: null, error: "Could not reach the app." }, { data: null, error: null })).toBe("failed");
  });

  it("is ready once everything arrived, including an empty list", () => {
    expect(loadState({ data: ratings, error: null }, { data: [], error: null })).toBe("ready");
  });
});
