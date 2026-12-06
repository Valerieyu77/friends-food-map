import type { CookedDish } from "../../shared/cookedDishes.js";
import type { CuisineId } from "../../shared/cuisines.js";
import type { PlaceKind } from "../../shared/placeKinds.js";
import { priceLevelFor } from "../../shared/prices.js";
import { questionFor } from "../../shared/polls.js";
import type { Poll } from "../../shared/polls.js";
import type { ReactionId } from "../../shared/reactions.js";
import type { Account, Entry, GroupMember, Member, Place, PlaceList, SavedPlace, Session } from "../../shared/types.js";

/** Everything the sample group holds; made fresh each time someone opens it, so nothing carries over. */
export interface SampleState {
  account: Account;
  session: Session;
  entries: Entry[];
  dishes: CookedDish[];
  saved: SavedPlace[];
  polls: Poll[];
  lists: PlaceList[];
}

export const SAMPLE_GROUP_ID = "sample-group";
export const GUEST_ID = "sample-guest";

const GUEST: Member = { id: GUEST_ID, name: "Guest", avatar: "sticker:penguin" };
const ANN: Member = { id: "sample-ann", name: "Ann", avatar: "sticker:fox" };
const BEN: Member = { id: "sample-ben", name: "Ben", avatar: "sticker:panda" };
const CATHY: Member = { id: "sample-cathy", name: "Cathy", avatar: "sticker:koala" };
const DEV: Member = { id: "sample-dev", name: "Dev", avatar: "sticker:tiger_face" };

function place(id: string, name: string, address: string, city: string, lat: number, lon: number, cuisine: CuisineId, kind: PlaceKind = "restaurant"): Place {
  return { id: `sample-${id}`, name, address, city, lat, lon, cuisine, kind };
}

// Real places in Champaign-Urbana and Chicago; every score, note and dish about them is made up.
const PLACES = {
  maize: place("maize", "Maize Mexican Grill", "60 E Green St", "Champaign", 40.1104, -88.2387, "mexican"),
  sakanaya: place("sakanaya", "Sakanaya", "403 E Green St", "Champaign", 40.1102, -88.2329, "japanese"),
  bigGrove: place("big-grove", "Big Grove Tavern", "1 E Main St", "Champaign", 40.1172, -88.2433, "american"),
  blackDog: place("black-dog", "Black Dog Smoke & Ale House", "201 N Broadway Ave", "Urbana", 40.1131, -88.2079, "american"),
  goldenHarbor: place("golden-harbor", "Golden Harbor", "505 S Neil St", "Champaign", 40.1108, -88.244, "chinese"),
  pekara: place("pekara", "Pekara Bakery", "116 N Neil St", "Champaign", 40.1171, -88.2437, "cafe", "cafe"),
  kopi: place("kopi", "Kopi Cafe", "109 E Green St", "Champaign", 40.1103, -88.2375, "cafe", "cafe"),
  paradiso: place("paradiso", "Cafe Paradiso", "801 S Lincoln Ave", "Urbana", 40.1046, -88.2196, "cafe", "cafe"),
  auCheval: place("au-cheval", "Au Cheval", "800 W Randolph St", "Chicago", 41.8846, -87.6476, "american"),
  kasama: place("kasama", "Kasama", "1001 N Winchester Ave", "Chicago", 41.8995, -87.6758, "southeast-asian"),
  malnatis: place("malnatis", "Lou Malnati's Pizzeria", "439 N Wells St", "Chicago", 41.8902, -87.6339, "italian"),
  ramenSan: place("ramen-san", "Ramen-san", "59 W Hubbard St", "Chicago", 41.8899, -87.6301, "japanese"),
  girlGoat: place("girl-goat", "Girl & the Goat", "809 W Randolph St", "Chicago", 41.8841, -87.6479, "american"),
  portillos: place("portillos", "Portillo's", "100 W Ontario St", "Chicago", 41.8933, -87.6316, "american", "quick-bite"),
  pequods: place("pequods", "Pequod's Pizza", "2207 N Clybourn Ave", "Chicago", 41.922, -87.6645, "italian"),
  mrBeef: place("mr-beef", "Mr. Beef", "666 N Orleans St", "Chicago", 41.8939, -87.6366, "american", "quick-bite"),
  sweetMandy: place("sweet-mandy", "Sweet Mandy B's", "1208 W Webster Ave", "Chicago", 41.9216, -87.6587, "cafe", "dessert"),
} as const;

type PlaceName = keyof typeof PLACES;

/**
 * A free Unsplash food photo, by its Unsplash id, served from the app itself (public/sample-photos)
 * so it shows even where Unsplash's own site does not load.
 */
function unsplash(id: string): string {
  return `/sample-photos/${id}.jpg`;
}

// Free Unsplash food photos standing in for friends' own; none was taken at these places.
const PLACE_PHOTOS: Record<PlaceName, string[]> = {
  maize: ["1599974579688-8dbdd335c77f", "1565299585323-38d6b0865b47"],
  sakanaya: ["1579584425555-c3ce17fd4351", "1553621042-f6e147245754", "1579871494447-9811cf80d66c"],
  bigGrove: ["1561758033-d89a9ad46330", "1551782450-a2132b4ba21d", "1594212699903-ec8a3eca50f5"],
  blackDog: ["1623174025518-b49000fb653d", "1529193591184-b1d58069ecdd", "1785302733826-820398044351"],
  goldenHarbor: ["1571642704982-a7ee39dff84c", "1496116218417-1a781b1c416c"],
  pekara: ["1623334044303-241021148842", "1691480162735-9b91238080f6"],
  kopi: ["1541167760496-1628856ab772"],
  paradiso: ["1637419226404-aab6130b2a61"],
  auCheval: ["1572802419224-296b0aeee0d9", "1607013251379-e6eecfffe234"],
  kasama: ["1609183480237-ccbb2d7c5772", "1537495988501-f9cd94a78f3e"],
  malnatis: ["1769458313988-2cd932ab2777", "1595060094020-734d7fb273ca"],
  ramenSan: ["1623341214825-9f4f963727da"],
  girlGoat: ["1769254870299-338bfd99aabd"],
  portillos: ["1699728088600-6d684acbeada", "1638368593249-7cadb261e8b3"],
  pequods: ["1604382355076-af4b0eb60143"],
  mrBeef: ["1702119614788-bae35a7be313"],
  sweetMandy: ["1563729784474-d77dbb933a9e"],
};

/** "Midday, so many days ago", for a sample group that always looks recent. */
function daysAgo(now: number, days: number, hours = 0): string {
  return new Date(now - days * 24 * 60 * 60 * 1000 - hours * 60 * 60 * 1000).toISOString();
}

/** Builds a fresh sample group as of `now`. */
export function makeSampleState(now = Date.now()): SampleState {
  // Each place's photos in turn, so two friends at the same place show different pictures.
  const photosUsed = new Map<PlaceName, number>();
  function nextPhoto(where: PlaceName): string {
    const photos = PLACE_PHOTOS[where];
    const used = photosUsed.get(where) ?? 0;
    photosUsed.set(where, used + 1);
    return unsplash(photos[used % photos.length]);
  }

  let entryNumber = 0;
  function rate(
    member: Member,
    where: PlaceName,
    rating: number,
    days: number,
    extra: { note?: string; priceAmount?: number; wouldReturn?: boolean; reactions?: [Member, ReactionId][] } = {},
  ): Entry {
    entryNumber += 1;
    const createdAt = daysAgo(now, days, entryNumber % 5);
    return {
      id: `sample-entry-${entryNumber}`,
      createdAt,
      rating,
      note: extra.note,
      priceAmount: extra.priceAmount,
      price: extra.priceAmount === undefined ? undefined : priceLevelFor(extra.priceAmount),
      wouldReturn: extra.wouldReturn,
      dishes: [],
      photoUrls: [nextPhoto(where)],
      reactions: (extra.reactions ?? []).map(([friend, reaction], index) => ({ reaction, member: friend, createdAt: daysAgo(now, days - 0.2, -index) })),
      place: PLACES[where],
      member,
    };
  }

  // Ann's taste is close to yours, Ben's is not, so taste match and "For your taste" have something to show.
  const entries = [
    rate(DEV, "girlGoat", 9, 0.2, { note: "Get the goat empanadas. Book ahead.", priceAmount: 65, wouldReturn: true }),
    rate(CATHY, "sweetMandy", 9, 0.6, { note: "The lemon bars are dangerous.", priceAmount: 9, wouldReturn: true }),
    rate(BEN, "portillos", 8, 1, { note: "Italian beef, dipped, hot peppers.", priceAmount: 14, wouldReturn: true }),
    rate(ANN, "kasama", 10, 1.5, { note: "Worth the line. The chicken adobo is perfect.", priceAmount: 40, wouldReturn: true }),
    rate(GUEST, "blackDog", 9, 2, { note: "Brisket was smoky and tender.", priceAmount: 22, wouldReturn: true, reactions: [[ANN, "yum"], [DEV, "fire"]] }),
    rate(ANN, "blackDog", 9, 3, { note: "Burnt ends!", priceAmount: 20, wouldReturn: true }),
    rate(BEN, "blackDog", 6, 3.5, { note: "Fine, but too much sauce for me.", wouldReturn: false }),
    rate(DEV, "blackDog", 8, 4, { priceAmount: 24 }),
    rate(CATHY, "auCheval", 9, 5, { note: "The burger lives up to it.", priceAmount: 35, wouldReturn: true }),
    rate(GUEST, "auCheval", 8, 9, { priceAmount: 38, wouldReturn: true, reactions: [[CATHY, "love"]] }),
    rate(BEN, "malnatis", 9, 6, { note: "Deep dish done right. Butter crust.", priceAmount: 25, wouldReturn: true }),
    rate(DEV, "ramenSan", 7, 7, { priceAmount: 20 }),
    rate(ANN, "goldenHarbor", 9, 8, { note: "Salt and pepper squid every time.", priceAmount: 18, wouldReturn: true }),
    rate(CATHY, "goldenHarbor", 8, 8.5, { priceAmount: 16 }),
    rate(GUEST, "maize", 9, 12, { note: "Best tacos on campus.", priceAmount: 11, wouldReturn: true, reactions: [[ANN, "love"]] }),
    rate(ANN, "maize", 9, 13, { priceAmount: 12, wouldReturn: true }),
    rate(BEN, "maize", 6, 14, { note: "Too spicy for me.", priceAmount: 12 }),
    rate(GUEST, "sakanaya", 8, 16, { note: "Fresh sushi, small place.", priceAmount: 30, wouldReturn: true }),
    rate(ANN, "sakanaya", 8, 17, { priceAmount: 28 }),
    rate(BEN, "sakanaya", 5, 18, { note: "Not worth the price." }),
    rate(GUEST, "bigGrove", 7, 20, { priceAmount: 26 }),
    rate(BEN, "bigGrove", 9, 21, { note: "Great burger and fries.", priceAmount: 24, wouldReturn: true }),
    rate(DEV, "bigGrove", 8, 22, { priceAmount: 25 }),
    rate(CATHY, "paradiso", 9, 23, { note: "Cozy, good for studying.", priceAmount: 8, wouldReturn: true }),
    rate(CATHY, "kopi", 7, 24, { priceAmount: 7 }),
    rate(ANN, "pekara", 8, 26, { note: "Fresh bread in the morning.", priceAmount: 9, wouldReturn: true }),
  ].sort((first, second) => second.createdAt.localeCompare(first.createdAt));

  function dish(member: Member, id: string, name: string, photo: string, verdict: CookedDish["verdict"], days: number, extra: Partial<CookedDish> = {}): CookedDish {
    return { id: `sample-dish-${id}`, createdAt: daysAgo(now, days), name, verdict, photoUrls: [unsplash(photo)], reactions: [], learners: [], member, ...extra };
  }
  const dishes = [
    dish(ANN, "eggs", "Tomato and egg stir-fry", "1662751331020-8a30ce0c78f6", "tasty", 0.4, { cuisine: "chinese", minutes: 15, difficulty: "easy", note: "My mom's version, a little sweet." }),
    dish(CATHY, "tiramisu", "Tiramisu", "1766232333746-b0a2697d6d0d", "restaurant", 2.5, {
      cuisine: "italian",
      minutes: 40,
      difficulty: "medium",
      recipe: "Whip 3 yolks with sugar, fold in mascarpone. Dip ladyfingers in espresso, layer, chill overnight, cocoa on top.",
      recipeAt: daysAgo(now, 1.8),
      learners: [{ member: ANN, createdAt: daysAgo(now, 2.2) }],
      reactions: [{ reaction: "love", member: BEN, createdAt: daysAgo(now, 2.3) }],
    }),
    dish(GUEST, "mapo", "Mapo tofu", "1769065647078-f067eb768035", "again", 6, { cuisine: "chinese", minutes: 30, difficulty: "medium", reactions: [{ reaction: "fire", member: DEV, createdAt: daysAgo(now, 5.5) }] }),
    dish(BEN, "burgers", "Smash burgers", "1713330801172-03f8d1c0dde7", "again", 10, { cuisine: "american", minutes: 25, difficulty: "easy" }),
    dish(DEV, "kimchi-rice", "Kimchi fried rice", "1600688654899-379ec76aca42", "tasty", 14, { cuisine: "korean", minutes: 20, difficulty: "easy" }),
  ];

  // One person per place added a photo with their save, as people do with a post they saw.
  const photographed = new Set<PlaceName>();
  function save(member: Member, where: PlaceName, days: number): SavedPlace {
    const photoUrls = photographed.has(where) ? [] : [unsplash(PLACE_PHOTOS[where][0])];
    photographed.add(where);
    return { placeId: PLACES[where].id, memberId: member.id, savedAt: daysAgo(now, days), place: PLACES[where], photoUrls };
  }
  const saved = [
    save(GUEST, "kasama", 1),
    save(CATHY, "kasama", 2),
    save(GUEST, "girlGoat", 3),
    save(ANN, "pequods", 4),
    save(GUEST, "pequods", 4.5),
    save(BEN, "mrBeef", 5),
    save(GUEST, "portillos", 6),
    save(CATHY, "sweetMandy", 11),
    save(GUEST, "paradiso", 15),
  ];

  const chicagoTrip: PlaceList = {
    id: "sample-list-chicago",
    name: "Chicago trip",
    createdAt: daysAgo(now, 7),
    placeIds: ["kasama", "girlGoat", "pequods", "mrBeef", "portillos", "sweetMandy"].map((name) => PLACES[name as PlaceName].id),
  };

  const vote: Poll = {
    id: "sample-poll-weekend",
    question: questionFor("restaurant"),
    createdAt: daysAgo(now, 0, 3),
    closesAt: new Date(now + 20 * 60 * 60 * 1000).toISOString(),
    member: ANN,
    options: [PLACES.girlGoat, PLACES.pequods, PLACES.mrBeef, PLACES.kasama],
    votes: [
      { member: ANN, placeId: PLACES.kasama.id, votedAt: daysAgo(now, 0, 3) },
      { member: BEN, placeId: PLACES.pequods.id, votedAt: daysAgo(now, 0, 2) },
      { member: CATHY, placeId: PLACES.kasama.id, votedAt: daysAgo(now, 0, 1) },
    ],
  };

  const members: GroupMember[] = [ANN, BEN, CATHY, DEV, GUEST].map((member, index) => ({ ...member, joinedAt: daysAgo(now, 60 - index) }));
  return {
    account: {
      user: { id: "sample-user", name: GUEST.name, avatar: GUEST.avatar },
      groups: [{ id: SAMPLE_GROUP_ID, name: "Sample group", memberCount: members.length }],
    },
    session: {
      group: { id: SAMPLE_GROUP_ID, name: "Sample group", inviteCode: "sample" },
      member: GUEST,
      members,
      ownerMemberId: ANN.id,
      activitySeenAt: daysAgo(now, 3),
    },
    entries,
    dishes,
    saved,
    polls: [vote],
    lists: [chicagoTrip],
  };
}
