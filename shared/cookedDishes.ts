import type { CuisineId } from "./cuisines.js";
import type { Member, Reaction } from "./types.js";

/** How a dish turned out, in the cook's own words, worst to best. */
export const VERDICTS = [
  { id: "fail", label: "Kitchen fail", emoji: "😵" },
  { id: "edible", label: "Edible", emoji: "😐" },
  { id: "tasty", label: "Tasty", emoji: "😋" },
  { id: "again", label: "Make it again", emoji: "🤤" },
  { id: "restaurant", label: "Open a restaurant", emoji: "👑" },
] as const;

export type VerdictId = (typeof VERDICTS)[number]["id"];

export function isVerdictId(value: unknown): value is VerdictId {
  return VERDICTS.some((verdict) => verdict.id === value);
}

/** "😋 Tasty". */
export function verdictText(id: VerdictId): string {
  const verdict = VERDICTS.find((option) => option.id === id)!;
  return `${verdict.emoji} ${verdict.label}`;
}

/** The verdict closest to a dish's average stars, for dishes shared when they had 1 to 5 for look, smell and taste. */
export function verdictFromStars(look: number, smell: number, taste: number): VerdictId {
  return VERDICTS[Math.round((look + smell + taste) / 3) - 1].id;
}

export const MAX_DISH_NAME = 80;
/** The most minutes a dish can say it took: a whole day. */
export const MAX_COOKING_MINUTES = 24 * 60;

export const DIFFICULTIES = [
  { id: "easy", label: "Easy" },
  { id: "medium", label: "Medium" },
  { id: "hard", label: "Hard" },
] as const;

export type DifficultyId = (typeof DIFFICULTIES)[number]["id"];

export function isDifficultyId(value: unknown): value is DifficultyId {
  return DIFFICULTIES.some((difficulty) => difficulty.id === value);
}

/** A dish someone in the group cooked at home, with how it turned out. */
export interface CookedDish {
  id: string;
  createdAt: string;
  name: string;
  verdict: VerdictId;
  note?: string;
  /** Missing, like the difficulty, on dishes shared before both were asked for. */
  minutes?: number;
  difficulty?: DifficultyId;
  cuisine?: CuisineId;
  photoUrls: string[];
  /** Friends' reactions, oldest first; empty if none. */
  reactions: Reaction[];
  /** How to make it, added by the cook, often after friends asked to learn. */
  recipe?: string;
  /** When the cook last saved how to make it. */
  recipeAt?: string;
  /** Friends who tapped Teach me, oldest first. */
  learners: { member: Member; createdAt: string }[];
  /** The friend's dish this is a version of ("I made it too"); missing for an original. */
  basedOn?: string;
  member: Member;
}

/** The most characters in how to make a dish. */
export const MAX_RECIPE_LENGTH = 3000;

/** "45 min", "2 h" or "1 h 30 min". */
export function cookingTime(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  return [hours > 0 && `${hours} h`, minutes % 60 > 0 && `${minutes % 60} min`].filter(Boolean).join(" ");
}
