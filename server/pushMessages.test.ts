import { describe, expect, it } from "vitest";
import type { Entry } from "../shared/types.js";
import { dishReactionMessage, learnMessage, newDishMessage, pollMessage, recipeMessage, versionMessage, newRatingMessage, reactionMessage } from "./pushMessages.js";

const group = { id: "g1", name: "Chicago trip" };

function rating(note?: string): Entry {
  return {
    id: "e1",
    createdAt: "2026-11-16T00:00:00Z",
    rating: 8,
    note,
    place: { id: "tacos", name: "Tacos" },
    member: { id: "ana", name: "Ana" },
    dishes: [],
    photoUrls: [],
    reactions: [],
  };
}

describe("newRatingMessage", () => {
  it("names the friend, the place and the score, with the note's first line, and opens the place in that group", () => {
    expect(newRatingMessage(rating("\nBest al pastor\nGo early"), group)).toEqual({
      title: "Ana rated Tacos 8/10",
      body: "Best al pastor",
      url: "/places/tacos?group=g1",
    });
  });

  it("names the group when there is no note, and shortens a long note", () => {
    expect(newRatingMessage(rating(), group).body).toBe("In Chicago trip");
    const body = newRatingMessage(rating("a".repeat(300)), group).body;
    expect(body).toHaveLength(120);
    expect(body.endsWith("…")).toBe(true);
  });
});

describe("reactionMessage", () => {
  it("says who reacted with which emoji to which review", () => {
    expect(reactionMessage(rating(), "Ben", "yum", group)).toEqual({
      title: "Ben reacted 😋 to your review of Tacos",
      body: "In Chicago trip",
      url: "/places/tacos?group=g1",
    });
  });
});

const dish = {
  id: "d1",
  createdAt: "2026-11-30T00:00:00Z",
  name: "Egg fried rice",
  verdict: "tasty" as const,
  photoUrls: [],
  reactions: [],
  learners: [],
  member: { id: "m1", name: "Mia" },
};

describe("newDishMessage", () => {
  it("names the cook, the dish and how it turned out, and opens the dish in that group", () => {
    expect(newDishMessage(dish, group)).toEqual({ title: "Mia cooked Egg fried rice: 😋 Tasty", body: "In Chicago trip", url: "/kitchen/d1?group=g1" });
  });
});

describe("dishReactionMessage", () => {
  it("says who reacted to which dish, and opens the dish", () => {
    expect(dishReactionMessage(dish, "Ben", "yum", group)).toEqual({
      title: "Ben reacted 😋 to your Egg fried rice",
      body: "In Chicago trip",
      url: "/kitchen/d1?group=g1",
    });
  });
});

describe("Teach me and I made it too", () => {
  it("tells the cook who wants to learn, the learners when the recipe comes, and the cook about a friend's version", () => {
    expect(learnMessage(dish, "Ben", group)).toEqual({ title: "Ben wants to learn your Egg fried rice", body: "Tap to add how to make it.", url: "/kitchen/d1?group=g1" });
    expect(recipeMessage(dish, group).title).toBe("Mia shared how to make Egg fried rice");
    const version = { ...dish, id: "d2", verdict: "again" as const, member: { id: "b1", name: "Ben" }, basedOn: "d1" };
    expect(versionMessage(version, dish, group)).toEqual({ title: "Ben made your Egg fried rice too: 🤤 Make it again", body: "In Chicago trip", url: "/kitchen/d2?group=g1" });
  });
});

describe("pollMessage", () => {
  it("names who started the vote and the places in it", () => {
    const poll = {
      id: "p1",
      question: "Where should we eat?",
      createdAt: "2026-12-03T00:00:00Z",
      closesAt: "2026-12-03T01:00:00Z",
      member: { id: "m1", name: "Mia" },
      options: [{ id: "a", name: "Kasama" }, { id: "b", name: "Avec" }],
      votes: [],
    };
    expect(pollMessage(poll, group)).toEqual({ title: "Mia started a vote: Where should we eat?", body: "Kasama · Avec", url: "/votes/p1?group=g1" });
  });
});
