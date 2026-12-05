import { createHash, randomBytes, randomUUID } from "node:crypto";
import { avatarText, parseAvatar } from "../shared/avatars.js";
import { MAX_COOKING_MINUTES, MAX_DISH_NAME, MAX_RECIPE_LENGTH, isDifficultyId, isVerdictId, verdictFromStars } from "../shared/cookedDishes.js";
import { DEFAULT_POLL_QUESTION, MAX_POLL_OPTIONS, MAX_POLL_QUESTION, MIN_POLL_OPTIONS, POLL_HOURS, pollClosed } from "../shared/polls.js";
import type { Poll } from "../shared/polls.js";
import type { CookedDish, DifficultyId, VerdictId } from "../shared/cookedDishes.js";
import { isCuisineId } from "../shared/cuisines.js";
import { matchingText } from "../shared/matchingText.js";
import { cuisineForCategory, kindForCategory } from "../shared/overtureCategories.js";
import { isPlaceKind } from "../shared/placeKinds.js";
import type { PlaceKind } from "../shared/placeKinds.js";
import type { CuisineId } from "../shared/cuisines.js";
import { MAX_PRICE, MAX_PRICE_AMOUNT, MIN_PRICE, priceLevelFor } from "../shared/prices.js";
import { isReactionId } from "../shared/reactions.js";
import type { ReactionId } from "../shared/reactions.js";
import { MAX_DISHES, MAX_DISH_NAME_LENGTH, MAX_LIST_NAME, MAX_PHOTOS, MAX_RATING, MIN_RATING } from "../shared/types.js";
import type {
  Dish,
  Entry,
  Group,
  GroupMember,
  GroupSummary,
  JoinPreview,
  NotificationSettings,
  Place,
  PlaceInput,
  PlaceList,
  PushSubscriptionInput,
  Reaction,
  RemovedMember,
  SavedPlace,
  Session,
  User,
} from "../shared/types.js";

const INVITE_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
const MAX_NAME_LENGTH = 40;
const MAX_GROUP_NAME_LENGTH = 60;
const MAX_NOTE_LENGTH = 500;
// The longest window any limit on tries looks back over is an hour; a day leaves plenty of room.
const FORGET_TRIES_AFTER_MILLISECONDS = 24 * 60 * 60 * 1000;

export class InputError extends Error {}

/** The name is already in the group; the person may be coming back on another phone or browser. */
export class NameTakenError extends InputError {}

/** The one thing the repository needs from a database: run SQL with $1, $2… parameters and get rows back. */
export interface Database {
  query<Row>(text: string, params?: unknown[]): Promise<Row[]>;
}

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS groups (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, invite_code TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS members (
    id TEXT PRIMARY KEY, group_id TEXT NOT NULL REFERENCES groups(id), name TEXT NOT NULL,
    token TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS places (
    id TEXT PRIMARY KEY, osm_key TEXT UNIQUE, name TEXT NOT NULL, address TEXT, city TEXT,
    lat DOUBLE PRECISION, lon DOUBLE PRECISION
  )`,
  `CREATE TABLE IF NOT EXISTS entries (
    id TEXT PRIMARY KEY, group_id TEXT NOT NULL REFERENCES groups(id), member_id TEXT NOT NULL REFERENCES members(id),
    place_id TEXT NOT NULL REFERENCES places(id), rating INTEGER NOT NULL, note TEXT, photo_file TEXT, created_at TEXT NOT NULL
  )`,
  // Added 2026-10-27; places rated before then have no cuisine until someone picks one.
  `ALTER TABLE places ADD COLUMN IF NOT EXISTS cuisine TEXT`,
  // Added 2026-11-03. Passwords live in Supabase Auth; `users.id` is the Supabase user id.
  `CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, name TEXT NOT NULL, created_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS user_sessions (
    token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), created_at TEXT NOT NULL
  )`,
  // Members who joined before accounts have no user until someone claims them.
  `ALTER TABLE members ADD COLUMN IF NOT EXISTS user_id TEXT REFERENCES users(id)`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar TEXT`,
  // Added 2026-11-06. Someone who left or was removed keeps their member row, so their ratings stay.
  `ALTER TABLE members ADD COLUMN IF NOT EXISTS left_at TEXT`,
  // Added 2026-11-13: when the author last changed their score or note.
  `ALTER TABLE entries ADD COLUMN IF NOT EXISTS edited_at TEXT`,
  // Added 2026-11-15: cost per person and "would go again", both optional.
  `ALTER TABLE entries ADD COLUMN IF NOT EXISTS price INTEGER`,
  `ALTER TABLE entries ADD COLUMN IF NOT EXISTS would_return BOOLEAN`,
  // Added 2026-11-16: the exact cost per person, for friends who would rather type it than pick a level.
  `ALTER TABLE entries ADD COLUMN IF NOT EXISTS price_amount INTEGER`,
  // Added 2026-11-15: the dishes in a rating, each with its own score.
  `CREATE TABLE IF NOT EXISTS dishes (
    id TEXT PRIMARY KEY, entry_id TEXT NOT NULL REFERENCES entries(id), position INTEGER NOT NULL,
    name TEXT NOT NULL, rating INTEGER NOT NULL
  )`,
  // Added 2026-11-15: a rating's photos after the first, which stays in entries.photo_file so a page
  // loaded before this still shows the cover.
  `CREATE TABLE IF NOT EXISTS entry_photos (
    entry_id TEXT NOT NULL REFERENCES entries(id), position INTEGER NOT NULL, photo_file TEXT NOT NULL,
    PRIMARY KEY (entry_id, photo_file)
  )`,
  // Added 2026-11-15: friends' reactions to a rating, one of each kind per friend.
  `CREATE TABLE IF NOT EXISTS reactions (
    entry_id TEXT NOT NULL REFERENCES entries(id), member_id TEXT NOT NULL REFERENCES members(id),
    reaction TEXT NOT NULL, created_at TEXT NOT NULL,
    PRIMARY KEY (entry_id, member_id, reaction)
  )`,
  // Added 2026-11-19: when the owner removed this member. Unlike someone who left, they cannot rejoin by invite
  // until the owner lets them back in. People removed before this date look like they left.
  `ALTER TABLE members ADD COLUMN IF NOT EXISTS removed_at TEXT`,
  // Added 2026-11-16: when the member last opened Activity; null if never.
  `ALTER TABLE members ADD COLUMN IF NOT EXISTS activity_seen_at TEXT`,
  // Added 2026-11-16: phone notifications. Each account picks what it wants; each device that turned them on has a subscription.
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS notify_new_reviews BOOLEAN NOT NULL DEFAULT TRUE`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS notify_reactions BOOLEAN NOT NULL DEFAULT TRUE`,
  `CREATE TABLE IF NOT EXISTS push_subscriptions (
    endpoint TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), p256dh TEXT NOT NULL, auth TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  // Added 2026-11-10: places a member wants to go to, from the ones their group has rated.
  `CREATE TABLE IF NOT EXISTS saved_places (
    member_id TEXT NOT NULL REFERENCES members(id), place_id TEXT NOT NULL REFERENCES places(id), created_at TEXT NOT NULL,
    PRIMARY KEY (member_id, place_id)
  )`,
  // Added 2026-11-29: recent tries at logging in, signing up, resetting a password or guessing an invite, so too
  // many in a row can be refused. Only a hash of who tried is kept, never an email or address.
  `CREATE TABLE IF NOT EXISTS tries (key_hash TEXT NOT NULL, tried_at TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS tries_by_key ON tries (key_hash, tried_at)`,
  // Added 2026-11-29: what kind of place it is (restaurant, café, bar…), beside its cuisine.
  `ALTER TABLE places ADD COLUMN IF NOT EXISTS kind TEXT`,
  // Added 2026-11-29: food and drink places from Overture Maps' free data, searched beside the map's own data, which
  // misses many restaurants. Filled by `npm run import-places`; name_text and search_text are for matching words.
  `CREATE TABLE IF NOT EXISTS known_places (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, address TEXT, city TEXT, lat DOUBLE PRECISION NOT NULL, lon DOUBLE PRECISION NOT NULL,
    kind TEXT, cuisine TEXT, name_text TEXT NOT NULL, search_text TEXT NOT NULL
  )`,
  // Added 2026-11-29: a place's own website, from the restaurant data.
  `ALTER TABLE known_places ADD COLUMN IF NOT EXISTS website TEXT`,
  `ALTER TABLE places ADD COLUMN IF NOT EXISTS website TEXT`,
  // Added 2026-12-02: photos a member adds to a place on their want-to-go list. They stay when the place is taken off
  // the list, so a tap by mistake loses nothing, and show again when it is put back.
  `CREATE TABLE IF NOT EXISTS saved_place_photos (
    member_id TEXT NOT NULL REFERENCES members(id), place_id TEXT NOT NULL REFERENCES places(id),
    position INTEGER NOT NULL, photo_file TEXT NOT NULL, PRIMARY KEY (member_id, place_id, position)
  )`,
  // Added 2026-11-30: dishes friends cook at home (Kitchen), scored on look, smell and taste, with 1 to 4 photos.
  `CREATE TABLE IF NOT EXISTS cooked_dishes (
    id TEXT PRIMARY KEY, group_id TEXT NOT NULL, member_id TEXT NOT NULL, created_at TEXT NOT NULL, name TEXT NOT NULL,
    look INTEGER NOT NULL, smell INTEGER NOT NULL, taste INTEGER NOT NULL,
    note TEXT, minutes INTEGER, difficulty TEXT, cuisine TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS cooked_dishes_by_group ON cooked_dishes (group_id, created_at)`,
  `CREATE TABLE IF NOT EXISTS cooked_dish_photos (
    dish_id TEXT NOT NULL, position INTEGER NOT NULL, photo_file TEXT NOT NULL, PRIMARY KEY (dish_id, position)
  )`,
  // Added 2026-12-02: friends' reactions to a dish, one of each kind per friend.
  `CREATE TABLE IF NOT EXISTS cooked_dish_reactions (
    dish_id TEXT NOT NULL, member_id TEXT NOT NULL REFERENCES members(id), reaction TEXT NOT NULL, created_at TEXT NOT NULL,
    PRIMARY KEY (dish_id, member_id, reaction)
  )`,
  // Added 2026-12-03: votes on where to eat. A few places each, one choice per friend that can be changed.
  `CREATE TABLE IF NOT EXISTS polls (
    id TEXT PRIMARY KEY, group_id TEXT NOT NULL REFERENCES groups(id), member_id TEXT NOT NULL REFERENCES members(id),
    question TEXT NOT NULL, created_at TEXT NOT NULL, closes_at TEXT NOT NULL, ended_at TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS poll_options (
    poll_id TEXT NOT NULL REFERENCES polls(id), place_id TEXT NOT NULL REFERENCES places(id), position INTEGER NOT NULL,
    PRIMARY KEY (poll_id, place_id)
  )`,
  `CREATE TABLE IF NOT EXISTS poll_votes (
    poll_id TEXT NOT NULL REFERENCES polls(id), member_id TEXT NOT NULL REFERENCES members(id), place_id TEXT NOT NULL,
    voted_at TEXT NOT NULL, PRIMARY KEY (poll_id, member_id)
  )`,
  // Added 2026-12-03: lists inside the group's Want to go, such as one trip's places. A place can be on several.
  `CREATE TABLE IF NOT EXISTS place_lists (
    id TEXT PRIMARY KEY, group_id TEXT NOT NULL REFERENCES groups(id), name TEXT NOT NULL, created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS place_list_items (
    list_id TEXT NOT NULL REFERENCES place_lists(id), place_id TEXT NOT NULL REFERENCES places(id), added_at TEXT NOT NULL,
    PRIMARY KEY (list_id, place_id)
  )`,
  // Added 2026-12-02: Teach me and I made it too. Friends who asked to learn a dish; how to make it, added by its cook;
  // and the friend's dish a dish is a version of.
  `CREATE TABLE IF NOT EXISTS cooked_dish_learners (
    dish_id TEXT NOT NULL, member_id TEXT NOT NULL REFERENCES members(id), created_at TEXT NOT NULL,
    PRIMARY KEY (dish_id, member_id)
  )`,
  `ALTER TABLE cooked_dishes ADD COLUMN IF NOT EXISTS recipe TEXT`,
  `ALTER TABLE cooked_dishes ADD COLUMN IF NOT EXISTS recipe_at TEXT`,
  `ALTER TABLE cooked_dishes ADD COLUMN IF NOT EXISTS based_on TEXT`,
  // Added 2026-12-02: one verdict instead of stars for look, smell and taste. Dishes from before keep their stars, and
  // new ones have none; the columns are only changed the first time, so a normal start takes no table locks.
  `ALTER TABLE cooked_dishes ADD COLUMN IF NOT EXISTS verdict TEXT`,
  `DO $$
  BEGIN
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'cooked_dishes' AND column_name = 'look' AND is_nullable = 'NO'
    ) THEN
      ALTER TABLE cooked_dishes
        ALTER COLUMN look DROP NOT NULL, ALTER COLUMN smell DROP NOT NULL, ALTER COLUMN taste DROP NOT NULL;
    END IF;
  END $$`,
  // Added 2026-11-18, and last so it covers every table above. Supabase offers public tables through its own API;
  // with row level security on and no policies that API gets nothing, while this server connects as their owner and
  // is not affected. Only tables still without it are touched, so a normal start takes no table locks.
  `DO $$
  DECLARE unprotected RECORD;
  BEGIN
    FOR unprotected IN
      SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind = 'r' AND NOT c.relrowsecurity
    LOOP
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', unprotected.relname);
    END LOOP;
  END $$`,
];

interface GroupRow {
  id: string;
  name: string;
  invite_code: string;
}

interface MemberRow {
  id: string;
  name: string;
  group_id: string;
  token: string;
  user_id: string | null;
  left_at: string | null;
  removed_at: string | null;
  activity_seen_at: string | null;
}

interface EntryRow {
  id: string;
  created_at: string;
  edited_at: string | null;
  rating: number;
  price: number | null;
  price_amount: number | null;
  would_return: boolean | null;
  note: string | null;
  photo_file: string | null;
  member_id: string;
  member_name: string;
  member_avatar: string | null;
  place_id: string;
  place_name: string;
  place_address: string | null;
  place_city: string | null;
  place_lat: number | null;
  place_lon: number | null;
  place_cuisine: CuisineId | null;
  place_kind: PlaceKind | null;
  place_website: string | null;
}

function toSubscription(row: { endpoint: string; p256dh: string; auth: string }): PushSubscriptionInput {
  return { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } };
}

function cleanText(value: unknown, maxLength: number, label: string): string {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text) throw new InputError(`Please enter ${label}.`);
  if (text.length > maxLength) throw new InputError(`${label} must be at most ${maxLength} characters.`);
  return text;
}

function optionalText(value: unknown, maxLength: number): string | undefined {
  const text = typeof value === "string" ? value.trim().slice(0, maxLength) : "";
  return text || undefined;
}

function ratingFrom(value: unknown): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < MIN_RATING || value > MAX_RATING) {
    throw new InputError(`Pick a score from ${MIN_RATING} to ${MAX_RATING}.`);
  }
  return value;
}

/** The dishes of a rating, cleaned: each needs a name and a score from 1 to 10. */
function dishesFrom(value: unknown): Dish[] {
  if (!Array.isArray(value)) throw new InputError("The dishes could not be read.");
  if (value.length > MAX_DISHES) throw new InputError(`Add at most ${MAX_DISHES} dishes.`);
  return value.map((dish: { name?: unknown; rating?: unknown } | null) => ({
    name: cleanText(dish?.name, MAX_DISH_NAME_LENGTH, "a name for each dish"),
    rating: ratingFrom(dish?.rating),
  }));
}

/** A price level from $ to $$$$, or null when skipped. */
function optionalPrice(value: unknown): number | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "number" || !Number.isInteger(value) || value < MIN_PRICE || value > MAX_PRICE) {
    throw new InputError("Pick a price from $ to $$$$.");
  }
  return value;
}

/** A typed price per person in whole dollars, or null when none was typed. */
function optionalPriceAmount(value: unknown): number | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > MAX_PRICE_AMOUNT) {
    throw new InputError(`Type a price from $1 to $${MAX_PRICE_AMOUNT}, without cents.`);
  }
  return value;
}

/** The price as it is saved: a typed amount sets the level too, so the two cannot disagree. */
function priceFrom(level: unknown, amount: unknown): { price: number | null; priceAmount: number | null } {
  const priceAmount = optionalPriceAmount(amount);
  return { price: priceAmount === null ? optionalPrice(level) : priceLevelFor(priceAmount), priceAmount };
}

/** Yes or no to "would you go again", or null when skipped. */
function optionalYesNo(value: unknown): boolean | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "boolean") throw new InputError("Answer yes or no to going again.");
  return value;
}

function optionalNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

/** No cuisine given keeps whatever the place had; anything given must be on the list. */
function optionalCuisine(value: unknown): CuisineId | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  if (!isCuisineId(value)) throw new InputError("Pick a cuisine from the list.");
  return value;
}

/** A web address that starts with http or https, or undefined for anything else; data from outside is not trusted. */
export function optionalWebsite(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > MAX_WEBSITE_LENGTH) return undefined;
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function verdictFrom(value: unknown): VerdictId {
  if (!isVerdictId(value)) throw new InputError("Say how it turned out.");
  return value;
}

/** How long a dish took, in whole minutes. */
function cookingMinutesFrom(value: unknown): number {
  if (value === undefined || value === null) throw new InputError("Set how long it took.");
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > MAX_COOKING_MINUTES) {
    throw new InputError("Cooking time must be a number of minutes, up to a day.");
  }
  return value;
}

function difficultyFrom(value: unknown): DifficultyId {
  if (!isDifficultyId(value)) throw new InputError("Pick easy, medium or hard.");
  return value;
}

/** No kind given keeps whatever the place had; anything given must be on the list. */
function optionalKind(value: unknown): PlaceKind | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  if (!isPlaceKind(value)) throw new InputError("Pick a kind of place from the list.");
  return value;
}

/** A place from outside data, ready to be searched. */
export interface KnownPlaceInput {
  id: string;
  name: string;
  address?: string | null;
  city?: string | null;
  lat: number;
  lon: number;
  /** The source's own category, such as "tapas_bar"; Food Map's kind and cuisine are worked out from it. */
  category?: string | null;
  website?: string | null;
}

// The most results a search of known places gives, and how many places are written to the database at once.
const KNOWN_PLACE_RESULTS = 8;
const KNOWN_PLACE_BATCH = 500;
const KNOWN_PLACE_COLUMNS = 11;
const MAX_WEBSITE_LENGTH = 500;
// About how much shorter a degree of longitude is than one of latitude around Chicago, for sorting by distance.
const LONGITUDE_SCALE = 0.75;
// About 300 metres: two places with the same name this close are the same place.
const SAME_SPOT_DEGREES = 0.003;

/** Leaves out an avatar that was never chosen, so a person is just { id, name }. */
function withAvatar<T extends { avatar?: string | null }>(row: T): T & { avatar?: string } {
  const { avatar, ...rest } = row;
  return (avatar ? { ...rest, avatar } : rest) as T & { avatar?: string };
}

/** A try's key (an email or a network address) as a hash, so the database never holds the key itself. */
function hashKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

function makeInviteCode(): string {
  return Array.from(randomBytes(8), (byte) => INVITE_ALPHABET[byte % INVITE_ALPHABET.length]).join("");
}

function toGroup(row: GroupRow): Group {
  return { id: row.id, name: row.name, inviteCode: row.invite_code };
}

/**
 * Groups, members, places and entries, stored in Postgres.
 * `photoUrlFor` turns a stored photo file name into the address the phone loads it from.
 */
export function createRepository(db: Database, photoUrlFor: (photoFile: string) => string) {
  let schemaReady: Promise<void> | undefined;

  /** Creates the tables the first time anything is asked of this repository. */
  function ready(): Promise<void> {
    schemaReady ??= (async () => {
      for (const statement of SCHEMA) await db.query(statement);
    })();
    return schemaReady;
  }

  async function first<Row>(text: string, params: unknown[]): Promise<Row | undefined> {
    const [row] = await db.query<Row>(text, params);
    return row;
  }

  async function addMember(groupId: string, user: User): Promise<void> {
    const taken = await first("SELECT 1 FROM members WHERE group_id = $1 AND left_at IS NULL AND lower(name) = lower($2)", [
      groupId,
      user.name,
    ]);
    if (taken) throw new NameTakenError(`Someone in this group is already called ${user.name}.`);
    // Members still carry a token of their own; only the sign-ins from before accounts use it.
    await db.query("INSERT INTO members (id, group_id, name, token, user_id, created_at) VALUES ($1, $2, $3, $4, $5, $6)", [
      randomUUID(),
      groupId,
      user.name,
      randomBytes(24).toString("hex"),
      user.id,
      new Date().toISOString(),
    ]);
  }

  /** The account's place in a group, including one it left. */
  function memberOf(groupId: string, userId: string): Promise<MemberRow | undefined> {
    return first<MemberRow>("SELECT * FROM members WHERE group_id = $1 AND user_id = $2", [groupId, userId]);
  }

  function unclaimedMember(groupId: string, name: string): Promise<MemberRow | undefined> {
    return first<MemberRow>(
      "SELECT * FROM members WHERE group_id = $1 AND user_id IS NULL AND left_at IS NULL AND lower(name) = lower($2)",
      [groupId, name.trim()],
    );
  }

  async function comeBack(member: MemberRow): Promise<void> {
    if (member.removed_at) throw new InputError("You were removed from this group. Ask the owner to let you back in.");
    if (member.left_at) await db.query("UPDATE members SET left_at = NULL WHERE id = $1", [member.id]);
  }

  async function requireOwner(groupId: string, memberId: string): Promise<void> {
    const [owner] = await listMembers(groupId);
    if (owner?.id !== memberId) throw new InputError("Only the group's owner can do that.");
  }

  async function claim(member: MemberRow, userId: string): Promise<void> {
    await db.query("UPDATE members SET user_id = $1 WHERE id = $2", [userId, member.id]);
  }

  function findGroupByInvite(inviteCode: string): Promise<GroupRow | undefined> {
    return first<GroupRow>("SELECT * FROM groups WHERE invite_code = $1", [inviteCode.toLowerCase()]);
  }

  async function listMembers(groupId: string): Promise<GroupMember[]> {
    const rows = await db.query<{ id: string; name: string; avatar: string | null; created_at: string }>(
      `SELECT m.id, m.name, u.avatar, m.created_at FROM members m LEFT JOIN users u ON u.id = m.user_id
       WHERE m.group_id = $1 AND m.left_at IS NULL ORDER BY m.created_at`,
      [groupId],
    );
    return rows.map((row) => withAvatar({ id: row.id, name: row.name, avatar: row.avatar, joinedAt: row.created_at }));
  }

  async function listRemoved(groupId: string): Promise<RemovedMember[]> {
    const rows = await db.query<{ id: string; name: string; avatar: string | null; removed_at: string }>(
      `SELECT m.id, m.name, u.avatar, m.removed_at FROM members m LEFT JOIN users u ON u.id = m.user_id
       WHERE m.group_id = $1 AND m.removed_at IS NOT NULL ORDER BY m.removed_at DESC`,
      [groupId],
    );
    return rows.map((row) => withAvatar({ id: row.id, name: row.name, avatar: row.avatar, removedAt: row.removed_at }));
  }

  /** A list's name, cleaned, if no other list in the group already has it. */
  async function freeListName(groupId: string, name: unknown, exceptListId = ""): Promise<string> {
    const clean = cleanText(name, MAX_LIST_NAME, "a name for the list");
    const taken = await first("SELECT 1 FROM place_lists WHERE group_id = $1 AND lower(name) = lower($2) AND id <> $3", [groupId, clean, exceptListId]);
    if (taken) throw new InputError(`There is already a list called ${clean}.`);
    return clean;
  }

  async function savePlace(input: PlaceInput): Promise<string> {
    if (typeof input.id === "string") {
      const known = await first<{ id: string }>("SELECT id FROM places WHERE id = $1", [input.id]);
      if (known) return known.id;
    }
    const website = optionalWebsite(input.website);
    const name = cleanText(input.name, 120, "a place name");
    const address = optionalText(input.address, 200);
    const city = optionalText(input.city, 80);
    const osmKey = optionalText(input.osmKey, 40);
    const existing = osmKey
      ? await first<{ id: string }>("SELECT id FROM places WHERE osm_key = $1", [osmKey])
      : await first<{ id: string }>(
          "SELECT id FROM places WHERE osm_key IS NULL AND lower(name) = lower($1) AND lower(coalesce(city, '')) = lower($2)",
          [name, city ?? ""],
        );
    if (existing) {
      // A place saved before websites were kept gets one the next time someone picks it.
      if (website) await db.query("UPDATE places SET website = $1 WHERE id = $2 AND website IS NULL", [website, existing.id]);
      return existing.id;
    }
    const id = randomUUID();
    // A kind and cuisine the place's data suggested are kept for a new place; wrong ones can be changed later.
    const kind = isPlaceKind(input.kind) ? input.kind : null;
    const cuisine = isCuisineId(input.cuisine) ? input.cuisine : null;
    await db.query("INSERT INTO places (id, osm_key, name, address, city, lat, lon, kind, cuisine, website) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)", [
      id,
      osmKey ?? null,
      name,
      address ?? null,
      city ?? null,
      optionalNumber(input.lat) ?? null,
      optionalNumber(input.lon) ?? null,
      kind,
      cuisine,
      website ?? null,
    ]);
    return id;
  }

  /** Everyone's want-to-go places in the group, newest first, each with its place so it can be shown before anyone rates it. */
  async function listSaved(groupId: string): Promise<SavedPlace[]> {
    await ready();
    const rows = await db.query<{
      place_id: string;
      member_id: string;
      created_at: string;
      name: string;
      address: string | null;
      city: string | null;
      lat: number | null;
      lon: number | null;
      cuisine: CuisineId | null;
      kind: PlaceKind | null;
      website: string | null;
    }>(
      `SELECT s.place_id, s.member_id, s.created_at,
              p.name, p.address, p.city, p.lat, p.lon, p.cuisine, p.kind, p.website
       FROM saved_places s JOIN members m ON m.id = s.member_id JOIN places p ON p.id = s.place_id
       WHERE m.group_id = $1 AND m.left_at IS NULL ORDER BY s.created_at DESC`,
      [groupId],
    );
    const photoRows = await db.query<{ member_id: string; place_id: string; photo_file: string }>(
      `SELECT p.member_id, p.place_id, p.photo_file FROM saved_place_photos p JOIN members m ON m.id = p.member_id
       WHERE m.group_id = $1 ORDER BY p.position`,
      [groupId],
    );
    return rows.map((row) => ({
      placeId: row.place_id,
      memberId: row.member_id,
      savedAt: row.created_at,
      place: {
        id: row.place_id,
        name: row.name,
        address: row.address ?? undefined,
        city: row.city ?? undefined,
        lat: row.lat ?? undefined,
        lon: row.lon ?? undefined,
        cuisine: row.cuisine ?? undefined,
        kind: row.kind ?? undefined,
        website: row.website ?? undefined,
      },
      photoUrls: photoRows
        .filter((photo) => photo.member_id === row.member_id && photo.place_id === row.place_id)
        .map((photo) => photoUrlFor(photo.photo_file)),
    }));
  }

  /** The group's home-cooked dishes, newest first, each with its photos and who cooked it. */
  async function listCookedDishes(groupId: string): Promise<CookedDish[]> {
    await ready();
    const rows = await db.query<{
      id: string;
      created_at: string;
      name: string;
      look: number | null;
      smell: number | null;
      taste: number | null;
      verdict: VerdictId | null;
      note: string | null;
      minutes: number | null;
      difficulty: DifficultyId | null;
      cuisine: CuisineId | null;
      recipe: string | null;
      recipe_at: string | null;
      based_on: string | null;
      member_id: string;
      member_name: string;
      member_avatar: string | null;
    }>(
      `SELECT d.id, d.created_at, d.name, d.look, d.smell, d.taste, d.verdict, d.note, d.minutes, d.difficulty, d.cuisine,
              d.recipe, d.recipe_at, d.based_on, d.member_id, m.name AS member_name, u.avatar AS member_avatar
       FROM cooked_dishes d JOIN members m ON m.id = d.member_id LEFT JOIN users u ON u.id = m.user_id
       WHERE d.group_id = $1 ORDER BY d.created_at DESC`,
      [groupId],
    );
    const photoRows = await db.query<{ dish_id: string; photo_file: string }>(
      `SELECT p.dish_id, p.photo_file FROM cooked_dish_photos p JOIN cooked_dishes d ON d.id = p.dish_id
       WHERE d.group_id = $1 ORDER BY p.dish_id, p.position`,
      [groupId],
    );
    const reactionRows = await db.query<{
      dish_id: string;
      reaction: ReactionId;
      created_at: string;
      member_id: string;
      member_name: string;
      member_avatar: string | null;
    }>(
      `SELECT r.dish_id, r.reaction, r.created_at, r.member_id, m.name AS member_name, u.avatar AS member_avatar
       FROM cooked_dish_reactions r JOIN cooked_dishes d ON d.id = r.dish_id JOIN members m ON m.id = r.member_id
       LEFT JOIN users u ON u.id = m.user_id
       WHERE d.group_id = $1 ORDER BY r.created_at`,
      [groupId],
    );
    const learnerRows = await db.query<{ dish_id: string; created_at: string; member_id: string; member_name: string; member_avatar: string | null }>(
      `SELECT l.dish_id, l.created_at, l.member_id, m.name AS member_name, u.avatar AS member_avatar
       FROM cooked_dish_learners l JOIN cooked_dishes d ON d.id = l.dish_id JOIN members m ON m.id = l.member_id
       LEFT JOIN users u ON u.id = m.user_id
       WHERE d.group_id = $1 AND m.left_at IS NULL ORDER BY l.created_at`,
      [groupId],
    );
    return rows.map((row) => ({
      id: row.id,
      createdAt: row.created_at,
      name: row.name,
      verdict: row.verdict ?? verdictFromStars(row.look!, row.smell!, row.taste!),
      ...(row.note ? { note: row.note } : {}),
      ...(row.minutes ? { minutes: row.minutes } : {}),
      ...(row.difficulty ? { difficulty: row.difficulty } : {}),
      ...(row.cuisine ? { cuisine: row.cuisine } : {}),
      photoUrls: photoRows.filter((photo) => photo.dish_id === row.id).map((photo) => photoUrlFor(photo.photo_file)),
      reactions: reactionRows
        .filter((reaction) => reaction.dish_id === row.id)
        .map((reaction) => ({
          reaction: reaction.reaction,
          createdAt: reaction.created_at,
          member: withAvatar({ id: reaction.member_id, name: reaction.member_name, avatar: reaction.member_avatar }),
        })),
      ...(row.recipe ? { recipe: row.recipe, recipeAt: row.recipe_at ?? row.created_at } : {}),
      learners: learnerRows
        .filter((learner) => learner.dish_id === row.id)
        .map((learner) => ({
          member: withAvatar({ id: learner.member_id, name: learner.member_name, avatar: learner.member_avatar }),
          createdAt: learner.created_at,
        })),
      ...(row.based_on ? { basedOn: row.based_on } : {}),
      member: withAvatar({ id: row.member_id, name: row.member_name, avatar: row.member_avatar }),
    }));
  }

  function toEntry(row: EntryRow, dishes: Dish[] = [], extraPhotoFiles: string[] = [], reactions: Reaction[] = []): Entry {
    const place: Place = {
      id: row.place_id,
      name: row.place_name,
      address: row.place_address ?? undefined,
      city: row.place_city ?? undefined,
      lat: row.place_lat ?? undefined,
      lon: row.place_lon ?? undefined,
      cuisine: row.place_cuisine ?? undefined,
      kind: row.place_kind ?? undefined,
      website: row.place_website ?? undefined,
    };
    return {
      id: row.id,
      createdAt: row.created_at,
      editedAt: row.edited_at ?? undefined,
      rating: row.rating,
      price: row.price ?? undefined,
      priceAmount: row.price_amount ?? undefined,
      wouldReturn: row.would_return ?? undefined,
      dishes,
      note: row.note ?? undefined,
      photoUrls: [...(row.photo_file ? [row.photo_file] : []), ...extraPhotoFiles].map(photoUrlFor),
      reactions,
      place,
      member: withAvatar({ id: row.member_id, name: row.member_name, avatar: row.member_avatar }),
    };
  }

  async function listEntries(groupId: string): Promise<Entry[]> {
    await ready();
    const rows = await db.query<EntryRow>(
      `SELECT e.id, e.created_at, e.edited_at, e.rating, e.price, e.price_amount, e.would_return, e.note, e.photo_file, e.member_id, m.name AS member_name, u.avatar AS member_avatar,
              p.id AS place_id, p.name AS place_name, p.address AS place_address, p.city AS place_city,
              p.lat AS place_lat, p.lon AS place_lon, p.cuisine AS place_cuisine, p.kind AS place_kind, p.website AS place_website
       FROM entries e JOIN members m ON m.id = e.member_id JOIN places p ON p.id = e.place_id
       LEFT JOIN users u ON u.id = m.user_id
       WHERE e.group_id = $1 ORDER BY e.created_at DESC`,
      [groupId],
    );
    const dishRows = await db.query<{ entry_id: string; name: string; rating: number }>(
      `SELECT d.entry_id, d.name, d.rating FROM dishes d JOIN entries e ON e.id = d.entry_id
       WHERE e.group_id = $1 ORDER BY d.position`,
      [groupId],
    );
    const dishesByEntry = new Map<string, Dish[]>();
    for (const dish of dishRows) {
      dishesByEntry.set(dish.entry_id, [...(dishesByEntry.get(dish.entry_id) ?? []), { name: dish.name, rating: dish.rating }]);
    }
    const photoRows = await db.query<{ entry_id: string; photo_file: string }>(
      `SELECT p.entry_id, p.photo_file FROM entry_photos p JOIN entries e ON e.id = p.entry_id
       WHERE e.group_id = $1 ORDER BY p.position`,
      [groupId],
    );
    const photosByEntry = new Map<string, string[]>();
    for (const photo of photoRows) {
      photosByEntry.set(photo.entry_id, [...(photosByEntry.get(photo.entry_id) ?? []), photo.photo_file]);
    }
    const reactionRows = await db.query<{
      entry_id: string;
      reaction: ReactionId;
      created_at: string;
      member_id: string;
      member_name: string;
      member_avatar: string | null;
    }>(
      `SELECT r.entry_id, r.reaction, r.created_at, r.member_id, m.name AS member_name, u.avatar AS member_avatar
       FROM reactions r JOIN entries e ON e.id = r.entry_id JOIN members m ON m.id = r.member_id
       LEFT JOIN users u ON u.id = m.user_id
       WHERE e.group_id = $1 ORDER BY r.created_at`,
      [groupId],
    );
    const reactionsByEntry = new Map<string, Reaction[]>();
    for (const row of reactionRows) {
      const reaction = { reaction: row.reaction, createdAt: row.created_at, member: withAvatar({ id: row.member_id, name: row.member_name, avatar: row.member_avatar }) };
      reactionsByEntry.set(row.entry_id, [...(reactionsByEntry.get(row.entry_id) ?? []), reaction]);
    }
    return rows.map((row) =>
      toEntry(row, dishesByEntry.get(row.id), photosByEntry.get(row.id), reactionsByEntry.get(row.id)),
    );
  }

  /** Every photo file of an entry, the cover first. */
  async function photoFilesOf(entryId: string): Promise<string[]> {
    const cover = await first<{ photo_file: string | null }>("SELECT photo_file FROM entries WHERE id = $1", [entryId]);
    const extra = await db.query<{ photo_file: string }>("SELECT photo_file FROM entry_photos WHERE entry_id = $1 ORDER BY position", [
      entryId,
    ]);
    return [...(cover?.photo_file ? [cover.photo_file] : []), ...extra.map((row) => row.photo_file)];
  }

  /** Stores an entry's photos: the first as its cover, the rest after it. */
  async function savePhotoFiles(entryId: string, photoFiles: string[]): Promise<void> {
    if (photoFiles.length > MAX_PHOTOS) throw new InputError(`Add at most ${MAX_PHOTOS} photos.`);
    await db.query("UPDATE entries SET photo_file = $1 WHERE id = $2", [photoFiles[0] ?? null, entryId]);
    await db.query("DELETE FROM entry_photos WHERE entry_id = $1", [entryId]);
    for (const [index, photoFile] of photoFiles.slice(1).entries()) {
      await db.query("INSERT INTO entry_photos (entry_id, position, photo_file) VALUES ($1, $2, $3)", [entryId, index, photoFile]);
    }
  }

  async function saveDishes(entryId: string, dishes: Dish[]): Promise<void> {
    await db.query("DELETE FROM dishes WHERE entry_id = $1", [entryId]);
    for (const [position, dish] of dishes.entries()) {
      await db.query("INSERT INTO dishes (id, entry_id, position, name, rating) VALUES ($1, $2, $3, $4, $5)", [
        randomUUID(),
        entryId,
        position,
        dish.name,
        dish.rating,
      ]);
    }
  }

  return {
    /** Creates the account's own row, or renames it. `id` is the Supabase Auth user id. */
    async createUser(id: string, name: unknown): Promise<User> {
      await ready();
      const cleanName = cleanText(name, MAX_NAME_LENGTH, "your name");
      await db.query(
        "INSERT INTO users (id, name, created_at) VALUES ($1, $2, $3) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name",
        [id, cleanName, new Date().toISOString()],
      );
      return { id, name: cleanName };
    },

    async findUser(id: string): Promise<User | undefined> {
      await ready();
      const row = await first<User>("SELECT id, name, avatar FROM users WHERE id = $1", [id]);
      return row && withAvatar(row);
    },

    /**
     * Saves a new name and avatar. The name changes in every group, except where someone else
     * already uses it; those groups keep the old name and are listed in `keptOldName`.
     */
    async updateProfile(userId: string, profile: { name: unknown; avatar: unknown }): Promise<{ user: User; keptOldName: string[] }> {
      await ready();
      const name = cleanText(profile.name, MAX_NAME_LENGTH, "your name");
      const noAvatar = profile.avatar === null || profile.avatar === undefined || profile.avatar === "";
      const avatar = noAvatar ? undefined : parseAvatar(profile.avatar);
      if (!noAvatar && !avatar) throw new InputError("Pick an avatar from the list.");
      await db.query("UPDATE users SET name = $1, avatar = $2 WHERE id = $3", [name, avatar ? avatarText(avatar) : null, userId]);
      const keptOldName: string[] = [];
      const memberships = await db.query<{ id: string; group_id: string; group_name: string }>(
        "SELECT m.id, m.group_id, g.name AS group_name FROM members m JOIN groups g ON g.id = m.group_id WHERE m.user_id = $1",
        [userId],
      );
      for (const membership of memberships) {
        const taken = await first(
          "SELECT 1 FROM members WHERE group_id = $1 AND id <> $2 AND lower(name) = lower($3)",
          [membership.group_id, membership.id, name],
        );
        if (taken) keptOldName.push(membership.group_name);
        else await db.query("UPDATE members SET name = $1 WHERE id = $2", [name, membership.id]);
      }
      return { user: withAvatar({ id: userId, name, avatar: avatar ? avatarText(avatar) : null }), keptOldName };
    },

    /** A sign-in for one device; it lasts until that device logs out. */
    async startUserSession(userId: string): Promise<string> {
      await ready();
      const token = randomBytes(32).toString("hex");
      await db.query("INSERT INTO user_sessions (token, user_id, created_at) VALUES ($1, $2, $3)", [
        token,
        userId,
        new Date().toISOString(),
      ]);
      return token;
    },

    async userForToken(token: string): Promise<User | undefined> {
      await ready();
      const row = await first<User>(
        "SELECT u.id, u.name, u.avatar FROM user_sessions s JOIN users u ON u.id = s.user_id WHERE s.token = $1",
        [token],
      );
      return row && withAvatar(row);
    },

    async endUserSession(token: string): Promise<void> {
      await ready();
      await db.query("DELETE FROM user_sessions WHERE token = $1", [token]);
    },

    /** Signs the account out on every device and turns off its notifications there, as after a new password. */
    async endAllUserSessions(userId: string): Promise<void> {
      await ready();
      await db.query("DELETE FROM user_sessions WHERE user_id = $1", [userId]);
      // A device that is signed out should not keep getting the group's news.
      await db.query("DELETE FROM push_subscriptions WHERE user_id = $1", [userId]);
    },

    /** The account's groups, in the order it joined them. */
    async groupsForUser(userId: string): Promise<GroupSummary[]> {
      await ready();
      const rows = await db.query<{ id: string; name: string; member_count: string | number }>(
        `SELECT g.id, g.name,
                (SELECT count(*) FROM members others WHERE others.group_id = g.id AND others.left_at IS NULL) AS member_count
         FROM members m JOIN groups g ON g.id = m.group_id
         WHERE m.user_id = $1 AND m.left_at IS NULL ORDER BY m.created_at`,
        [userId],
      );
      return rows.map((row) => ({ id: row.id, name: row.name, memberCount: Number(row.member_count) }));
    },

    /** One of the account's groups, opened; undefined if the account is not in it. */
    async sessionFor(userId: string, groupId: string): Promise<Session | undefined> {
      await ready();
      const member = await memberOf(groupId, userId);
      if (!member || member.left_at) return undefined;
      const group = (await first<GroupRow>("SELECT * FROM groups WHERE id = $1", [groupId]))!;
      const members = await listMembers(groupId);
      const mine = members.find((candidate) => candidate.id === member.id)!;
      const isOwner = members[0].id === member.id;
      return {
        group: toGroup(group),
        member: withAvatar({ id: mine.id, name: mine.name, avatar: mine.avatar }),
        members,
        ownerMemberId: members[0].id,
        ...(isOwner ? { removedMembers: await listRemoved(groupId) } : {}),
        activitySeenAt: member.activity_seen_at ?? undefined,
      };
    },

    async createGroup(groupName: unknown, user: User): Promise<{ group: Group }> {
      await ready();
      const name = cleanText(groupName, MAX_GROUP_NAME_LENGTH, "a group name");
      const row: GroupRow = { id: randomUUID(), name, invite_code: makeInviteCode() };
      await db.query("INSERT INTO groups (id, name, invite_code, created_at) VALUES ($1, $2, $3, $4)", [
        row.id,
        row.name,
        row.invite_code,
        new Date().toISOString(),
      ]);
      await addMember(row.id, user);
      return { group: toGroup(row) };
    },

    async previewInvite(inviteCode: string): Promise<JoinPreview | undefined> {
      await ready();
      const group = await findGroupByInvite(inviteCode);
      if (!group) return undefined;
      const unclaimed = await db.query<{ name: string }>(
        "SELECT name FROM members WHERE group_id = $1 AND user_id IS NULL AND left_at IS NULL ORDER BY created_at",
        [group.id],
      );
      const placeCount = await first<{ count: string }>("SELECT COUNT(DISTINCT place_id) AS count FROM entries WHERE group_id = $1", [group.id]);
      const cover = await first<{ photo_file: string }>(
        "SELECT photo_file FROM entries WHERE group_id = $1 AND photo_file IS NOT NULL ORDER BY created_at DESC LIMIT 1",
        [group.id],
      );
      return {
        groupName: group.name,
        memberNames: (await listMembers(group.id)).map((member) => member.name),
        unclaimedNames: unclaimed.map((member) => member.name),
        placeCount: Number(placeCount?.count ?? 0),
        ...(cover ? { coverPhotoUrl: photoUrlFor(cover.photo_file) } : {}),
      };
    },

    /**
     * Joins under the account's name. Already in the group, or back after leaving: opens it, with your old ratings. Someone from before accounts
     * with the same name, not yet claimed: that is taken to be you, so you keep their ratings.
     */
    async joinGroup(inviteCode: string, user: User): Promise<{ group: Group } | undefined> {
      await ready();
      const group = await findGroupByInvite(inviteCode);
      if (!group) return undefined;
      const existing = await memberOf(group.id, user.id);
      if (existing) {
        await comeBack(existing);
        return { group: toGroup(group) };
      }
      const sameName = await unclaimedMember(group.id, user.name);
      if (sameName) await claim(sameName, user.id);
      else await addMember(group.id, user);
      return { group: toGroup(group) };
    },

    /** Lets someone who joined before accounts take back their old name, with its ratings. */
    async claimMember(inviteCode: string, user: User, name: unknown): Promise<{ group: Group } | undefined> {
      await ready();
      const group = await findGroupByInvite(inviteCode);
      if (!group) return undefined;
      const existing = await memberOf(group.id, user.id);
      if (existing && !existing.left_at) throw new InputError("You are already in this group.");
      if (existing) {
        await comeBack(existing);
        return { group: toGroup(group) };
      }
      const cleanName = cleanText(name, MAX_NAME_LENGTH, "a name");
      const member = await unclaimedMember(group.id, cleanName);
      if (!member) throw new InputError(`Nobody called ${cleanName} is waiting to be claimed in this group.`);
      await claim(member, user.id);
      return { group: toGroup(group) };
    },

    /**
     * Gives the account the groups this browser joined before accounts existed, using the old
     * sign-ins the browser kept. Returns how many were attached.
     */
    async claimMemberTokens(user: User, tokens: unknown[]): Promise<number> {
      await ready();
      let claimed = 0;
      for (const token of tokens.filter((value): value is string => typeof value === "string").slice(0, 20)) {
        const member = await first<MemberRow>("SELECT * FROM members WHERE token = $1 AND user_id IS NULL", [token]);
        if (!member || (await memberOf(member.group_id, user.id))) continue;
        await claim(member, user.id);
        claimed += 1;
      }
      return claimed;
    },

    async renameGroup(groupId: string, memberId: string, name: unknown): Promise<void> {
      await ready();
      await requireOwner(groupId, memberId);
      await db.query("UPDATE groups SET name = $1 WHERE id = $2", [cleanText(name, MAX_GROUP_NAME_LENGTH, "a group name"), groupId]);
    },

    /** Leaving keeps your ratings in the group; if you were the owner, the next person to have joined takes over. */
    async leaveGroup(groupId: string, memberId: string): Promise<void> {
      await ready();
      await db.query("UPDATE members SET left_at = $1 WHERE id = $2 AND group_id = $3", [new Date().toISOString(), memberId, groupId]);
    },

    async removeMember(groupId: string, ownerMemberId: string, removedMemberId: string): Promise<void> {
      await ready();
      await requireOwner(groupId, ownerMemberId);
      if (removedMemberId === ownerMemberId) throw new InputError("To leave the group yourself, use Leave group.");
      const removed = await first<MemberRow>("SELECT * FROM members WHERE id = $1 AND group_id = $2 AND left_at IS NULL", [
        removedMemberId,
        groupId,
      ]);
      if (!removed) throw new InputError("That person is not in this group.");
      const now = new Date().toISOString();
      await db.query("UPDATE members SET left_at = $1, removed_at = $1 WHERE id = $2", [now, removedMemberId]);
    },

    /** Lets someone the owner removed join again with the invite link; they come back only when they use it. */
    async letBackIn(groupId: string, ownerMemberId: string, memberId: string): Promise<void> {
      await ready();
      await requireOwner(groupId, ownerMemberId);
      const changed = await db.query(
        "UPDATE members SET removed_at = NULL WHERE id = $1 AND group_id = $2 AND removed_at IS NOT NULL RETURNING id",
        [memberId, groupId],
      );
      if (changed.length === 0) throw new InputError("That person was not removed from this group.");
    },

    /** A fresh invite link; the old one stops working. Returns the new code. */
    async newInviteCode(groupId: string, memberId: string): Promise<string> {
      await ready();
      await requireOwner(groupId, memberId);
      const code = makeInviteCode();
      await db.query("UPDATE groups SET invite_code = $1 WHERE id = $2", [code, groupId]);
      return code;
    },

    async addEntry(input: {
      groupId: string;
      memberId: string;
      place: PlaceInput;
      rating: unknown;
      note: unknown;
      price?: unknown;
      priceAmount?: unknown;
      wouldReturn?: unknown;
      dishes?: unknown;
      cuisine?: unknown;
      photoFiles?: string[];
    }): Promise<Entry> {
      await ready();
      const rating = ratingFrom(input.rating);
      const { price, priceAmount } = priceFrom(input.price, input.priceAmount);
      const wouldReturn = optionalYesNo(input.wouldReturn);
      const dishes = input.dishes === undefined ? [] : dishesFrom(input.dishes);
      const photoFiles = input.photoFiles ?? [];
      if (photoFiles.length > MAX_PHOTOS) throw new InputError(`Add at most ${MAX_PHOTOS} photos.`);
      const cuisine = optionalCuisine(input.cuisine);
      const placeId = await savePlace(input.place);
      // The newest pick wins, so a friend can correct a wrong one by rating the place again.
      if (cuisine) await db.query("UPDATE places SET cuisine = $1 WHERE id = $2", [cuisine, placeId]);
      const id = randomUUID();
      await db.query(
        `INSERT INTO entries (id, group_id, member_id, place_id, rating, note, photo_file, created_at, price, would_return, price_amount)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
        [
          id,
          input.groupId,
          input.memberId,
          placeId,
          rating,
          optionalText(input.note, MAX_NOTE_LENGTH) ?? null,
          null,
          new Date().toISOString(),
          price,
          wouldReturn,
          priceAmount,
        ],
      );
      await saveDishes(id, dishes);
      await savePhotoFiles(id, photoFiles);
      return (await listEntries(input.groupId)).find((entry) => entry.id === id)!;
    },

    listEntries,

    /** Sets the cuisine of a place this group has rated. Returns false for a place the group has never rated. */
    async setCuisine(groupId: string, placeId: string, cuisine: unknown): Promise<boolean> {
      await ready();
      const chosen = optionalCuisine(cuisine);
      if (!chosen) throw new InputError("Pick a cuisine from the list.");
      const rated = await first("SELECT 1 FROM entries WHERE group_id = $1 AND place_id = $2", [groupId, placeId]);
      if (!rated) return false;
      await db.query("UPDATE places SET cuisine = $1 WHERE id = $2", [chosen, placeId]);
      return true;
    },

    /**
     * Changes a place the group knows (rated or on its want-to-go list): its name, address and pin, kind and cuisine.
     * Returns false for a place the group does not know. A place another group also has is left alone, since the change
     * would reach them too.
     */
    async updatePlace(
      groupId: string,
      placeId: string,
      changes: { name: unknown; address?: unknown; city?: unknown; lat?: unknown; lon?: unknown; kind?: unknown; cuisine?: unknown },
    ): Promise<boolean> {
      await ready();
      const groups = await db.query<{ group_id: string }>(
        `SELECT group_id FROM entries WHERE place_id = $1
         UNION SELECT m.group_id FROM saved_places s JOIN members m ON m.id = s.member_id WHERE s.place_id = $1`,
        [placeId],
      );
      if (!groups.some((row) => row.group_id === groupId)) return false;
      if (groups.length > 1) throw new InputError("Another group has this place too, so it can't be changed here.");
      const name = cleanText(changes.name, 120, "the place's name");
      const lat = optionalNumber(changes.lat);
      const lon = optionalNumber(changes.lon);
      const moved = lat !== undefined && lon !== undefined && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
      await db.query(
        `UPDATE places SET name = $1, address = $2, city = $3, kind = $4, cuisine = $5,
           lat = CASE WHEN $6 THEN $7 ELSE lat END, lon = CASE WHEN $6 THEN $8 ELSE lon END
         WHERE id = $9`,
        [
          name,
          optionalText(changes.address, 200) ?? null,
          optionalText(changes.city, 80) ?? null,
          optionalKind(changes.kind) ?? null,
          optionalCuisine(changes.cuisine) ?? null,
          moved,
          moved ? lat : null,
          moved ? lon : null,
          placeId,
        ],
      );
      return true;
    },

    /** The group's votes, newest first. */
    async listPolls(groupId: string): Promise<Poll[]> {
      await ready();
      const polls = await db.query<{ id: string; question: string; created_at: string; closes_at: string; ended_at: string | null; member_id: string; member_name: string; member_avatar: string | null }>(
        `SELECT p.id, p.question, p.created_at, p.closes_at, p.ended_at, p.member_id, m.name AS member_name, u.avatar AS member_avatar
         FROM polls p JOIN members m ON m.id = p.member_id LEFT JOIN users u ON u.id = m.user_id
         WHERE p.group_id = $1 ORDER BY p.created_at DESC`,
        [groupId],
      );
      const options = await db.query<{ poll_id: string; id: string; name: string; address: string | null; city: string | null; lat: number | null; lon: number | null; cuisine: CuisineId | null; kind: PlaceKind | null; website: string | null }>(
        `SELECT o.poll_id, pl.id, pl.name, pl.address, pl.city, pl.lat, pl.lon, pl.cuisine, pl.kind, pl.website
         FROM poll_options o JOIN polls p ON p.id = o.poll_id JOIN places pl ON pl.id = o.place_id
         WHERE p.group_id = $1 ORDER BY o.position`,
        [groupId],
      );
      const votes = await db.query<{ poll_id: string; place_id: string; voted_at: string; member_id: string; member_name: string; member_avatar: string | null }>(
        `SELECT v.poll_id, v.place_id, v.voted_at, v.member_id, m.name AS member_name, u.avatar AS member_avatar
         FROM poll_votes v JOIN polls p ON p.id = v.poll_id JOIN members m ON m.id = v.member_id LEFT JOIN users u ON u.id = m.user_id
         WHERE p.group_id = $1 AND m.left_at IS NULL ORDER BY v.voted_at`,
        [groupId],
      );
      return polls.map((poll) => ({
        id: poll.id,
        question: poll.question,
        createdAt: poll.created_at,
        closesAt: poll.closes_at,
        ...(poll.ended_at ? { endedAt: poll.ended_at } : {}),
        member: withAvatar({ id: poll.member_id, name: poll.member_name, avatar: poll.member_avatar }),
        options: options
          .filter((option) => option.poll_id === poll.id)
          .map((option) => ({
            id: option.id,
            name: option.name,
            address: option.address ?? undefined,
            city: option.city ?? undefined,
            lat: option.lat ?? undefined,
            lon: option.lon ?? undefined,
            cuisine: option.cuisine ?? undefined,
            kind: option.kind ?? undefined,
            website: option.website ?? undefined,
          })),
        votes: votes
          .filter((vote) => vote.poll_id === poll.id)
          .map((vote) => ({ member: withAvatar({ id: vote.member_id, name: vote.member_name, avatar: vote.member_avatar }), placeId: vote.place_id, votedAt: vote.voted_at })),
      }));
    },

    /** Starts a vote among 2 to 4 places the group knows, open for one of the allowed numbers of hours. */
    async createPoll(groupId: string, memberId: string, input: { question?: unknown; placeIds: unknown; hours: unknown }): Promise<Poll> {
      await ready();
      const question = optionalText(input.question, MAX_POLL_QUESTION) ?? DEFAULT_POLL_QUESTION;
      if (!POLL_HOURS.some((hours) => hours === input.hours)) throw new InputError("Pick how long the vote stays open.");
      const placeIds = Array.isArray(input.placeIds) ? [...new Set(input.placeIds)] : [];
      if (placeIds.length < MIN_POLL_OPTIONS || placeIds.length > MAX_POLL_OPTIONS || !placeIds.every((id) => typeof id === "string")) {
        throw new InputError(`Pick ${MIN_POLL_OPTIONS} to ${MAX_POLL_OPTIONS} places to vote on.`);
      }
      const known = await db.query<{ place_id: string }>(
        `SELECT place_id FROM entries WHERE group_id = $1
         UNION SELECT s.place_id FROM saved_places s JOIN members m ON m.id = s.member_id WHERE m.group_id = $1`,
        [groupId],
      );
      if (!placeIds.every((id) => known.some((row) => row.place_id === id))) throw new InputError("One of those places is no longer on Want to go.");
      const id = randomUUID();
      const now = new Date();
      const closesAt = new Date(now.getTime() + (input.hours as number) * 3600 * 1000).toISOString();
      await db.query("INSERT INTO polls (id, group_id, member_id, question, created_at, closes_at) VALUES ($1, $2, $3, $4, $5, $6)", [
        id,
        groupId,
        memberId,
        question,
        now.toISOString(),
        closesAt,
      ]);
      for (const [position, placeId] of placeIds.entries()) {
        await db.query("INSERT INTO poll_options (poll_id, place_id, position) VALUES ($1, $2, $3)", [id, placeId, position]);
      }
      return (await this.listPolls(groupId)).find((poll) => poll.id === id)!;
    },

    /** Records a friend's choice in an open vote, replacing their earlier one; null takes it back. False for a vote not in the group. */
    async votePoll(groupId: string, memberId: string, pollId: string, placeId: unknown): Promise<boolean> {
      await ready();
      const poll = await first<{ closes_at: string; ended_at: string | null }>("SELECT closes_at, ended_at FROM polls WHERE id = $1 AND group_id = $2", [pollId, groupId]);
      if (!poll) return false;
      if (pollClosed({ closesAt: poll.closes_at, endedAt: poll.ended_at ?? undefined })) throw new InputError("This vote has ended.");
      if (placeId === null) {
        await db.query("DELETE FROM poll_votes WHERE poll_id = $1 AND member_id = $2", [pollId, memberId]);
        return true;
      }
      if (!(await first("SELECT 1 FROM poll_options WHERE poll_id = $1 AND place_id = $2", [pollId, placeId]))) {
        throw new InputError("Pick one of the places in the vote.");
      }
      await db.query(
        `INSERT INTO poll_votes (poll_id, member_id, place_id, voted_at) VALUES ($1, $2, $3, $4)
         ON CONFLICT (poll_id, member_id) DO UPDATE SET place_id = EXCLUDED.place_id, voted_at = EXCLUDED.voted_at`,
        [pollId, memberId, placeId, new Date().toISOString()],
      );
      return true;
    },

    /** Ends a vote early, if this member started it. Returns false otherwise. */
    async endPoll(groupId: string, memberId: string, pollId: string): Promise<boolean> {
      await ready();
      const ended = await db.query(
        "UPDATE polls SET ended_at = $1 WHERE id = $2 AND group_id = $3 AND member_id = $4 AND ended_at IS NULL RETURNING id",
        [new Date().toISOString(), pollId, groupId, memberId],
      );
      return ended.length > 0;
    },

    /** The group's lists, oldest first, each with the places on it. */
    async listPlaceLists(groupId: string): Promise<PlaceList[]> {
      await ready();
      const lists = await db.query<{ id: string; name: string; created_at: string }>(
        "SELECT id, name, created_at FROM place_lists WHERE group_id = $1 ORDER BY created_at",
        [groupId],
      );
      const items = await db.query<{ list_id: string; place_id: string }>(
        `SELECT i.list_id, i.place_id FROM place_list_items i JOIN place_lists l ON l.id = i.list_id
         WHERE l.group_id = $1 ORDER BY i.added_at`,
        [groupId],
      );
      return lists.map((list) => ({
        id: list.id,
        name: list.name,
        createdAt: list.created_at,
        placeIds: items.filter((item) => item.list_id === list.id).map((item) => item.place_id),
      }));
    },

    /** Starts a list; two lists in a group cannot share a name. */
    async createPlaceList(groupId: string, name: unknown): Promise<PlaceList> {
      await ready();
      const clean = await freeListName(groupId, name);
      const list = { id: randomUUID(), name: clean, createdAt: new Date().toISOString(), placeIds: [] };
      await db.query("INSERT INTO place_lists (id, group_id, name, created_at) VALUES ($1, $2, $3, $4)", [list.id, groupId, list.name, list.createdAt]);
      return list;
    },

    /** Renames one of the group's lists. Returns false for a list the group does not have. */
    async renamePlaceList(groupId: string, listId: string, name: unknown): Promise<boolean> {
      await ready();
      if (!(await first("SELECT 1 FROM place_lists WHERE id = $1 AND group_id = $2", [listId, groupId]))) return false;
      await db.query("UPDATE place_lists SET name = $1 WHERE id = $2", [await freeListName(groupId, name, listId), listId]);
      return true;
    },

    /** Deletes one of the group's lists; its places stay on Want to go. */
    async deletePlaceList(groupId: string, listId: string): Promise<void> {
      await ready();
      if (!(await first("SELECT 1 FROM place_lists WHERE id = $1 AND group_id = $2", [listId, groupId]))) return;
      await db.query("DELETE FROM place_list_items WHERE list_id = $1", [listId]);
      await db.query("DELETE FROM place_lists WHERE id = $1", [listId]);
    },

    /** Makes one of the group's lists hold exactly these places, all known to the group. Returns false for a list the group does not have. */
    async setListPlaces(groupId: string, listId: string, placeIds: unknown): Promise<boolean> {
      await ready();
      if (!Array.isArray(placeIds) || !placeIds.every((id) => typeof id === "string")) throw new InputError("The places could not be read.");
      if (!(await first("SELECT 1 FROM place_lists WHERE id = $1 AND group_id = $2", [listId, groupId]))) return false;
      const known = await db.query<{ place_id: string }>(
        `SELECT place_id FROM entries WHERE group_id = $1
         UNION SELECT s.place_id FROM saved_places s JOIN members m ON m.id = s.member_id WHERE m.group_id = $1`,
        [groupId],
      );
      const knownIds = new Set(known.map((row) => row.place_id));
      if (!placeIds.every((id) => knownIds.has(id))) throw new InputError("One of those places was taken off Want to go. Reload and try again.");
      const now = new Date().toISOString();
      const current = await db.query<{ place_id: string }>("SELECT place_id FROM place_list_items WHERE list_id = $1", [listId]);
      for (const { place_id: placeId } of current) {
        if (!placeIds.includes(placeId)) await db.query("DELETE FROM place_list_items WHERE list_id = $1 AND place_id = $2", [listId, placeId]);
      }
      for (const placeId of new Set(placeIds)) {
        await db.query(
          "INSERT INTO place_list_items (list_id, place_id, added_at) VALUES ($1, $2, $3) ON CONFLICT (list_id, place_id) DO NOTHING",
          [listId, placeId, now],
        );
      }
      return true;
    },

    /** Puts a place the group knows on exactly these of the group's lists. Returns false for a place the group does not know. */
    async setPlaceLists(groupId: string, placeId: string, listIds: unknown): Promise<boolean> {
      await ready();
      if (!Array.isArray(listIds) || !listIds.every((id) => typeof id === "string")) throw new InputError("The lists could not be read.");
      const known = await first(
        `SELECT 1 FROM entries WHERE group_id = $1 AND place_id = $2
         UNION SELECT 1 FROM saved_places s JOIN members m ON m.id = s.member_id WHERE m.group_id = $1 AND s.place_id = $2`,
        [groupId, placeId],
      );
      if (!known) return false;
      const groupLists = (await db.query<{ id: string }>("SELECT id FROM place_lists WHERE group_id = $1", [groupId])).map((row) => row.id);
      if (!listIds.every((id) => groupLists.includes(id))) throw new InputError("That list was deleted. Reload and try again.");
      const now = new Date().toISOString();
      for (const listId of groupLists) {
        if (listIds.includes(listId)) {
          await db.query(
            "INSERT INTO place_list_items (list_id, place_id, added_at) VALUES ($1, $2, $3) ON CONFLICT (list_id, place_id) DO NOTHING",
            [listId, placeId, now],
          );
        } else {
          await db.query("DELETE FROM place_list_items WHERE list_id = $1 AND place_id = $2", [listId, placeId]);
        }
      }
      return true;
    },

    /** Adds a place to the member's want-to-go list. Returns false for a place the group has never rated. */
    async savePlaceFor(groupId: string, memberId: string, placeId: string): Promise<boolean> {
      await ready();
      // A place the group knows: someone rated it, or someone already wants to go ("me too").
      const known = await first(
        `SELECT 1 FROM entries WHERE group_id = $1 AND place_id = $2
         UNION SELECT 1 FROM saved_places s JOIN members m ON m.id = s.member_id WHERE m.group_id = $1 AND s.place_id = $2`,
        [groupId, placeId],
      );
      if (!known) return false;
      await db.query(
        "INSERT INTO saved_places (member_id, place_id, created_at) VALUES ($1, $2, $3) ON CONFLICT (member_id, place_id) DO NOTHING",
        [memberId, placeId, new Date().toISOString()],
      );
      return true;
    },

    async unsavePlaceFor(memberId: string, placeId: string): Promise<void> {
      await ready();
      await db.query("DELETE FROM saved_places WHERE member_id = $1 AND place_id = $2", [memberId, placeId]);
    },

    /**
     * Adds a friend's reaction to a rating in their group; adding the same one again changes nothing.
     * Returns "added", "already" when it was there before (so nobody is notified twice), or false when the
     * rating is not in the group. You cannot react to your own rating.
     */
    async react(groupId: string, memberId: string, entryId: string, reaction: unknown): Promise<"added" | "already" | false> {
      await ready();
      if (!isReactionId(reaction)) throw new InputError("Pick a reaction from the list.");
      const entry = await first<{ member_id: string }>("SELECT member_id FROM entries WHERE id = $1 AND group_id = $2", [entryId, groupId]);
      if (!entry) return false;
      if (entry.member_id === memberId) throw new InputError("You can't react to your own rating.");
      const inserted = await db.query(
        `INSERT INTO reactions (entry_id, member_id, reaction, created_at) VALUES ($1, $2, $3, $4)
         ON CONFLICT (entry_id, member_id, reaction) DO NOTHING RETURNING entry_id`,
        [entryId, memberId, reaction, new Date().toISOString()],
      );
      return inserted.length > 0 ? "added" : "already";
    },

    async notificationSettings(userId: string): Promise<NotificationSettings> {
      await ready();
      const row = await first<{ notify_new_reviews: boolean; notify_reactions: boolean }>(
        "SELECT notify_new_reviews, notify_reactions FROM users WHERE id = $1",
        [userId],
      );
      return { newReviews: row?.notify_new_reviews ?? true, reactions: row?.notify_reactions ?? true };
    },

    async saveNotificationSettings(userId: string, settings: { newReviews: unknown; reactions: unknown }): Promise<NotificationSettings> {
      await ready();
      if (typeof settings.newReviews !== "boolean" || typeof settings.reactions !== "boolean") {
        throw new InputError("Choose on or off for each kind of notification.");
      }
      await db.query("UPDATE users SET notify_new_reviews = $1, notify_reactions = $2 WHERE id = $3", [
        settings.newReviews,
        settings.reactions,
        userId,
      ]);
      return { newReviews: settings.newReviews, reactions: settings.reactions };
    },

    /** Turns notifications on for a device. A device that someone else used before now belongs to this account. */
    async addPushSubscription(userId: string, subscription: unknown): Promise<void> {
      await ready();
      const { endpoint, keys } = (subscription ?? {}) as Partial<PushSubscriptionInput>;
      if (typeof endpoint !== "string" || !endpoint.startsWith("https://") || endpoint.length > 1000) {
        throw new InputError("This device's notification address could not be read.");
      }
      if (typeof keys?.p256dh !== "string" || typeof keys.auth !== "string" || keys.p256dh.length > 200 || keys.auth.length > 200) {
        throw new InputError("This device's notification keys could not be read.");
      }
      await db.query(
        `INSERT INTO push_subscriptions (endpoint, user_id, p256dh, auth, created_at) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (endpoint) DO UPDATE SET user_id = EXCLUDED.user_id, p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth`,
        [endpoint, userId, keys.p256dh, keys.auth, new Date().toISOString()],
      );
    },

    /** Turns notifications off for one of the account's devices. */
    async removePushSubscription(userId: string, endpoint: string): Promise<void> {
      await ready();
      await db.query("DELETE FROM push_subscriptions WHERE endpoint = $1 AND user_id = $2", [endpoint, userId]);
    },

    /** Forgets devices the push service says no longer exist. */
    async forgetPushSubscriptions(endpoints: string[]): Promise<void> {
      await ready();
      for (const endpoint of endpoints) await db.query("DELETE FROM push_subscriptions WHERE endpoint = $1", [endpoint]);
    },

    /** The devices to tell about a new rating: everyone else still in the group who wants new reviews. */
    async devicesForNewRating(groupId: string, authorMemberId: string): Promise<PushSubscriptionInput[]> {
      await ready();
      const rows = await db.query<{ endpoint: string; p256dh: string; auth: string }>(
        `SELECT DISTINCT p.endpoint, p.p256dh, p.auth FROM members m
         JOIN users u ON u.id = m.user_id JOIN push_subscriptions p ON p.user_id = u.id
         WHERE m.group_id = $1 AND m.left_at IS NULL AND m.id <> $2 AND u.notify_new_reviews
           AND u.id <> COALESCE((SELECT user_id FROM members WHERE id = $2), '')`,
        [groupId, authorMemberId],
      );
      return rows.map(toSubscription);
    },

    /** The devices to tell about a reaction: the rating's author, if still in the group and wanting reactions. */
    async devicesForReaction(entryId: string): Promise<PushSubscriptionInput[]> {
      await ready();
      const rows = await db.query<{ endpoint: string; p256dh: string; auth: string }>(
        `SELECT p.endpoint, p.p256dh, p.auth FROM entries e
         JOIN members m ON m.id = e.member_id JOIN users u ON u.id = m.user_id JOIN push_subscriptions p ON p.user_id = u.id
         WHERE e.id = $1 AND m.left_at IS NULL AND u.notify_reactions`,
        [entryId],
      );
      return rows.map(toSubscription);
    },

    async unreact(memberId: string, entryId: string, reaction: string): Promise<void> {
      await ready();
      await db.query("DELETE FROM reactions WHERE entry_id = $1 AND member_id = $2 AND reaction = $3", [entryId, memberId, reaction]);
    },

    /** Records that the member just opened Activity, so what came before is no longer new. Returns that time. */
    async markActivitySeen(memberId: string): Promise<string> {
      await ready();
      const seenAt = new Date().toISOString();
      await db.query("UPDATE members SET activity_seen_at = $1 WHERE id = $2", [seenAt, memberId]);
      return seenAt;
    },

    /** Everyone's want-to-go places in the group, newest first, so friends can see who wants to go where. */
    listSaved,

    /**
     * Adds any place to the member's want-to-go list, rated by the group or not, with its kind. Saving a place
     * again keeps it once. Returns the saved item.
     */
    async wantToGo(groupId: string, memberId: string, input: { place?: unknown; kind?: unknown }): Promise<SavedPlace> {
      await ready();
      if (typeof input.place !== "object" || input.place === null) throw new InputError("Choose a place first.");
      const kind = optionalKind(input.kind);
      const placeId = await savePlace(input.place as PlaceInput);
      if (kind) await db.query("UPDATE places SET kind = $1 WHERE id = $2", [kind, placeId]);
      await db.query(
        "INSERT INTO saved_places (member_id, place_id, created_at) VALUES ($1, $2, $3) ON CONFLICT (member_id, place_id) DO NOTHING",
        [memberId, placeId, new Date().toISOString()],
      );
      return (await listSaved(groupId)).find((item) => item.placeId === placeId && item.memberId === memberId)!;
    },

    /**
     * Sets the photos a member added to a place on their want-to-go list: the ones kept (by address, in that order),
     * then the new files. Returns the saved item and the files no longer used, for storage to remove; undefined when
     * the place is not on their list.
     */
    async setSavedPhotos(
      groupId: string,
      memberId: string,
      placeId: string,
      keepUrls: unknown,
      newPhotoFiles: string[],
    ): Promise<{ saved: SavedPlace; removedPhotoFiles: string[] } | undefined> {
      await ready();
      if (!Array.isArray(keepUrls)) throw new InputError("The photos could not be read.");
      const isSaved = await first("SELECT 1 FROM saved_places WHERE member_id = $1 AND place_id = $2", [memberId, placeId]);
      if (!isSaved) return undefined;
      const rows = await db.query<{ photo_file: string }>(
        "SELECT photo_file FROM saved_place_photos WHERE member_id = $1 AND place_id = $2 ORDER BY position",
        [memberId, placeId],
      );
      const current = rows.map((row) => row.photo_file);
      const kept = keepUrls
        .map((url) => current.find((photoFile) => photoUrlFor(photoFile) === url))
        .filter((photoFile): photoFile is string => photoFile !== undefined);
      const photoFiles = [...new Set(kept), ...newPhotoFiles];
      if (photoFiles.length > MAX_PHOTOS) throw new InputError(`Add at most ${MAX_PHOTOS} photos.`);
      await db.query("DELETE FROM saved_place_photos WHERE member_id = $1 AND place_id = $2", [memberId, placeId]);
      for (const [position, photoFile] of photoFiles.entries()) {
        await db.query("INSERT INTO saved_place_photos (member_id, place_id, position, photo_file) VALUES ($1, $2, $3, $4)", [
          memberId,
          placeId,
          position,
          photoFile,
        ]);
      }
      const saved = (await listSaved(groupId)).find((item) => item.placeId === placeId && item.memberId === memberId)!;
      return { saved, removedPhotoFiles: current.filter((photoFile) => !kept.includes(photoFile)) };
    },

    /**
     * Changes the score, note, price and go-again answer of an entry, if it belongs to this member.
     * Its place, photo and time stay; a price or answer left out is cleared. Dishes, when given, replace the old
     * ones; left out, they stay (a page loaded before dishes existed does not erase them).
     * Returns the changed entry, or undefined when it is not theirs.
     */
    async updateEntry(
      entryId: string,
      memberId: string,
      changes: { rating: unknown; note: unknown; price?: unknown; priceAmount?: unknown; wouldReturn?: unknown; dishes?: unknown },
    ): Promise<Entry | undefined> {
      await ready();
      const rating = ratingFrom(changes.rating);
      const { price, priceAmount } = priceFrom(changes.price, changes.priceAmount);
      const wouldReturn = optionalYesNo(changes.wouldReturn);
      const dishes = changes.dishes === undefined ? undefined : dishesFrom(changes.dishes);
      const row = await first<{ group_id: string }>("SELECT group_id FROM entries WHERE id = $1 AND member_id = $2", [entryId, memberId]);
      if (!row) return undefined;
      await db.query("UPDATE entries SET rating = $1, note = $2, edited_at = $3, price = $4, would_return = $5, price_amount = $6 WHERE id = $7", [
        rating,
        optionalText(changes.note, MAX_NOTE_LENGTH) ?? null,
        new Date().toISOString(),
        price,
        wouldReturn,
        priceAmount,
        entryId,
      ]);
      if (dishes) await saveDishes(entryId, dishes);
      return (await listEntries(row.group_id)).find((entry) => entry.id === entryId);
    },

    /**
     * Sets an entry's photos, if it belongs to this member: the ones kept (by address, in that order), then the new
     * files. Returns the changed entry and the files no longer used, for storage to remove; undefined when not theirs.
     */
    async setPhotos(
      entryId: string,
      memberId: string,
      keepUrls: unknown,
      newPhotoFiles: string[],
    ): Promise<{ entry: Entry; removedPhotoFiles: string[] } | undefined> {
      await ready();
      if (!Array.isArray(keepUrls)) throw new InputError("The photos could not be read.");
      const row = await first<{ group_id: string }>("SELECT group_id FROM entries WHERE id = $1 AND member_id = $2", [entryId, memberId]);
      if (!row) return undefined;
      const current = await photoFilesOf(entryId);
      const kept = keepUrls
        .map((url) => current.find((photoFile) => photoUrlFor(photoFile) === url))
        .filter((photoFile): photoFile is string => photoFile !== undefined);
      await savePhotoFiles(entryId, [...kept, ...newPhotoFiles]);
      const entry = (await listEntries(row.group_id)).find((candidate) => candidate.id === entryId)!;
      return { entry, removedPhotoFiles: current.filter((photoFile) => !kept.includes(photoFile)) };
    },

    /** Deletes the entry if it belongs to this member. Returns its photo files, for storage to remove. */
    async deleteEntry(entryId: string, memberId: string): Promise<{ deleted: boolean; photoFiles?: string[] }> {
      await ready();
      const row = await first("SELECT 1 FROM entries WHERE id = $1 AND member_id = $2", [entryId, memberId]);
      if (!row) return { deleted: false };
      const photoFiles = await photoFilesOf(entryId);
      await db.query("DELETE FROM dishes WHERE entry_id = $1", [entryId]);
      await db.query("DELETE FROM entry_photos WHERE entry_id = $1", [entryId]);
      await db.query("DELETE FROM reactions WHERE entry_id = $1", [entryId]);
      await db.query("DELETE FROM entries WHERE id = $1", [entryId]);
      return { deleted: true, photoFiles };
    },

    /** How many tries were made with this key since the given time. */
    async countTries(key: string, since: Date): Promise<number> {
      await ready();
      const row = await first<{ count: string | number }>("SELECT count(*) AS count FROM tries WHERE key_hash = $1 AND tried_at > $2", [
        hashKey(key),
        since.toISOString(),
      ]);
      return Number(row?.count ?? 0);
    },

    /** Records one try with this key, and forgets tries old enough that no limit looks at them any more. */
    async recordTry(key: string, at = new Date()): Promise<void> {
      await ready();
      await db.query("INSERT INTO tries (key_hash, tried_at) VALUES ($1, $2)", [hashKey(key), at.toISOString()]);
      await db.query("DELETE FROM tries WHERE tried_at < $1", [new Date(at.getTime() - FORGET_TRIES_AFTER_MILLISECONDS).toISOString()]);
    },

    /** Replaces every known place with these, as after downloading a newer release of the outside data. */
    async replaceKnownPlaces(places: KnownPlaceInput[]): Promise<number> {
      await ready();
      await db.query("DELETE FROM known_places", []);
      for (let start = 0; start < places.length; start += KNOWN_PLACE_BATCH) {
        const batch = places.slice(start, start + KNOWN_PLACE_BATCH);
        const values: unknown[] = [];
        const rows = batch.map((place, index) => {
          const name = place.name.trim();
          values.push(
            place.id,
            name,
            place.address || null,
            place.city || null,
            place.lat,
            place.lon,
            kindForCategory(place.category) ?? null,
            cuisineForCategory(place.category) ?? null,
            matchingText(name),
            matchingText([name, place.city, place.address].filter(Boolean).join(" ")),
            optionalWebsite(place.website) ?? null,
          );
          const first = index * KNOWN_PLACE_COLUMNS;
          return `(${Array.from({ length: KNOWN_PLACE_COLUMNS }, (_, offset) => `$${first + offset + 1}`).join(", ")})`;
        });
        await db.query(
          `INSERT INTO known_places (id, name, address, city, lat, lon, kind, cuisine, name_text, search_text, website) VALUES ${rows.join(", ")}
           ON CONFLICT (id) DO NOTHING`,
          values,
        );
      }
      const row = await first<{ count: string | number }>("SELECT count(*) AS count FROM known_places", []);
      return Number(row?.count ?? 0);
    },

    /**
     * Gives places saved before websites were kept the website of the known place with the same name at the same
     * spot. Returns how many got one.
     */
    async fillMissingWebsites(): Promise<number> {
      await ready();
      const places = await db.query<{ id: string; osm_key: string | null; name: string; lat: number; lon: number }>(
        "SELECT id, osm_key, name, lat, lon FROM places WHERE website IS NULL AND lat IS NOT NULL AND lon IS NOT NULL",
        [],
      );
      let filled = 0;
      for (const place of places) {
        const knownId = place.osm_key?.startsWith("ov:") ? place.osm_key.slice(3) : null;
        const known = await first<{ website: string }>(
          `SELECT website FROM known_places WHERE website IS NOT NULL AND (id = $1 OR (
             name_text = $2 AND abs(lat - $3) < ${SAME_SPOT_DEGREES} AND abs(lon - $4) < ${SAME_SPOT_DEGREES / LONGITUDE_SCALE}
           )) LIMIT 1`,
          [knownId, matchingText(place.name), place.lat, place.lon],
        );
        if (!known) continue;
        await db.query("UPDATE places SET website = $1 WHERE id = $2", [known.website, place.id]);
        filled += 1;
      }
      return filled;
    },

    /**
     * Known places matching every word of the query in their name, city or address, with at least one in the name.
     * A name that is the query, then one that starts with it, comes first; then the nearest to `near`.
     */
    async searchKnownPlaces(query: string, near?: { lat: number; lon: number }): Promise<PlaceInput[]> {
      await ready();
      const words = matchingText(query).split(" ").filter(Boolean).slice(0, 6);
      if (words.length === 0) return [];
      const params: unknown[] = [words.join(" ")];
      // Without a location, places come in name order after the best matches.
      let distance = "";
      if (near) {
        params.push(near.lat, near.lon);
        distance = `power(lat - $2, 2) + power((lon - $3) * ${LONGITUDE_SCALE}, 2), `;
      }
      const wordParams = words.map((word) => {
        params.push(`%${word}%`);
        return `$${params.length}`;
      });
      const wordChecks = wordParams.map((param) => `search_text LIKE ${param}`);
      const nameChecks = wordParams.map((param) => `name_text LIKE ${param}`);
      const rows = await db.query<{
        id: string;
        name: string;
        address: string | null;
        city: string | null;
        lat: number;
        lon: number;
        kind: PlaceKind | null;
        cuisine: CuisineId | null;
        website: string | null;
      }>(
        `SELECT id, name, address, city, lat, lon, kind, cuisine, website FROM known_places
         WHERE ${wordChecks.join(" AND ")} AND (${nameChecks.join(" OR ")})
         ORDER BY (name_text = $1) DESC, (name_text LIKE $1 || '%') DESC, ${distance}name
         LIMIT ${KNOWN_PLACE_RESULTS}`,
        params,
      );
      return rows.map((row) => ({
        osmKey: `ov:${row.id}`,
        name: row.name,
        address: row.address ?? undefined,
        city: row.city ?? undefined,
        lat: row.lat,
        lon: row.lon,
        ...(row.kind ? { kind: row.kind } : {}),
        ...(row.cuisine ? { cuisine: row.cuisine } : {}),
        ...(row.website ? { website: row.website } : {}),
      }));
    },

    /** The group's home-cooked dishes, newest first, each with its photos and who cooked it. */
    listCookedDishes,

    /** Shares a dish someone cooked; it needs a name, a verdict, its time and difficulty, and at least one photo. */
    async addCookedDish(input: {
      groupId: string;
      memberId: string;
      name: unknown;
      verdict: unknown;
      note?: unknown;
      minutes: unknown;
      difficulty: unknown;
      cuisine?: unknown;
      /** The friend's dish this is a version of. */
      basedOn?: unknown;
      photoFiles: string[];
    }): Promise<CookedDish> {
      await ready();
      const name = cleanText(input.name, MAX_DISH_NAME, "the dish's name");
      const verdict = verdictFrom(input.verdict);
      const minutes = cookingMinutesFrom(input.minutes);
      const difficulty = difficultyFrom(input.difficulty);
      const cuisine = optionalCuisine(input.cuisine) ?? null;
      if (input.photoFiles.length === 0) throw new InputError("Add at least one photo of the dish.");
      let basedOn: string | null = null;
      if (input.basedOn !== undefined && input.basedOn !== null) {
        const original = await first<{ id: string }>("SELECT id FROM cooked_dishes WHERE id = $1 AND group_id = $2", [String(input.basedOn), input.groupId]);
        if (!original) throw new InputError("The dish you made your version of was deleted.");
        basedOn = original.id;
      }
      const id = randomUUID();
      await db.query(
        `INSERT INTO cooked_dishes (id, group_id, member_id, created_at, name, verdict, note, minutes, difficulty, cuisine, based_on)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
        [
          id,
          input.groupId,
          input.memberId,
          new Date().toISOString(),
          name,
          verdict,
          optionalText(input.note, MAX_NOTE_LENGTH) ?? null,
          minutes,
          difficulty,
          cuisine,
          basedOn,
        ],
      );
      for (const [position, photoFile] of input.photoFiles.entries()) {
        await db.query("INSERT INTO cooked_dish_photos (dish_id, position, photo_file) VALUES ($1, $2, $3)", [id, position, photoFile]);
      }
      return (await listCookedDishes(input.groupId)).find((dish) => dish.id === id)!;
    },

    /** Adds a friend's reaction to a dish in their group, the way `react` does for a rating. */
    async reactToDish(groupId: string, memberId: string, dishId: string, reaction: unknown): Promise<"added" | "already" | false> {
      await ready();
      if (!isReactionId(reaction)) throw new InputError("Pick a reaction from the list.");
      const dish = await first<{ member_id: string }>("SELECT member_id FROM cooked_dishes WHERE id = $1 AND group_id = $2", [dishId, groupId]);
      if (!dish) return false;
      if (dish.member_id === memberId) throw new InputError("You can't react to your own dish.");
      const inserted = await db.query(
        `INSERT INTO cooked_dish_reactions (dish_id, member_id, reaction, created_at) VALUES ($1, $2, $3, $4)
         ON CONFLICT (dish_id, member_id, reaction) DO NOTHING RETURNING dish_id`,
        [dishId, memberId, reaction, new Date().toISOString()],
      );
      return inserted.length > 0 ? "added" : "already";
    },

    async unreactToDish(memberId: string, dishId: string, reaction: string): Promise<void> {
      await ready();
      await db.query("DELETE FROM cooked_dish_reactions WHERE dish_id = $1 AND member_id = $2 AND reaction = $3", [dishId, memberId, reaction]);
    },

    /** The devices to tell about a reaction to a dish: the cook's, if still in the group and wanting reactions. */
    async devicesForDishReaction(dishId: string): Promise<PushSubscriptionInput[]> {
      await ready();
      const rows = await db.query<{ endpoint: string; p256dh: string; auth: string }>(
        `SELECT p.endpoint, p.p256dh, p.auth FROM cooked_dishes d
         JOIN members m ON m.id = d.member_id JOIN users u ON u.id = m.user_id JOIN push_subscriptions p ON p.user_id = u.id
         WHERE d.id = $1 AND m.left_at IS NULL AND u.notify_reactions`,
        [dishId],
      );
      return rows.map(toSubscription);
    },

    /** Teach me: tells a friend's dish's cook you want to learn it. "added", "already", or false when the dish is not in the group. */
    async learnDish(groupId: string, memberId: string, dishId: string): Promise<"added" | "already" | false> {
      await ready();
      const dish = await first<{ member_id: string }>("SELECT member_id FROM cooked_dishes WHERE id = $1 AND group_id = $2", [dishId, groupId]);
      if (!dish) return false;
      if (dish.member_id === memberId) throw new InputError("This is your own dish.");
      const inserted = await db.query(
        "INSERT INTO cooked_dish_learners (dish_id, member_id, created_at) VALUES ($1, $2, $3) ON CONFLICT (dish_id, member_id) DO NOTHING RETURNING dish_id",
        [dishId, memberId, new Date().toISOString()],
      );
      return inserted.length > 0 ? "added" : "already";
    },

    async unlearnDish(memberId: string, dishId: string): Promise<void> {
      await ready();
      await db.query("DELETE FROM cooked_dish_learners WHERE dish_id = $1 AND member_id = $2", [dishId, memberId]);
    },

    /**
     * Saves how to make a dish, if this member cooked it; empty text takes it away. Returns the dish and whether it had
     * none before (so the friends who asked are told only once), or undefined when it is not their dish.
     */
    async setDishRecipe(groupId: string, memberId: string, dishId: string, recipe: unknown): Promise<{ dish: CookedDish; firstTime: boolean } | undefined> {
      await ready();
      const text = typeof recipe === "string" ? recipe.trim() : "";
      if (text.length > MAX_RECIPE_LENGTH) throw new InputError(`Keep it to ${MAX_RECIPE_LENGTH} characters.`);
      const row = await first<{ recipe: string | null }>("SELECT recipe FROM cooked_dishes WHERE id = $1 AND group_id = $2 AND member_id = $3", [
        dishId,
        groupId,
        memberId,
      ]);
      if (!row) return undefined;
      await db.query("UPDATE cooked_dishes SET recipe = $1, recipe_at = $2 WHERE id = $3", [text || null, text ? new Date().toISOString() : null, dishId]);
      const dish = (await listCookedDishes(groupId)).find((candidate) => candidate.id === dishId)!;
      return { dish, firstTime: !row.recipe && Boolean(text) };
    },

    /** The devices of the friends who asked to learn a dish, still in the group and wanting replies to what they do. */
    async devicesForDishLearners(dishId: string): Promise<PushSubscriptionInput[]> {
      await ready();
      const rows = await db.query<{ endpoint: string; p256dh: string; auth: string }>(
        `SELECT DISTINCT p.endpoint, p.p256dh, p.auth FROM cooked_dish_learners l
         JOIN members m ON m.id = l.member_id JOIN users u ON u.id = m.user_id JOIN push_subscriptions p ON p.user_id = u.id
         WHERE l.dish_id = $1 AND m.left_at IS NULL AND u.notify_reactions`,
        [dishId],
      );
      return rows.map(toSubscription);
    },

    /** Deletes the dish if this member shared it. Returns its photo files, for storage to remove. */
    async deleteCookedDish(dishId: string, memberId: string): Promise<{ deleted: boolean; photoFiles?: string[] }> {
      await ready();
      const row = await first("SELECT 1 FROM cooked_dishes WHERE id = $1 AND member_id = $2", [dishId, memberId]);
      if (!row) return { deleted: false };
      const photos = await db.query<{ photo_file: string }>("SELECT photo_file FROM cooked_dish_photos WHERE dish_id = $1", [dishId]);
      await db.query("DELETE FROM cooked_dish_photos WHERE dish_id = $1", [dishId]);
      await db.query("DELETE FROM cooked_dish_reactions WHERE dish_id = $1", [dishId]);
      await db.query("DELETE FROM cooked_dish_learners WHERE dish_id = $1", [dishId]);
      await db.query("DELETE FROM cooked_dishes WHERE id = $1", [dishId]);
      return { deleted: true, photoFiles: photos.map((photo) => photo.photo_file) };
    },

    /** A tiny query, so the hosted database counts as in use. */
    async touch(): Promise<number> {
      await ready();
      const row = await first<{ count: string | number }>("SELECT count(*) AS count FROM groups", []);
      return Number(row?.count ?? 0);
    },
  };
}

export type Repository = ReturnType<typeof createRepository>;
