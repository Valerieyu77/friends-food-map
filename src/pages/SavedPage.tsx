import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { stickerUrl } from "../../shared/avatars.js";
import { cuisineById } from "../../shared/cuisines.js";
import { formatMiles } from "../../shared/distance.js";
import { placeKindById } from "../../shared/placeKinds.js";
import { CardGrid } from "../feed/CardGrid.js";
import { ListBar } from "../feed/ListBar.js";
import { LoadFailed } from "../feed/LoadFailed.js";
import { PlaceArt } from "../feed/PickCard.js";
import { PlaceThumb, firstPhoto } from "../feed/PlaceThumb.js";
import { SaveButton } from "../feed/SaveButton.js";
import { ScoreBadge } from "../feed/ScoreBadge.js";
import { useGroupData } from "../groupData.js";
import { loadState } from "../loadState.js";
import { nearbyWishes } from "../nearby.js";
import type { NearbyWish } from "../nearby.js";
import { chatGptUrl, directionsUrl } from "../placeLinks.js";
import { busiestArea, formatRating, pinsFromPlaces } from "../places.js";
import { Avatar } from "../screens/Avatar.js";
import { LazyFoodMap } from "../screens/LazyFoodMap.js";
import { WebsiteLink } from "../screens/WebsiteLink.js";
import { splitSaved, wishPhotos, wishPinsFor } from "../saved.js";
import type { BeenThere, WishItem } from "../saved.js";
import { Icon } from "../shell/Icon.js";
import { timeAgo } from "../time.js";

// Placeholder heights while loading, in pixels, like the home page.
const SKELETON_COLUMNS = [[300, 250], [250, 300]];
// Roughly how tall a card is, so the grid can keep its two columns level.
const PHOTO_CARD_HEIGHT = 360;
const TILE_CARD_HEIGHT = 300;
// The most faces shown on a card for the people who want to go.
const WANTER_FACES = 3;

/** "You", "Ana", "Ana and Ben", "Ana, Ben and 2 more": who wants to go. */
function whoWants(names: string[]): string {
  if (names.length <= 2) return names.join(" and ");
  return `${names.slice(0, 2).join(", ")} and ${names.length - 2} more`;
}

/** A friend's review photo when there is one, else a photo someone added with the place. */
function wishPhoto(wish: WishItem): string | undefined {
  return (wish.summary && firstPhoto(wish.summary.entries)) ?? wishPhotos(wish)[0];
}

/** One place on the group's list: its picture (or kind and cuisine), and who wants to go. */
function WishCard({ wish }: { wish: WishItem }) {
  const { session, toggleSaved } = useGroupData();
  const { place, summary } = wish;
  const kind = placeKindById(place.kind);
  const cuisine = cuisineById(place.cuisine);
  const nameOf = (memberId: string) =>
    memberId === session.member.id ? "You" : (session.members.find((member) => member.id === memberId)?.name ?? "A friend");
  const wanters = wish.wanters.map((item) => session.members.find((member) => member.id === item.memberId)).filter((member) => member !== undefined);
  const myEntry = summary?.entries.find((entry) => entry.member.id === session.member.id);
  const mine = wish.wanters.find((item) => item.memberId === session.member.id);
  const others = wish.wanters.filter((item) => item.memberId !== session.member.id);

  function remove() {
    const stays = others.length > 0 ? ` It stays on the group's list, because ${whoWants(others.map((item) => nameOf(item.memberId)))} still ${others.length === 1 ? "wants" : "want"} to go.` : "";
    if (window.confirm(`Remove ${place.name} from your list?${stays}`)) toggleSaved(place.id);
  }

  return (
    <div className="pick-card saved-pick">
      <Link to={`/places/${place.id}`} className="saved-pick-link">
        <PlaceArt
          photo={wishPhoto(wish)}
          photoAlt={`A friend's photo at ${place.name}`}
          cuisine={place.cuisine}
          score={summary?.averageRating}
          scoreLabel="Group average"
        />
        <span className="pick-text">
          <strong>{place.name}</strong>
          <span className="meta">{[kind && `${kind.emoji} ${kind.label}`, cuisine?.label, place.city].filter(Boolean).join(" · ")}</span>
          <span className="pick-by">
            <span className="wish-faces" aria-hidden="true">
              {wanters.slice(0, WANTER_FACES).map((member) => <Avatar key={member.id} name={member.name} avatar={member.avatar} size={18} />)}
            </span>
            <span className="pick-by-name">{whoWants(wish.wanters.map((item) => nameOf(item.memberId)))} want{wish.wanters.length === 1 && wish.wanters[0].memberId !== session.member.id ? "s" : ""} to go</span>
          </span>
          {myEntry && <span className="pick-by">You've been · {formatRating(myEntry.rating)}/10</span>}
        </span>
      </Link>
      <span className="saved-pick-corner">
        <SaveButton placeId={place.id} look="round" />
      </span>
      <div className="saved-pick-extras">
        <WebsiteLink place={place} />
        <a href={chatGptUrl(place)} target="_blank" rel="noopener noreferrer" className="button secondary small">Ask ChatGPT</a>
      </div>
      <Link to={`/add?place=${place.id}&from=saved`} className="button secondary small saved-pick-went">I went — rate it</Link>
      {mine && <button type="button" className="text-action saved-pick-remove" onClick={remove}>Remove</button>}
    </div>
  );
}

/** One place in the by-distance list: how far it is, the group's score, and a way there. */
function NearbyRow({ item, isClosest }: { item: NearbyWish; isClosest: boolean }) {
  const { place, summary } = item.wish;
  const kind = placeKindById(place.kind);
  return (
    <li className="nearby-row">
      <Link to={`/places/${place.id}`} className="place-row">
        <PlaceThumb photo={wishPhoto(item.wish)} cuisine={place.cuisine} size={56} />
        <span className="place-row-text">
          <strong>{place.name}</strong>
          <small>
            {item.miles === undefined ? "Not on the map" : <b>{formatMiles(item.miles)}</b>}
            {isClosest && <span className="nearby-closest">Closest to you</span>}
          </small>
          <small>{[kind && `${kind.emoji} ${kind.label}`, place.city].filter(Boolean).join(" · ")}</small>
        </span>
        {summary && <ScoreBadge score={summary.averageRating} label="Group average" size="small" />}
      </Link>
      <a href={directionsUrl(place)} target="_blank" rel="noopener noreferrer" className="button secondary small" aria-label={`Directions to ${place.name}`}>
        Directions
      </a>
    </li>
  );
}

function BeenThereRow({ item }: { item: BeenThere }) {
  const { summary, visit } = item;
  return (
    <li className="been-there-row">
      <Link to={`/places/${summary.place.id}`} className="place-row">
        <PlaceThumb photo={firstPhoto(summary.entries)} cuisine={summary.place.cuisine} size={56} />
        <span className="place-row-text">
          <strong>{summary.place.name}</strong>
          <small>You gave it {formatRating(visit.rating)} · {timeAgo(visit.createdAt)}</small>
        </span>
        <ScoreBadge score={visit.rating} label="Your score" size="small" />
      </Link>
      <SaveButton placeId={summary.place.id} look="icon" />
    </li>
  );
}

// How far from the busiest spot a place still counts as the same trip, such as Chicago and its suburbs.
const MAP_REGION_MILES = 100;

interface SavedMapProps {
  wishes: WishItem[];
  /** Where you are, once "Which is closest to me?" found it; the map then shows you and the closest place. */
  here: { lat: number; lon: number } | undefined;
  closest: NearbyWish | undefined;
  listKey: string;
}

/** A small map of the places shown below, opening on all of them in one region; it can be dragged and pinched. */
function SavedMap({ wishes, here, closest, listKey }: SavedMapProps) {
  const { session } = useGroupData();
  const navigate = useNavigate();
  const pins = useMemo(() => pinsFromPlaces(wishes.flatMap((wish) => (wish.summary ? [wish.summary] : []))), [wishes]);
  const unrated = useMemo(() => wishPinsFor(wishes, session.members), [wishes, session.members]);
  const spots = [...pins.map((pin) => pin.place), ...unrated.map((wish) => wish.place)];
  if (spots.length === 0) return null;
  const closestSpot = closest?.miles !== undefined ? closest.wish.place : undefined;
  // It opens on every place in the region most of them are in; one far away, in another state, is left for dragging.
  const framed = here && closestSpot ? [here, { lat: closestSpot.lat!, lon: closestSpot.lon! }] : busiestArea(spots, MAP_REGION_MILES);
  return (
    <div className="map-preview saved-map">
      <LazyFoodMap
        pins={pins}
        wishes={unrated}
        here={here}
        selectedPlaceId={null}
        preview
        movable
        bare
        frame={{ key: `${listKey}|${here ? "near" : "all"}|${spots.length}`, spots: framed }}
        onSelect={(placeId) => placeId && navigate(`/places/${placeId}`)}
      />
    </div>
  );
}

/** The group's want-to-go list, rated places and new ones alike, and below it the places you have been to since. */
export function SavedPage() {
  const navigate = useNavigate();
  const { saved, savedError, reloadSaved, entries, loadError, reloadEntries, places, session, wishlist, here, locate, notify, lists } = useGroupData();
  const [searchParams, setSearchParams] = useSearchParams();
  // A list chosen at the top narrows everything below it: the map, the cards and what is closest.
  const chosenList = lists?.find((list) => list.id === searchParams.get("list"));
  const onList = (placeId: string) => !chosenList || chosenList.placeIds.includes(placeId);
  const chooseList = (listId: string | null) => setSearchParams(listId ? { list: listId } : {}, { replace: true });
  const wantToGo = wishlist.filter((wish) => onList(wish.place.id));
  // True after Near me found the phone: the list is then ordered by distance.
  const [nearMe, setNearMe] = useState(false);
  const [locating, setLocating] = useState(false);
  const beenThere = splitSaved(saved ?? [], places, session.member.id).beenThere.filter((item) => onList(item.summary.place.id));
  const state = loadState({ data: entries, error: loadError }, { data: saved, error: savedError });

  const nearby = nearMe && here ? nearbyWishes(wantToGo, here) : undefined;
  const addLink = chosenList ? `/saved/add?list=${chosenList.id}` : "/saved/add";

  async function toggleNearMe() {
    if (nearMe) {
      setNearMe(false);
      return;
    }
    setLocating(true);
    // Asked again each time, since people move between taps.
    const found = await locate();
    setLocating(false);
    if (found) setNearMe(true);
    else notify("Location is off. Allow it for this site in your phone's settings.");
  }

  function retry() {
    if (loadError) reloadEntries();
    if (savedError) reloadSaved();
  }

  return (
    <div className="page-narrow">
      <header className="page-header saved-header">
        <h1 className="display">Want to go</h1>
        <Link to={addLink} className="button primary dark small">
          <Icon name="plus" size={16} />
          Add a place
        </Link>
        {state === "ready" && (wantToGo.length > 0 || beenThere.length > 0) && (
          <p className="meta">
            {wantToGo.length} {wantToGo.length === 1 ? "place" : "places"} to try
            {beenThere.length > 0 && ` · ${beenThere.length} been there`}
          </p>
        )}
      </header>

      {state === "ready" && lists && (wishlist.length > 0 || lists.length > 0) && (
        <ListBar lists={lists} chosen={chosenList} onChoose={chooseList} />
      )}

      {state === "ready" && (
        <SavedMap wishes={wantToGo} here={nearby ? here : undefined} closest={nearby?.[0]} listKey={chosenList?.id ?? "all"} />
      )}

      {state === "ready" && wantToGo.length > 0 && (
        <div className="saved-tools">
          <button
            type="button"
            className={nearMe ? "chip near-me selected" : "chip near-me"}
            aria-pressed={nearMe}
            aria-label="Which place is closest to me?"
            disabled={locating}
            onClick={() => void toggleNearMe()}
          >
            {locating ? "Finding…" : "📍 Closest"}
          </button>
          {wantToGo.length >= 2 && (
            <button type="button" className="chip near-me" aria-label="Start a vote" onClick={() => navigate(chosenList ? `/votes/new?list=${chosenList.id}` : "/votes/new")}>
              🗳️ Vote
            </button>
          )}
          {wantToGo.length >= 2 && (
            <button type="button" className="chip near-me" aria-label="Spin the wheel" onClick={() => navigate(chosenList ? `/spin?list=${chosenList.id}` : "/spin")}>
              🎡 Spin
            </button>
          )}
        </div>
      )}

      {state === "failed" ? (
        <LoadFailed message={(loadError ?? savedError)!} onRetry={retry} />
      ) : state === "loading" ? (
        <div className="pick-grid" aria-label="Loading">
          {SKELETON_COLUMNS.map((heights, column) => (
            <div key={column} className="pick-column">
              {heights.map((height, index) => <div key={index} className="pick-card skeleton" style={{ height }} />)}
            </div>
          ))}
        </div>
      ) : chosenList && wantToGo.length === 0 && beenThere.length === 0 ? (
        <div className="state-card">
          <p className="state-title">Nothing on {chosenList.name} yet</p>
          <p>Pick from the places already on Want to go, or add a new one.</p>
          <div className="state-actions">
            {wishlist.length > 0 && <Link to={`/saved/lists/${chosenList.id}`} className="button primary dark">Choose places</Link>}
            <Link to={addLink} className="button secondary">Add a place</Link>
          </div>
        </div>
      ) : wantToGo.length === 0 && beenThere.length === 0 ? (
        <div className="state-card">
          <img src={stickerUrl("face_savoring_food")} alt="" width={88} height={88} />
          <p className="state-title">Nothing saved yet</p>
          <p>Add places your group wants to try, from a friend's review or anywhere you heard about them. Everyone in the group sees the list.</p>
          <Link to="/saved/add" className="button primary dark">Add a place</Link>
        </div>
      ) : (
        <>
          {wantToGo.length === 0 ? (
            <p className="panel-empty">The group has been to every place on the list. Add a place to start a new one.</p>
          ) : nearby ? (
            <>
              <p className="meta">Straight-line distance. Tap Directions for walking, transit and driving times.</p>
              <ol className="place-rows">
                {nearby.map((item, index) => (
                  <NearbyRow key={item.wish.place.id} item={item} isClosest={index === 0 && item.miles !== undefined} />
                ))}
              </ol>
            </>
          ) : (
            <CardGrid
              items={wantToGo}
              keyOf={(wish) => wish.place.id}
              heightOf={(wish) => (wishPhoto(wish) ? PHOTO_CARD_HEIGHT : TILE_CARD_HEIGHT)}
              render={(wish) => <WishCard wish={wish} />}
            />
          )}
          {beenThere.length > 0 && (
            <section className="been-there-section" aria-labelledby="been-there-title">
              <h2 id="been-there-title" className="section-title">Been there</h2>
              <ul className="place-rows">
                {beenThere.map((item) => <BeenThereRow key={item.summary.place.id} item={item} />)}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
