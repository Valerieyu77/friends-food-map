import { VERDICTS } from "../shared/cookedDishes.js";
import type { CookedDish } from "../shared/cookedDishes.js";
import type { CuisineId } from "../shared/cuisines.js";
import type { Entry, SavedPlace } from "../shared/types.js";

/** A calendar month in the phone's own time zone; `month` is 0 for January. */
export interface MonthKey {
  year: number;
  month: number;
}

/** What one person did in one month, for "My November in food". */
export interface MonthRecap {
  month: MonthKey;
  placesTried: number;
  /** The average of the month's scores, to one decimal; missing with no ratings. */
  averageScore?: number;
  /** The month's highest score, preferring one with a photo, then the newest. */
  favorite?: Entry;
  /** The cuisine rated most often, leaving out Other and places with none. */
  topCuisine?: { cuisine: CuisineId; count: number };
  /** The highest typed price per person. */
  biggestSpend?: Entry;
  /** The lowest typed price per person among places scored 7 or more, when it is not also the biggest spend. */
  cheapestFind?: Entry;
  wantToGoAdded: number;
  dishesCooked: number;
  /** The dish with the best verdict, preferring one with a photo, then the newest. */
  bestDish?: CookedDish;
}

/** A place this good counts as a find when it is also cheap. */
const FIND_SCORE = 7;
/** In the first days of a month, the recap is about the month that just ended. */
export const RECAP_FIRST_DAYS = 7;

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function monthOf(date: Date): MonthKey {
  return { year: date.getFullYear(), month: date.getMonth() };
}

export function previousMonth({ year, month }: MonthKey): MonthKey {
  return month === 0 ? { year: year - 1, month: 11 } : { year, month: month - 1 };
}

export function nextMonth({ year, month }: MonthKey): MonthKey {
  return month === 11 ? { year: year + 1, month: 0 } : { year, month: month + 1 };
}

export function sameMonth(first: MonthKey, second: MonthKey): boolean {
  return first.year === second.year && first.month === second.month;
}

/** "2026-11", for links. */
export function monthParam({ year, month }: MonthKey): string {
  return `${year}-${String(month + 1).padStart(2, "0")}`;
}

/** Reads "2026-11"; anything else is missing. */
export function parseMonthParam(text: string | null): MonthKey | undefined {
  const match = /^(\d{4})-(\d{2})$/.exec(text ?? "");
  if (!match) return undefined;
  const month = Number(match[2]) - 1;
  return month >= 0 && month <= 11 ? { year: Number(match[1]), month } : undefined;
}

/** "November", or "November 2025" when it is not this year. */
export function monthName(key: MonthKey, today: Date): string {
  return key.year === today.getFullYear() ? MONTH_NAMES[key.month] : `${MONTH_NAMES[key.month]} ${key.year}`;
}

/** The month the recap opens on: last month during the first week of a month, this month after that. */
export function recapMonthFor(today: Date): MonthKey {
  const current = monthOf(today);
  return today.getDate() <= RECAP_FIRST_DAYS ? previousMonth(current) : current;
}

function isIn(timestamp: string, key: MonthKey): boolean {
  return sameMonth(monthOf(new Date(timestamp)), key);
}

function newestFirst(first: { createdAt: string }, second: { createdAt: string }): number {
  return second.createdAt.localeCompare(first.createdAt);
}

function hasPhoto(item: { photoUrls: string[] }): number {
  return item.photoUrls.length > 0 ? 1 : 0;
}

function verdictRank(dish: CookedDish): number {
  return VERDICTS.findIndex((verdict) => verdict.id === dish.verdict);
}

function topCuisineOf(ratings: Entry[]): MonthRecap["topCuisine"] {
  const counts = new Map<CuisineId, number>();
  for (const entry of ratings) {
    const cuisine = entry.place.cuisine;
    if (cuisine && cuisine !== "other") counts.set(cuisine, (counts.get(cuisine) ?? 0) + 1);
  }
  let top: MonthRecap["topCuisine"];
  for (const [cuisine, count] of counts) if (!top || count > top.count) top = { cuisine, count };
  return top;
}

export function monthRecap(
  entries: Entry[],
  dishes: CookedDish[],
  saved: SavedPlace[],
  memberId: string,
  month: MonthKey,
): MonthRecap {
  const ratings = entries.filter((entry) => entry.member.id === memberId && isIn(entry.createdAt, month)).sort(newestFirst);
  const cooked = dishes.filter((dish) => dish.member.id === memberId && isIn(dish.createdAt, month)).sort(newestFirst);
  const priced = ratings.filter((entry) => entry.priceAmount !== undefined);
  const biggestSpend = [...priced].sort((first, second) => second.priceAmount! - first.priceAmount!)[0];
  const cheapestFind = priced
    .filter((entry) => entry.rating >= FIND_SCORE && entry !== biggestSpend)
    .sort((first, second) => first.priceAmount! - second.priceAmount!)[0];
  const total = ratings.reduce((sum, entry) => sum + entry.rating, 0);

  return {
    month,
    placesTried: new Set(ratings.map((entry) => entry.place.id)).size,
    averageScore: ratings.length > 0 ? Math.round((total / ratings.length) * 10) / 10 : undefined,
    // Sorting is stable, so among equal scores and photos the newest stays first.
    favorite: [...ratings].sort((first, second) => second.rating - first.rating || hasPhoto(second) - hasPhoto(first))[0],
    topCuisine: topCuisineOf(ratings),
    biggestSpend,
    cheapestFind,
    wantToGoAdded: saved.filter((save) => save.memberId === memberId && isIn(save.savedAt, month)).length,
    dishesCooked: cooked.length,
    bestDish: [...cooked].sort((first, second) => verdictRank(second) - verdictRank(first) || hasPhoto(second) - hasPhoto(first))[0],
  };
}

export function isEmptyRecap(recap: MonthRecap): boolean {
  return recap.placesTried === 0 && recap.dishesCooked === 0 && recap.wantToGoAdded === 0;
}

/** Every month from the person's first rating, dish or save up to this one, oldest first. */
export function recapMonths(entries: Entry[], dishes: CookedDish[], saved: SavedPlace[], memberId: string, today: Date): MonthKey[] {
  const times = [
    ...entries.filter((entry) => entry.member.id === memberId).map((entry) => entry.createdAt),
    ...dishes.filter((dish) => dish.member.id === memberId).map((dish) => dish.createdAt),
    ...saved.filter((save) => save.memberId === memberId).map((save) => save.savedAt),
  ];
  const last = monthOf(today);
  const firstTime = times.sort()[0];
  let month = firstTime ? monthOf(new Date(firstTime)) : last;
  const months: MonthKey[] = [];
  while (months.length < 1200) {
    months.push(month);
    if (sameMonth(month, last) || month.year > last.year) break;
    month = nextMonth(month);
  }
  return months;
}
