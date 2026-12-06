import { isReactionId } from "../../shared/reactions.js";
import type { Place } from "../../shared/types.js";
import { GUEST_ID, makeSampleState } from "./sampleData.js";
import type { SampleState } from "./sampleData.js";

/** Stored as the sign-in when someone opens the sample group, so requests go here instead of to the server. */
export const SAMPLE_TOKEN = "sample-group";

export const SAMPLE_ONLY_MESSAGE = "This is the sample group, so this isn't saved here. Sign up to do it for real.";

export type SampleAnswer = { ok: true; body: unknown } | { ok: false; status: number; error: string };

// Lives only while the page is open: a reload starts the sample group over.
let state: SampleState | null = null;

function current(): SampleState {
  state ??= makeSampleState();
  return state;
}

/** Starts the sample group over, as on leaving it. */
export function resetSample(): void {
  state = null;
}

const ok = (body?: unknown): SampleAnswer => ({ ok: true, body });
const notHere = (): SampleAnswer => ({ ok: false, status: 403, error: SAMPLE_ONLY_MESSAGE });
const notFound = (): SampleAnswer => ({ ok: false, status: 404, error: "That is not in the sample group." });

/** A copy, so the page changing what it got never changes the sample group behind its back. */
const copy = <T>(value: T): T => structuredClone(value);

function guest(sample: SampleState) {
  return sample.session.member;
}

/** Turns a reaction on or off for the guest; one reaction of each kind per person. */
function setReaction(
  reactions: { reaction: string; member: { id: string }; createdAt: string }[],
  reaction: string,
  on: boolean,
  sample: SampleState,
) {
  const index = reactions.findIndex((existing) => existing.member.id === GUEST_ID && existing.reaction === reaction);
  if (on && index === -1) reactions.push({ reaction, member: guest(sample), createdAt: new Date().toISOString() });
  if (!on && index !== -1) reactions.splice(index, 1);
}

function knownPlace(sample: SampleState, placeId: string): Place | undefined {
  return (
    sample.entries.find((entry) => entry.place.id === placeId)?.place ??
    sample.saved.find((save) => save.placeId === placeId)?.place ??
    sample.polls.flatMap((poll) => poll.options).find((option) => option.id === placeId)
  );
}

/** Answers one of the app's requests from the sample group, the way the server would. */
export function sampleRequest(url: string, init: RequestInit = {}): SampleAnswer {
  const sample = current();
  const method = (init.method ?? "GET").toUpperCase();
  const path = new URL(url, "http://sample").pathname;
  const body = typeof init.body === "string" ? (JSON.parse(init.body) as Record<string, unknown>) : {};

  if (method === "GET") {
    switch (path) {
      case "/api/account":
        return ok(copy(sample.account));
      case "/api/me":
        return ok(copy(sample.session));
      case "/api/entries":
        return ok(copy(sample.entries));
      case "/api/dishes":
        return ok(copy(sample.dishes));
      case "/api/saved":
        return ok(copy(sample.saved));
      case "/api/polls":
        return ok(copy(sample.polls));
      case "/api/lists":
        return ok(copy(sample.lists));
      case "/api/notifications":
        return ok({ publicKey: null, newReviews: false, reactions: false });
      default:
        return notHere();
    }
  }

  if (path === "/api/account/logout") {
    resetSample();
    return ok();
  }
  if (path === "/api/activity/seen" && method === "PUT") {
    sample.session.activitySeenAt = new Date().toISOString();
    return ok({ activitySeenAt: sample.session.activitySeenAt });
  }

  const entryReaction = /^\/api\/entries\/([^/]+)\/reactions\/([^/]+)$/.exec(path);
  if (entryReaction && isReactionId(entryReaction[2])) {
    const entry = sample.entries.find((candidate) => candidate.id === entryReaction[1]);
    if (!entry) return notFound();
    setReaction(entry.reactions, entryReaction[2], method === "PUT", sample);
    return ok();
  }

  const dishReaction = /^\/api\/dishes\/([^/]+)\/reactions\/([^/]+)$/.exec(path);
  if (dishReaction && isReactionId(dishReaction[2])) {
    const dish = sample.dishes.find((candidate) => candidate.id === dishReaction[1]);
    if (!dish) return notFound();
    setReaction(dish.reactions, dishReaction[2], method === "PUT", sample);
    return ok();
  }

  const learn = /^\/api\/dishes\/([^/]+)\/learn$/.exec(path);
  if (learn) {
    const dish = sample.dishes.find((candidate) => candidate.id === learn[1]);
    if (!dish) return notFound();
    dish.learners = dish.learners.filter((learner) => learner.member.id !== GUEST_ID);
    if (method === "PUT") dish.learners.push({ member: guest(sample), createdAt: new Date().toISOString() });
    return ok();
  }

  const vote = /^\/api\/polls\/([^/]+)\/vote$/.exec(path);
  if (vote && method === "PUT") {
    const poll = sample.polls.find((candidate) => candidate.id === vote[1]);
    if (!poll) return notFound();
    poll.votes = poll.votes.filter((existing) => existing.member.id !== GUEST_ID);
    if (typeof body.placeId === "string" && poll.options.some((option) => option.id === body.placeId)) {
      poll.votes.push({ member: guest(sample), placeId: body.placeId, votedAt: new Date().toISOString() });
    }
    return ok();
  }

  const save = /^\/api\/saved\/([^/]+)$/.exec(path);
  if (save) {
    const placeId = save[1];
    sample.saved = sample.saved.filter((existing) => !(existing.placeId === placeId && existing.memberId === GUEST_ID));
    if (method === "PUT") {
      const place = knownPlace(sample, placeId);
      if (!place) return notFound();
      sample.saved.unshift({ placeId, memberId: GUEST_ID, savedAt: new Date().toISOString(), place, photoUrls: [] });
    }
    return ok();
  }

  return notHere();
}
