import { verdictText } from "../shared/cookedDishes.js";
import type { CookedDish } from "../shared/cookedDishes.js";
import type { Poll } from "../shared/polls.js";
import { REACTIONS } from "../shared/reactions.js";
import type { ReactionId } from "../shared/reactions.js";
import type { Entry } from "../shared/types.js";

const MAX_BODY_LENGTH = 120;

/** What a phone notification says, and the page it opens when tapped. */
export interface PushMessage {
  title: string;
  body: string;
  url: string;
}

/** The place's page, opening the group it belongs to even if another group was open last. */
function placeUrl(entry: Entry, groupId: string): string {
  return `/places/${entry.place.id}?group=${groupId}`;
}

/** "Ana rated Tacos 8/10", with the first line of her note under it (or the group's name without one). */
export function newRatingMessage(entry: Entry, group: { id: string; name: string }): PushMessage {
  const firstLine = entry.note?.split("\n").find((line) => line.trim())?.trim();
  const body = firstLine ? (firstLine.length > MAX_BODY_LENGTH ? `${firstLine.slice(0, MAX_BODY_LENGTH - 1)}…` : firstLine) : `In ${group.name}`;
  return { title: `${entry.member.name} rated ${entry.place.name} ${entry.rating}/10`, body, url: placeUrl(entry, group.id) };
}

/** "Ben reacted 😋 to your review of Noodles". */
export function reactionMessage(entry: Entry, reactorName: string, reaction: ReactionId, group: { id: string; name: string }): PushMessage {
  const emoji = REACTIONS.find((candidate) => candidate.id === reaction)!.emoji;
  return { title: `${reactorName} reacted ${emoji} to your review of ${entry.place.name}`, body: `In ${group.name}`, url: placeUrl(entry, group.id) };
}

/** "Mia cooked Tomato beef stew: 😋 Tasty", with the first line of her comment under it (or the group's name). */
export function newDishMessage(dish: CookedDish, group: { id: string; name: string }): PushMessage {
  const firstLine = dish.note?.split("\n").find((line) => line.trim())?.trim();
  const body = firstLine ? (firstLine.length > MAX_BODY_LENGTH ? `${firstLine.slice(0, MAX_BODY_LENGTH - 1)}…` : firstLine) : `In ${group.name}`;
  return { title: `${dish.member.name} cooked ${dish.name}: ${verdictText(dish.verdict)}`, body, url: `/kitchen/${dish.id}?group=${group.id}` };
}

/** "Ben reacted 😋 to your Tomato beef stew". */
export function dishReactionMessage(dish: CookedDish, reactorName: string, reaction: ReactionId, group: { id: string; name: string }): PushMessage {
  const emoji = REACTIONS.find((candidate) => candidate.id === reaction)!.emoji;
  return { title: `${reactorName} reacted ${emoji} to your ${dish.name}`, body: `In ${group.name}`, url: `/kitchen/${dish.id}?group=${group.id}` };
}

const dishUrl = (dish: CookedDish, groupId: string) => `/kitchen/${dish.id}?group=${groupId}`;

/** "Ana wants to learn your Tomato beef stew". */
export function learnMessage(dish: CookedDish, learnerName: string, group: { id: string; name: string }): PushMessage {
  return { title: `${learnerName} wants to learn your ${dish.name}`, body: "Tap to add how to make it.", url: dishUrl(dish, group.id) };
}

/** "Mia shared how to make Tomato beef stew", for the friends who asked. */
export function recipeMessage(dish: CookedDish, group: { id: string; name: string }): PushMessage {
  return { title: `${dish.member.name} shared how to make ${dish.name}`, body: "You asked to learn it.", url: dishUrl(dish, group.id) };
}

/** "Ana made your Tomato beef stew too: 😋 Tasty", for the cook of the original. */
export function versionMessage(version: CookedDish, original: CookedDish, group: { id: string; name: string }): PushMessage {
  return { title: `${version.member.name} made your ${original.name} too: ${verdictText(version.verdict)}`, body: `In ${group.name}`, url: dishUrl(version, group.id) };
}

/** "Valerie started a vote: Where should we eat?", with the places under it. */
export function pollMessage(poll: Poll, group: { id: string; name: string }): PushMessage {
  return { title: `${poll.member.name} started a vote: ${poll.question}`, body: poll.options.map((place) => place.name).join(" · "), url: `/votes/${poll.id}?group=${group.id}` };
}
