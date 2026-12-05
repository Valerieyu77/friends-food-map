import type { CookedDish } from "../shared/cookedDishes.js";
import type { Poll } from "../shared/polls.js";
import type { Entry, Member, Reaction } from "../shared/types.js";

/** How far back Activity looks, so the list stays short. */
export const ACTIVITY_DAYS = 30;
const DAY_MILLISECONDS = 24 * 60 * 60 * 1000;

/** Something that happened in the group that concerns you: a friend's new rating or dish, a reaction to your rating
 * or dish, a friend asking to learn your dish or making their own version, or how to make a dish you asked to learn. */
export type ActivityItem =
  | { kind: "rating"; id: string; at: string; entry: Entry }
  | { kind: "dish"; id: string; at: string; dish: CookedDish }
  | { kind: "reaction"; id: string; at: string; entry: Entry; reaction: Reaction }
  | { kind: "dish-reaction"; id: string; at: string; dish: CookedDish; reaction: Reaction }
  | { kind: "learn"; id: string; at: string; dish: CookedDish; member: Member }
  | { kind: "recipe"; id: string; at: string; dish: CookedDish }
  | { kind: "version"; id: string; at: string; dish: CookedDish; original: CookedDish }
  | { kind: "poll"; id: string; at: string; poll: Poll };

/** Friends' ratings and dishes, and what friends did with your ratings and dishes, from the last 30 days, newest first. */
export function buildActivity(entries: Entry[], dishes: CookedDish[], myMemberId: string, now = Date.now(), polls: Poll[] = []): ActivityItem[] {
  const since = now - ACTIVITY_DAYS * DAY_MILLISECONDS;
  const items: ActivityItem[] = [];
  for (const entry of entries) {
    if (entry.member.id !== myMemberId) {
      items.push({ kind: "rating", id: `rating-${entry.id}`, at: entry.createdAt, entry });
      continue;
    }
    for (const reaction of entry.reactions) {
      if (reaction.member.id === myMemberId) continue;
      items.push({ kind: "reaction", id: `reaction-${entry.id}-${reaction.member.id}-${reaction.reaction}`, at: reaction.createdAt, entry, reaction });
    }
  }
  for (const dish of dishes) {
    if (dish.member.id !== myMemberId) {
      if (dish.recipeAt && dish.learners.some((learner) => learner.member.id === myMemberId)) {
        items.push({ kind: "recipe", id: `recipe-${dish.id}`, at: dish.recipeAt, dish });
      }
      const original = dishes.find((candidate) => candidate.id === dish.basedOn);
      // A friend's version of your own dish says so; any other new dish is just their dish.
      if (original?.member.id === myMemberId) items.push({ kind: "version", id: `version-${dish.id}`, at: dish.createdAt, dish, original });
      else items.push({ kind: "dish", id: `dish-${dish.id}`, at: dish.createdAt, dish });
      continue;
    }
    for (const reaction of dish.reactions) {
      if (reaction.member.id === myMemberId) continue;
      items.push({ kind: "dish-reaction", id: `dish-reaction-${dish.id}-${reaction.member.id}-${reaction.reaction}`, at: reaction.createdAt, dish, reaction });
    }
    for (const learner of dish.learners) {
      items.push({ kind: "learn", id: `learn-${dish.id}-${learner.member.id}`, at: learner.createdAt, dish, member: learner.member });
    }
  }
  for (const poll of polls) {
    if (poll.member.id !== myMemberId) items.push({ kind: "poll", id: `poll-${poll.id}`, at: poll.createdAt, poll });
  }
  return items
    .filter((item) => Date.parse(item.at) >= since)
    .sort((first, second) => Date.parse(second.at) - Date.parse(first.at));
}

/** Whether it happened after you last opened Activity; everything is new if you never have. */
export function isNew(item: ActivityItem, seenAt: string | undefined): boolean {
  return seenAt === undefined || Date.parse(item.at) > Date.parse(seenAt);
}

export function countNew(items: ActivityItem[], seenAt: string | undefined): number {
  return items.filter((item) => isNew(item, seenAt)).length;
}
