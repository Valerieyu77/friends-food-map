import { existsSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import type { Poll } from "../../shared/polls.js";
import type { Entry, SavedPlace, Session } from "../../shared/types.js";
import { tasteMatch } from "../friends.js";
import { GUEST_ID } from "./sampleData.js";
import { SAMPLE_ONLY_MESSAGE, resetSample, sampleRequest } from "./sampleServer.js";

function get<T>(path: string): T {
  const answer = sampleRequest(path);
  if (!answer.ok) throw new Error(answer.error);
  return answer.body as T;
}

describe("the sample group", () => {
  beforeEach(resetSample);

  it("has friends, ratings, dishes, want-to-go places, a list and an open vote", () => {
    const session = get<Session>("/api/me");
    expect(session.member.id).toBe(GUEST_ID);
    expect(session.members.length).toBeGreaterThan(3);
    expect(get<Entry[]>("/api/entries").length).toBeGreaterThan(10);
    expect(get<unknown[]>("/api/dishes").length).toBeGreaterThan(2);
    expect(get<SavedPlace[]>("/api/saved").length).toBeGreaterThan(3);
    expect(get<unknown[]>("/api/lists")).toHaveLength(1);
    const [poll] = get<Poll[]>("/api/polls");
    expect(Date.parse(poll.closesAt)).toBeGreaterThan(Date.now());
  });

  it("has a photo on every rating and dish, and on every want-to-go place", () => {
    expect(get<Entry[]>("/api/entries").every((entry) => entry.photoUrls.length > 0)).toBe(true);
    expect(get<{ photoUrls: string[] }[]>("/api/dishes").every((dish) => dish.photoUrls.length > 0)).toBe(true);
    const saved = get<SavedPlace[]>("/api/saved");
    for (const placeId of new Set(saved.map((save) => save.placeId))) {
      expect(saved.some((save) => save.placeId === placeId && save.photoUrls.length > 0)).toBe(true);
    }
  });

  it("serves every photo from the app itself, since some networks cannot reach Unsplash", () => {
    const urls = [
      ...get<Entry[]>("/api/entries").flatMap((entry) => entry.photoUrls),
      ...get<{ photoUrls: string[] }[]>("/api/dishes").flatMap((dish) => dish.photoUrls),
      ...get<SavedPlace[]>("/api/saved").flatMap((save) => save.photoUrls),
    ];
    for (const url of urls) {
      expect(url).toMatch(/^\/sample-photos\//);
      expect(existsSync(new URL(`../../public${url}`, import.meta.url))).toBe(true);
    }
  });

  it("lists ratings newest first, and gives the guest a close and a distant taste match", () => {
    const entries = get<Entry[]>("/api/entries");
    const times = entries.map((entry) => entry.createdAt);
    expect([...times].sort().reverse()).toEqual(times);
    expect(tasteMatch(entries, GUEST_ID, "sample-ann").percent).toBeGreaterThanOrEqual(90);
    expect(tasteMatch(entries, GUEST_ID, "sample-ben").percent).toBeLessThan(80);
  });

  it("keeps a reaction until it is taken back", () => {
    const [entry] = get<Entry[]>("/api/entries");
    expect(sampleRequest(`/api/entries/${entry.id}/reactions/fire`, { method: "PUT" }).ok).toBe(true);
    const mine = () => get<Entry[]>("/api/entries")[0].reactions.filter((reaction) => reaction.member.id === GUEST_ID);
    expect(mine().map((reaction) => reaction.reaction)).toEqual(["fire"]);
    sampleRequest(`/api/entries/${entry.id}/reactions/fire`, { method: "DELETE" });
    expect(mine()).toEqual([]);
  });

  it("keeps one vote for the guest, which can change", () => {
    const [poll] = get<Poll[]>("/api/polls");
    const vote = (placeId: string) => sampleRequest(`/api/polls/${poll.id}/vote`, { method: "PUT", body: JSON.stringify({ placeId }) });
    vote(poll.options[0].id);
    vote(poll.options[1].id);
    const guestVotes = get<Poll[]>("/api/polls")[0].votes.filter((existing) => existing.member.id === GUEST_ID);
    expect(guestVotes.map((existing) => existing.placeId)).toEqual([poll.options[1].id]);
  });

  it("adds and removes the guest's want-to-go places", () => {
    const entry = get<Entry[]>("/api/entries").find((candidate) => candidate.place.id === "sample-au-cheval")!;
    const guestSaves = () => get<SavedPlace[]>("/api/saved").filter((save) => save.memberId === GUEST_ID && save.placeId === entry.place.id);
    sampleRequest(`/api/saved/${entry.place.id}`, { method: "PUT" });
    expect(guestSaves()).toHaveLength(1);
    sampleRequest(`/api/saved/${entry.place.id}`, { method: "DELETE" });
    expect(guestSaves()).toHaveLength(0);
  });

  it("says what is not saved here instead of pretending", () => {
    expect(sampleRequest("/api/entries", { method: "POST", body: "{}" })).toEqual({ ok: false, status: 403, error: SAMPLE_ONLY_MESSAGE });
    expect(sampleRequest("/api/places/search?q=pizza").ok).toBe(false);
  });

  it("starts over after leaving", () => {
    const [entry] = get<Entry[]>("/api/entries");
    sampleRequest(`/api/entries/${entry.id}/reactions/haha`, { method: "PUT" });
    sampleRequest("/api/account/logout", { method: "POST", body: "{}" });
    expect(get<Entry[]>("/api/entries")[0].reactions.some((reaction) => reaction.member.id === GUEST_ID)).toBe(false);
  });

  it("hands out copies, so changing what the page got does not change the group", () => {
    get<Entry[]>("/api/entries")[0].rating = 1;
    expect(get<Entry[]>("/api/entries")[0].rating).not.toBe(1);
  });
});
