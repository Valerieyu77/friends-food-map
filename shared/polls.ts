import type { PlaceKind } from "./placeKinds.js";
import type { Member, Place } from "./types.js";

/** How long a vote stays open, from the choices when starting one. */
export const POLL_HOURS = [1, 3, 24] as const;
export const MIN_POLL_OPTIONS = 2;
// A whole category is ticked at the start, so a vote can hold a long list.
export const MAX_POLL_OPTIONS = 12;
export const MAX_POLL_QUESTION = 80;
export const DEFAULT_POLL_QUESTION = "Where should we eat?";

const QUESTIONS: Record<PlaceKind, string> = {
  restaurant: DEFAULT_POLL_QUESTION,
  brunch: "Where should we go for brunch?",
  "quick-bite": "Where should we grab a quick bite?",
  cafe: "Which café should we go to?",
  drinks: "Where should we get drinks?",
  dessert: "Where should we go for dessert?",
  bar: "Which bar should we go to?",
  other: "Where should we go?",
};

/** The question a vote on one kind of place starts with; it can be changed. */
export function questionFor(kind: PlaceKind): string {
  return QUESTIONS[kind];
}

/** A vote on where the group eats: a few places, one choice each, open until a time or until its starter ends it. */
export interface Poll {
  id: string;
  question: string;
  createdAt: string;
  closesAt: string;
  /** When the friend who started it ended it early. */
  endedAt?: string;
  member: Member;
  options: Place[];
  /** Each friend's one choice. */
  votes: { member: Member; placeId: string; votedAt: string }[];
}

export function pollClosed(poll: Pick<Poll, "closesAt" | "endedAt">, now = Date.now()): boolean {
  return poll.endedAt !== undefined || Date.parse(poll.closesAt) <= now;
}

/** The place ids with the most votes; several on a tie, none before anyone voted. */
export function pollWinners(poll: Pick<Poll, "options" | "votes">): string[] {
  const counts = poll.options.map((place) => poll.votes.filter((vote) => vote.placeId === place.id).length);
  const most = Math.max(0, ...counts);
  return most === 0 ? [] : poll.options.filter((_, index) => counts[index] === most).map((place) => place.id);
}

/** "Closes in 45 min", "Closes in 2 h", or "Ended". */
export function pollTimeLeft(poll: Pick<Poll, "closesAt" | "endedAt">, now = Date.now()): string {
  if (pollClosed(poll, now)) return "Ended";
  const minutes = Math.ceil((Date.parse(poll.closesAt) - now) / 60000);
  return minutes < 60 ? `Closes in ${minutes} min` : `Closes in ${Math.round(minutes / 60)} h`;
}
