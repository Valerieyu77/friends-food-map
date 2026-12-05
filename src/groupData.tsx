import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import type { CuisineId } from "../shared/cuisines.js";
import type { CookedDish } from "../shared/cookedDishes.js";
import type { Poll } from "../shared/polls.js";
import type { Coordinates } from "../shared/distance.js";
import type { ReactionId } from "../shared/reactions.js";
import type { Account, Entry, Member, PlaceList, Reaction, SavedPlace, Session } from "../shared/types.js";
import { buildActivity, countNew } from "./activity.js";
import type { ActivityItem } from "./activity.js";
import * as api from "./api.js";
import { findCurrentLocation, locationAllowed } from "./location.js";
import { pinsFromPlaces, summarizePlaces } from "./places.js";
import type { PlacePin, PlaceSummary } from "./places.js";
import { groupWishlist, visitAfterSaving } from "./saved.js";
import type { WishItem } from "./saved.js";

const NOTICE_MILLISECONDS = 4000;
/** How often an open app checks for friends' new ratings and reactions. */
const REFRESH_MILLISECONDS = 2 * 60 * 1000;

/** What the signed-in app can do outside the open group; App owns these. */
export interface AccountActions {
  switchGroup: (groupId: string) => void;
  newGroup: () => void;
  logOut: () => void;
  /** Reloads the account and group (after a profile or group change), then shows `notice`. */
  reloadAccount: (notice: string) => void;
  /** After leaving the open group: opens another one, then shows `notice`. */
  leftGroup: (notice: string) => void;
}

interface GroupData extends AccountActions {
  account: Account;
  session: Session;
  /** The group's ratings, newest first; null while loading. */
  entries: Entry[] | null;
  loadError: string | null;
  reloadEntries: () => void;
  places: PlaceSummary[];
  pins: PlacePin[];
  /** Where the phone is; undefined until it is known (the phone allowed it before, or someone tapped to show it). */
  here: Coordinates | undefined;
  /** Asks the phone where it is (showing the browser's prompt the first time); undefined when it says no. */
  locate: () => Promise<Coordinates | undefined>;
  addEntry: (entry: Entry) => void;
  removeEntry: (entry: Entry) => Promise<void>;
  /** Saves a new score, note, price, go-again answer, dishes and photos for your own review; throws when the server refuses, so the form can say why. */
  editEntry: (entry: Entry, changes: api.EntryChanges) => Promise<void>;
  setPlaceCuisine: (placeId: string, cuisine: CuisineId) => Promise<void>;
  /** The group's home-cooked dishes, newest first; null while loading. */
  dishes: CookedDish[] | null;
  dishesError: string | null;
  reloadDishes: () => void;
  /** Shares a dish; throws when the server refuses, so the form can say why. */
  shareDish: (details: api.DishDetails) => Promise<CookedDish>;
  removeDish: (dish: CookedDish) => Promise<void>;
  /** Everyone's want-to-go places; null while loading. */
  saved: SavedPlace[] | null;
  /** The group's want-to-go list, one item per place, rated or not yet; empty while loading. */
  wishlist: WishItem[];
  /** Adds a place to your want-to-go list with its kind, a note and a link; throws when the server refuses, so the form can say why. */
  addWish: (details: api.WishDetails) => Promise<SavedPlace>;
  /** The group's votes on where to eat, newest first; null while loading. */
  polls: Poll[] | null;
  reloadPolls: () => void;
  createPoll: (details: { question: string; placeIds: string[]; hours: number }) => Promise<Poll>;
  /** Your choice in a vote (null takes it back); shows at once and undoes itself if the server says no. */
  votePoll: (poll: Poll, placeId: string | null) => void;
  endPoll: (poll: Poll) => Promise<void>;
  /** The group's lists inside Want to go, oldest first; null while loading. */
  lists: PlaceList[] | null;
  /** These change a list and update `lists`; they throw when the server refuses, so a form can say why. */
  createList: (name: string) => Promise<PlaceList>;
  renameList: (listId: string, name: string) => Promise<void>;
  deleteList: (listId: string) => Promise<void>;
  /** Makes a list hold exactly these places. */
  setListPlaces: (listId: string, placeIds: string[]) => Promise<void>;
  /** Puts a place on exactly these lists. */
  setPlaceLists: (placeId: string, listIds: string[]) => Promise<void>;
  /** Fixes a place's details for the group, then reloads what shows it; throws when the server refuses. */
  updatePlace: (placeId: string, changes: api.PlaceChanges) => Promise<void>;
  /** Saves your photos of a want-to-go place; throws when the server refuses, so the form can say why. */
  setWishPhotos: (placeId: string, photos: { keepPhotos: string[]; photos: string[] }) => Promise<void>;
  /** Why the want-to-go list could not load, if it could not. */
  savedError: string | null;
  reloadSaved: () => void;
  isSaved: (placeId: string) => boolean;
  /** The people in the group who saved a place and have not rated it since, you included. */
  wantToGoBy: (placeId: string) => Member[];
  toggleSaved: (placeId: string) => void;
  /** Adds your reaction to a friend's rating, or takes it back; shows at once and undoes itself if the server says no. */
  toggleReaction: (entry: Entry, reaction: ReactionId) => void;
  /** The same for a friend's dish. */
  toggleDishReaction: (dish: CookedDish, reaction: ReactionId) => void;
  /** Teach me on a friend's dish, or taking it back; shows at once and undoes itself if the server says no. */
  toggleLearn: (dish: CookedDish) => void;
  /** Saves how to make your dish; throws when the server refuses, so the form can say why. */
  saveRecipe: (dish: CookedDish, recipe: string) => Promise<void>;
  /** Friends' new ratings and reactions to your ratings and dishes, newest first. */
  activity: ActivityItem[];
  /** When you last opened Activity; missing if never. */
  activitySeenAt: string | undefined;
  /** How many Activity items came after you last opened it; the bell's red dot. */
  newActivityCount: number;
  /** Records that you just looked at Activity, here and on the server, so the red dot goes away on every device. */
  markActivitySeen: () => void;
  notice: string | null;
  notify: (message: string) => void;
}

const GroupDataContext = createContext<GroupData | null>(null);

export function useGroupData(): GroupData {
  const data = useContext(GroupDataContext);
  if (!data) throw new Error("useGroupData is used outside GroupDataProvider");
  return data;
}

interface GroupDataProviderProps extends AccountActions {
  account: Account;
  session: Session;
  startNotice?: string;
  children: ReactNode;
}

/** Loads the open group's ratings once, for every page to share. */
export function GroupDataProvider({ account, session, startNotice, children, ...actions }: GroupDataProviderProps) {
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [here, setHere] = useState<Coordinates | undefined>(undefined);
  const [notice, setNotice] = useState<string | null>(startNotice ?? null);

  const reloadEntries = useCallback(() => {
    setLoadError(null);
    api.fetchEntries().then(setEntries, (failure: unknown) => {
      setLoadError(failure instanceof Error ? failure.message : "Could not load your group's ratings.");
    });
  }, []);
  useEffect(reloadEntries, [reloadEntries, session.group.id]);

  const [dishes, setDishes] = useState<CookedDish[] | null>(null);

  // Picks up friends' new ratings, dishes and reactions without a reload: when you come back to the app, and every
  // few minutes while it is open. A failed check is silent; what is already shown stays.
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      api.fetchEntries().then(setEntries, () => undefined);
      api.fetchDishes().then(setDishes, () => undefined);
      api.fetchLists().then(setLists, () => undefined);
      api.fetchPolls().then(setPolls, () => undefined);
    };
    const timer = window.setInterval(refresh, REFRESH_MILLISECONDS);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [session.group.id]);

  const [saved, setSaved] = useState<SavedPlace[] | null>(null);
  const [savedError, setSavedError] = useState<string | null>(null);
  // Without the list, places elsewhere just show as not saved; the Saved page says what went wrong.
  const reloadSaved = useCallback(() => {
    setSavedError(null);
    api.fetchSaved().then(setSaved, (failure: unknown) => {
      setSavedError(failure instanceof Error ? failure.message : "Could not load your want-to-go list.");
    });
  }, []);
  useEffect(reloadSaved, [reloadSaved, session.group.id]);

  const [polls, setPolls] = useState<Poll[] | null>(null);
  const reloadPolls = useCallback(() => {
    api.fetchPolls().then(setPolls, () => setPolls((current) => current ?? []));
  }, []);
  useEffect(reloadPolls, [reloadPolls, session.group.id]);

  const [lists, setLists] = useState<PlaceList[] | null>(null);
  // Without the lists, Want to go simply shows everything.
  useEffect(() => {
    api.fetchLists().then(setLists, () => setLists([]));
  }, [session.group.id]);

  const [dishesError, setDishesError] = useState<string | null>(null);
  const reloadDishes = useCallback(() => {
    setDishesError(null);
    api.fetchDishes().then(setDishes, (failure: unknown) => {
      setDishesError(failure instanceof Error ? failure.message : "Could not load the group's dishes.");
    });
  }, []);
  useEffect(reloadDishes, [reloadDishes, session.group.id]);

  // Opening the app never asks for the location: it is read now only if the phone already allows it, and
  // otherwise when someone taps "Show where I am" on the map.
  useEffect(() => {
    let cancelled = false;
    void locationAllowed().then(async (allowed) => {
      if (!allowed) return;
      const found = await findCurrentLocation();
      if (!cancelled) setHere(found);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const locate = useCallback(async () => {
    const found = await findCurrentLocation();
    if (found) setHere(found);
    return found;
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), NOTICE_MILLISECONDS);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const places = useMemo(() => summarizePlaces(entries ?? []), [entries]);
  const pins = useMemo(() => pinsFromPlaces(places), [places]);

  const myId = session.member.id;
  const activity = useMemo(() => buildActivity(entries ?? [], dishes ?? [], myId, Date.now(), polls ?? []), [entries, dishes, myId, polls]);
  const [activitySeenAt, setActivitySeenAt] = useState(session.activitySeenAt);
  useEffect(() => setActivitySeenAt(session.activitySeenAt), [session.activitySeenAt]);

  const markActivitySeen = useCallback(() => {
    setActivitySeenAt(new Date().toISOString());
    // If this fails the dot is only gone here; it comes back after a reload, which is harmless.
    api.markActivitySeen().then((result) => setActivitySeenAt(result.activitySeenAt), () => undefined);
  }, []);
  const isSaved = (placeId: string) => saved?.some((item) => item.placeId === placeId && item.memberId === myId) ?? false;

  const wishlist = useMemo(() => groupWishlist(saved ?? [], places), [saved, places]);

  async function addWish(details: api.WishDetails) {
    const added = await api.wantToGo(details);
    setSaved((current) => [added, ...(current ?? []).filter((item) => !(item.placeId === added.placeId && item.memberId === myId))]);
    return added;
  }

  async function createPoll(details: { question: string; placeIds: string[]; hours: number }) {
    const created = await api.createPoll(details);
    setPolls((current) => [created, ...(current ?? [])]);
    return created;
  }

  function votePoll(poll: Poll, placeId: string | null) {
    const me = { id: myId, name: session.member.name, avatar: account.user.avatar };
    const others = poll.votes.filter((vote) => vote.member.id !== myId);
    const votes = placeId ? [...others, { member: me, placeId, votedAt: new Date().toISOString() }] : others;
    const show = (shown: Poll["votes"]) => setPolls((current) => current?.map((candidate) => (candidate.id === poll.id ? { ...candidate, votes: shown } : candidate)) ?? null);
    show(votes);
    api.votePoll(poll.id, placeId).catch((failure: unknown) => {
      show(poll.votes);
      setNotice(failure instanceof Error ? failure.message : "Could not save your vote.");
    });
  }

  async function endPoll(poll: Poll) {
    await api.endPoll(poll.id);
    setPolls((current) => current?.map((candidate) => (candidate.id === poll.id ? { ...candidate, endedAt: new Date().toISOString() } : candidate)) ?? null);
  }

  async function createList(name: string) {
    const created = await api.createList(name);
    setLists((current) => [...(current ?? []), created]);
    return created;
  }

  async function renameList(listId: string, name: string) {
    await api.renameList(listId, name);
    setLists((current) => current?.map((list) => (list.id === listId ? { ...list, name: name.trim() } : list)) ?? null);
  }

  async function deleteList(listId: string) {
    await api.deleteList(listId);
    setLists((current) => current?.filter((list) => list.id !== listId) ?? null);
  }

  async function setListPlaces(listId: string, placeIds: string[]) {
    await api.setListPlaces(listId, placeIds);
    setLists((current) => current?.map((list) => (list.id === listId ? { ...list, placeIds } : list)) ?? null);
  }

  async function setPlaceLists(placeId: string, listIds: string[]) {
    await api.setPlaceLists(placeId, listIds);
    setLists(
      (current) =>
        current?.map((list) => {
          const others = list.placeIds.filter((id) => id !== placeId);
          return { ...list, placeIds: listIds.includes(list.id) ? [...others, placeId] : others };
        }) ?? null,
    );
  }

  async function updatePlace(placeId: string, changes: api.PlaceChanges) {
    await api.updatePlace(placeId, changes);
    // The place shows inside ratings and want-to-go items, so both lists are fetched again.
    reloadEntries();
    reloadSaved();
  }

  async function setWishPhotos(placeId: string, photos: { keepPhotos: string[]; photos: string[] }) {
    const changed = await api.setWishPhotos(placeId, photos);
    setSaved((current) => current?.map((item) => (item.placeId === placeId && item.memberId === myId ? changed : item)) ?? null);
  }

  /** Updates the list right away, and puts it back if the server says no. */
  function toggleSaved(placeId: string) {
    const before = saved ?? [];
    const removing = isSaved(placeId);
    // The place as the group knows it: from a rating, or from someone else's want-to-go list.
    const place = places.find((summary) => summary.place.id === placeId)?.place ?? before.find((item) => item.placeId === placeId)?.place;
    if (!removing && !place) return;
    setSaved(
      removing
        ? before.filter((item) => !(item.placeId === placeId && item.memberId === myId))
        : [{ placeId, memberId: myId, savedAt: new Date().toISOString(), place: place!, photoUrls: [] }, ...before],
    );
    // Putting a place back brings back the photos you had added to it.
    (removing ? api.unsavePlace(placeId) : api.savePlace(placeId).then(() => api.fetchSaved()).then(setSaved)).catch((failure: unknown) => {
      setSaved(before);
      setNotice(failure instanceof Error ? failure.message : "Could not update your list.");
    });
  }

  /** The reactions after you add one, or take it back if it was there. */
  function toggled(before: Reaction[], reaction: ReactionId): { removing: boolean; reactions: Reaction[] } {
    const removing = before.some((item) => item.reaction === reaction && item.member.id === myId);
    const me = { id: myId, name: session.member.name, avatar: account.user.avatar };
    const reactions = removing
      ? before.filter((item) => !(item.reaction === reaction && item.member.id === myId))
      : [...before, { reaction, createdAt: new Date().toISOString(), member: me }];
    return { removing, reactions };
  }

  function reactionFailed(failure: unknown) {
    setNotice(failure instanceof Error ? failure.message : "Could not save your reaction.");
  }

  function toggleReaction(entry: Entry, reaction: ReactionId) {
    const { removing, reactions } = toggled(entry.reactions, reaction);
    const setReactions = (shown: Reaction[]) =>
      setEntries((current) => current?.map((candidate) => (candidate.id === entry.id ? { ...candidate, reactions: shown } : candidate)) ?? null);
    setReactions(reactions);
    (removing ? api.unreact(entry.id, reaction) : api.react(entry.id, reaction)).catch((failure: unknown) => {
      setReactions(entry.reactions);
      reactionFailed(failure);
    });
  }

  function toggleDishReaction(dish: CookedDish, reaction: ReactionId) {
    const { removing, reactions } = toggled(dish.reactions, reaction);
    const setReactions = (shown: Reaction[]) =>
      setDishes((current) => current?.map((candidate) => (candidate.id === dish.id ? { ...candidate, reactions: shown } : candidate)) ?? null);
    setReactions(reactions);
    (removing ? api.unreactToDish(dish.id, reaction) : api.reactToDish(dish.id, reaction)).catch((failure: unknown) => {
      setReactions(dish.reactions);
      reactionFailed(failure);
    });
  }

  function replaceDish(changed: CookedDish) {
    setDishes((current) => current?.map((candidate) => (candidate.id === changed.id ? changed : candidate)) ?? null);
  }

  function toggleLearn(dish: CookedDish) {
    const asked = dish.learners.some((learner) => learner.member.id === myId);
    const me = { id: myId, name: session.member.name, avatar: account.user.avatar };
    replaceDish({
      ...dish,
      learners: asked ? dish.learners.filter((learner) => learner.member.id !== myId) : [...dish.learners, { member: me, createdAt: new Date().toISOString() }],
    });
    (asked ? api.unlearnDish(dish.id) : api.learnDish(dish.id)).catch((failure: unknown) => {
      replaceDish(dish);
      setNotice(failure instanceof Error ? failure.message : "Could not save that.");
    });
  }

  async function saveRecipe(dish: CookedDish, recipe: string) {
    replaceDish(await api.saveRecipe(dish.id, recipe));
  }

  const value: GroupData = {
    ...actions,
    account,
    session,
    entries,
    loadError,
    reloadEntries,
    places,
    pins,
    here,
    locate,
    addEntry: (entry) => setEntries((current) => [entry, ...(current ?? [])]),
    async removeEntry(entry) {
      try {
        await api.deleteEntry(entry.id);
        setEntries((current) => current?.filter((candidate) => candidate.id !== entry.id) ?? null);
      } catch (failure) {
        setNotice(failure instanceof Error ? failure.message : "Could not delete that.");
      }
    },
    async editEntry(entry, changes) {
      const edited = await api.updateEntry(entry.id, changes);
      setEntries((current) => current?.map((candidate) => (candidate.id === edited.id ? edited : candidate)) ?? null);
    },
    async setPlaceCuisine(placeId, cuisine) {
      await api.setCuisine(placeId, cuisine);
      setEntries(
        (current) =>
          current?.map((entry) => (entry.place.id === placeId ? { ...entry, place: { ...entry.place, cuisine } } : entry)) ?? null,
      );
    },
    dishes,
    dishesError,
    reloadDishes,
    async shareDish(details) {
      const shared = await api.shareDish(details);
      setDishes((current) => [shared, ...(current ?? [])]);
      return shared;
    },
    async removeDish(dish) {
      try {
        await api.deleteDish(dish.id);
        setDishes((current) => current?.filter((candidate) => candidate.id !== dish.id) ?? null);
      } catch (failure) {
        setNotice(failure instanceof Error ? failure.message : "Could not delete that.");
      }
    },
    saved,
    wishlist,
    addWish,
    setWishPhotos,
    updatePlace,
    polls,
    reloadPolls,
    createPoll,
    votePoll,
    endPoll,
    lists,
    createList,
    renameList,
    deleteList,
    setPlaceLists,
    setListPlaces,
    savedError,
    reloadSaved,
    isSaved,
    wantToGoBy: (placeId) =>
      session.members.filter((member) =>
        saved?.some(
          (item) => item.placeId === placeId && item.memberId === member.id && !visitAfterSaving(entries ?? [], item),
        ),
      ),
    toggleSaved,
    toggleReaction,
    toggleDishReaction,
    toggleLearn,
    saveRecipe,
    activity,
    activitySeenAt,
    newActivityCount: countNew(activity, activitySeenAt),
    markActivitySeen,
    notice,
    notify: setNotice,
  };
  return <GroupDataContext.Provider value={value}>{children}</GroupDataContext.Provider>;
}
