import type { CookedDish, DifficultyId, VerdictId } from "../shared/cookedDishes.js";
import type { Poll } from "../shared/polls.js";
import type { CuisineId } from "../shared/cuisines.js";
import type { Coordinates } from "../shared/distance.js";
import type { PlaceKind } from "../shared/placeKinds.js";
import type { ReactionId } from "../shared/reactions.js";
import type { Account, Dish, Entry, Group, JoinPreview, NotificationSettings, PlaceInput, PlaceList, SavedPlace, Session, User } from "../shared/types.js";
import { loadAccountToken, loadOpenGroup } from "./session.js";
import { SAMPLE_TOKEN, sampleRequest } from "./sample/sampleServer.js";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

interface SignedIn {
  token: string;
}

interface InGroup {
  group: Group;
}

async function request<T>(url: string, init: RequestInit = {}): Promise<T> {
  const token = loadAccountToken();
  if (token === SAMPLE_TOKEN) {
    // The sample group lives in this page, not on the server.
    const answer = sampleRequest(url, init);
    if (!answer.ok) throw new ApiError(answer.error, answer.status);
    return answer.body as T;
  }
  const groupId = loadOpenGroup();
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers["x-user-token"] = token;
  if (groupId) headers["x-group-id"] = groupId;
  let response: Response;
  try {
    response = await fetch(url, { ...init, headers });
  } catch {
    throw new ApiError("Could not reach the app. Check your connection and try again.", 0);
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new ApiError(body?.error ?? "Something went wrong. Please try again.", response.status);
  }
  return (response.status === 204 ? undefined : await response.json()) as T;
}

const post = (body: unknown): RequestInit => ({ method: "POST", body: JSON.stringify(body) });

export const signUp = (details: { name: string; email: string; password: string; oldTokens: string[] }) =>
  request<SignedIn>("/api/account/signup", post(details));

export const logIn = (details: { email: string; password: string; oldTokens: string[] }) =>
  request<SignedIn>("/api/account/login", post(details));

export const logOut = () => request<void>("/api/account/logout", post({}));

export const sendPasswordReset = (email: string) =>
  request<void>("/api/account/forgot", post({ email, resetPage: `${window.location.origin}/reset-password` }));

export const resetPassword = (accessToken: string, password: string) =>
  request<void>("/api/account/reset", post({ accessToken, password }));

export const fetchAccount = () => request<Account>("/api/account");

export const updateProfile = (profile: { name: string; avatar: string | null }) =>
  request<{ user: User; keptOldName: string[] }>("/api/account", { method: "PUT", body: JSON.stringify(profile) });

export const createGroup = (groupName: string) => request<InGroup>("/api/groups", post({ groupName }));

export const previewInvite = (code: string) => request<JoinPreview>(`/api/invites/${code}`);

export const joinGroup = (code: string) => request<InGroup>(`/api/invites/${code}/join`, post({}));

/** Takes back a name from before accounts, with its ratings. */
export const claimName = (code: string, name: string) => request<InGroup>(`/api/invites/${code}/claim`, post({ name }));

export const fetchSession = () => request<Session>("/api/me");

export const renameGroup = (name: string) => request<void>("/api/group", { method: "PUT", body: JSON.stringify({ name }) });

export const leaveGroup = () => request<void>("/api/group/leave", post({}));

export const removeMember = (memberId: string) => request<void>(`/api/group/members/${memberId}/remove`, post({}));

/** Lets someone you removed join again with the invite link. */
export const letBackIn = (memberId: string) => request<void>(`/api/group/members/${memberId}/let-back-in`, post({}));

export const newInviteLink = () => request<{ inviteCode: string }>("/api/group/invite", post({}));

export function searchPlaces(query: string, near?: Coordinates) {
  const parameters = new URLSearchParams({ q: query });
  if (near) {
    parameters.set("lat", near.lat.toFixed(4));
    parameters.set("lon", near.lon.toFixed(4));
  }
  return request<PlaceInput[]>(`/api/places/search?${parameters}`);
}

export const fetchEntries = () => request<Entry[]>("/api/entries");

/** What you say about a place besides where it is: the score, note, the optional price and go-again answer, and dishes. */
export interface EntryDetails {
  rating: number;
  note: string;
  price: number | null;
  /** The exact price in whole dollars when they typed one; the server then works out the level. */
  priceAmount: number | null;
  wouldReturn: boolean | null;
  dishes: Dish[];
}

/** New photos as JPEG data URLs. */
export const addEntry = (entry: EntryDetails & { place: PlaceInput; cuisine: CuisineId; photos: string[] }) =>
  request<Entry>("/api/entries", post(entry));

/** Finds a US street address on the map, for a place the search does not know. */
export const findAddress = (name: string, address: string) =>
  request<PlaceInput>(`/api/places/address?${new URLSearchParams({ name, address })}`);

/** A place's details as someone in the group fixes them; a missing pin keeps the old one. */
export interface PlaceChanges {
  name: string;
  address: string | null;
  city: string | null;
  lat: number | null;
  lon: number | null;
  kind: PlaceKind | null;
  cuisine: CuisineId | null;
}

export const updatePlace = (placeId: string, changes: PlaceChanges) =>
  request<void>(`/api/places/${placeId}`, { method: "PUT", body: JSON.stringify(changes) });

export const setCuisine = (placeId: string, cuisine: CuisineId) =>
  request<void>(`/api/places/${placeId}/cuisine`, { method: "PUT", body: JSON.stringify({ cuisine }) });

/** An edit: the new details, the saved photos to keep (by address, in order), and new photos as JPEG data URLs. */
export type EntryChanges = EntryDetails & { keepPhotos: string[]; photos: string[] };

export const updateEntry = (id: string, changes: EntryChanges) =>
  request<Entry>(`/api/entries/${id}`, { method: "PUT", body: JSON.stringify(changes) });

export const deleteEntry = (id: string) => request<void>(`/api/entries/${id}`, { method: "DELETE" });

/** A dish to share in Kitchen; photos are JPEG data URLs. */
export interface DishDetails {
  name: string;
  verdict: VerdictId;
  note: string;
  minutes: number;
  difficulty: DifficultyId;
  cuisine: CuisineId | null;
  /** The friend's dish this is a version of (I made it too), or null. */
  basedOn: string | null;
  photos: string[];
}

export const fetchDishes = () => request<CookedDish[]>("/api/dishes");

export const shareDish = (details: DishDetails) => request<CookedDish>("/api/dishes", post(details));

export const reactToDish = (dishId: string, reaction: ReactionId) =>
  request<void>(`/api/dishes/${dishId}/reactions/${reaction}`, { method: "PUT" });

export const unreactToDish = (dishId: string, reaction: ReactionId) =>
  request<void>(`/api/dishes/${dishId}/reactions/${reaction}`, { method: "DELETE" });

/** Teach me, or taking it back. */
export const learnDish = (dishId: string) => request<void>(`/api/dishes/${dishId}/learn`, { method: "PUT" });

export const unlearnDish = (dishId: string) => request<void>(`/api/dishes/${dishId}/learn`, { method: "DELETE" });

/** How to make your dish; empty text takes it away. */
export const saveRecipe = (dishId: string, recipe: string) =>
  request<CookedDish>(`/api/dishes/${dishId}/recipe`, { method: "PUT", body: JSON.stringify({ recipe }) });

export const deleteDish = (id: string) => request<void>(`/api/dishes/${id}`, { method: "DELETE" });

export const react = (entryId: string, reaction: ReactionId) =>
  request<void>(`/api/entries/${entryId}/reactions/${reaction}`, { method: "PUT" });

export const unreact = (entryId: string, reaction: ReactionId) =>
  request<void>(`/api/entries/${entryId}/reactions/${reaction}`, { method: "DELETE" });

export const markActivitySeen = () => request<{ activitySeenAt: string }>("/api/activity/seen", { method: "PUT" });

export interface NotificationState extends NotificationSettings {
  /** The key a device needs to turn notifications on; null when the server has no push keys. */
  publicKey: string | null;
}

export const fetchNotificationState = () => request<NotificationState>("/api/notifications");

export const saveNotificationSettings = (settings: NotificationSettings) =>
  request<NotificationSettings>("/api/notifications", { method: "PUT", body: JSON.stringify(settings) });

export const addNotificationDevice = (subscription: PushSubscriptionJSON) =>
  request<void>("/api/notifications/devices", { method: "PUT", body: JSON.stringify({ subscription }) });

export const removeNotificationDevice = (endpoint: string) => request<void>("/api/notifications/devices/remove", post({ endpoint }));

export const fetchSaved = () => request<SavedPlace[]>("/api/saved");

export const savePlace = (placeId: string) => request<void>(`/api/saved/${placeId}`, { method: "PUT" });

/** A place to add to your want-to-go list, rated by the group or not, and its kind. */
export interface WishDetails {
  place: PlaceInput;
  kind: PlaceKind | null;
}

export const wantToGo = (details: WishDetails) => request<SavedPlace>("/api/saved", post(details));

/** Your photos of a want-to-go place: the saved ones to keep (by address, in order), and new ones as JPEG data URLs. */
export const setWishPhotos = (placeId: string, photos: { keepPhotos: string[]; photos: string[] }) =>
  request<SavedPlace>(`/api/saved/${placeId}/photos`, { method: "PUT", body: JSON.stringify(photos) });

export const fetchPolls = () => request<Poll[]>("/api/polls");

export const createPoll = (details: { question: string; placeIds: string[]; hours: number }) => request<Poll>("/api/polls", post(details));

/** Your choice in a vote; null takes it back. */
export const votePoll = (pollId: string, placeId: string | null) =>
  request<void>(`/api/polls/${pollId}/vote`, { method: "PUT", body: JSON.stringify({ placeId }) });

export const endPoll = (pollId: string) => request<void>(`/api/polls/${pollId}/end`, post({}));

export const fetchLists = () => request<PlaceList[]>("/api/lists");

export const createList = (name: string) => request<PlaceList>("/api/lists", post({ name }));

export const renameList = (listId: string, name: string) => request<void>(`/api/lists/${listId}`, { method: "PUT", body: JSON.stringify({ name }) });

export const deleteList = (listId: string) => request<void>(`/api/lists/${listId}`, { method: "DELETE" });

/** Makes a list hold exactly these places. */
export const setListPlaces = (listId: string, placeIds: string[]) =>
  request<void>(`/api/lists/${listId}/places`, { method: "PUT", body: JSON.stringify({ placeIds }) });

/** Puts a place on exactly these lists. */
export const setPlaceLists = (placeId: string, listIds: string[]) =>
  request<void>(`/api/places/${placeId}/lists`, { method: "PUT", body: JSON.stringify({ listIds }) });

export const unsavePlace = (placeId: string) => request<void>(`/api/saved/${placeId}`, { method: "DELETE" });
