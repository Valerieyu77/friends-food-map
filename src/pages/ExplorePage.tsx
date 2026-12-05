import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { CUISINES } from "../../shared/cuisines.js";
import { PLACE_KINDS, placeKindById } from "../../shared/placeKinds.js";
import { PlaceThumb, firstPhoto } from "../feed/PlaceThumb.js";
import { SaveButton } from "../feed/SaveButton.js";
import { ScoreBadge } from "../feed/ScoreBadge.js";
import { useGroupData } from "../groupData.js";
import {
  NO_FILTERS,
  SCORE_STEPS,
  filterPlaces,
  filterWishes,
  hasFilters,
  hiddenFilterCount,
  orderPlaces,
  placesInView,
  sameView,
} from "../mapFilters.js";
import type { MapFilters, MapView, PlaceOrder } from "../mapFilters.js";
import { newestFriendReviews, pinsFromPlaces } from "../places.js";
import { chatGptUrl, googleMapsUrl } from "../placeLinks.js";
import type { PlaceSummary } from "../places.js";
import { wishPinsFor, wishPhotos } from "../saved.js";
import type { WishItem } from "../saved.js";
import { Avatar } from "../screens/Avatar.js";
import { LazyFoodMap } from "../screens/LazyFoodMap.js";
import { WebsiteLink } from "../screens/WebsiteLink.js";
import { PHONE_WIDTH } from "../screenSize.js";
import { Icon } from "../shell/Icon.js";
import { timeAgo } from "../time.js";

// The most friends' reviews shown on a place's card, so the map stays in view; the rest are on the place's page.
const CARD_REVIEWS = 3;
// The card's picture; smaller on phones, where the card covers the bottom of the map.
const CARD_PHOTO = 88;
const PHONE_CARD_PHOTO = 64;

interface FilterProps {
  filters: MapFilters;
  onFilters: (filters: MapFilters) => void;
}

/** Floating over the top of the map: the Filters button, Friends only, then one button per cuisine the group has rated. */
function MapChips({ filters, onFilters, filtersOpen, onToggleFilters }: FilterProps & { filtersOpen: boolean; onToggleFilters: () => void }) {
  const { places } = useGroupData();
  const rated = CUISINES.filter((option) => places.some((summary) => summary.place.cuisine === option.id));
  const hidden = hiddenFilterCount(filters);
  return (
    <div className="map-chips" role="group" aria-label="Filters">
      <button
        type="button"
        className={hidden > 0 ? "chip selected" : "chip"}
        aria-expanded={filtersOpen}
        onClick={onToggleFilters}
      >
        <Icon name="sliders" size={16} />
        {hidden > 0 ? `Filters · ${hidden}` : "Filters"}
      </button>
      <button
        type="button"
        className={filters.friendsOnly ? "chip selected" : "chip"}
        aria-pressed={filters.friendsOnly}
        onClick={() => onFilters({ ...filters, friendsOnly: !filters.friendsOnly })}
      >
        <Icon name="users" size={16} />
        Friends only
      </button>
      {rated.map((option) => {
        const selected = filters.cuisine === option.id;
        return (
          <button
            key={option.id}
            type="button"
            className={selected ? "chip selected" : "chip"}
            aria-pressed={selected}
            onClick={() => onFilters({ ...filters, cuisine: selected ? null : option.id })}
          >
            {option.emoji} {option.label}
          </button>
        );
      })}
    </div>
  );
}

/** Score, friend and not-been: the filters behind the Filters button, shown at the top of the list. */
function MoreFilters({ filters, onFilters }: FilterProps) {
  const { places, session, wishlist } = useGroupData();
  // Only the kinds some place on the map has, rated or wanted.
  const kinds = PLACE_KINDS.filter((option) => [...places, ...wishlist].some((item) => item.place.kind === option.id));
  const friends = session.members.filter(
    (member) => member.id !== session.member.id && places.some((summary) => summary.entries.some((entry) => entry.member.id === member.id)),
  );
  const friend = friends.find((member) => member.id === filters.friendId);
  const change = (changes: Partial<MapFilters>) => onFilters({ ...filters, ...changes });
  const chip = (selected: boolean, label: string, onClick: () => void, key: string) => (
    <button key={key} type="button" className={selected ? "chip selected" : "chip"} aria-pressed={selected} onClick={onClick}>
      {label}
    </button>
  );
  return (
    <div className="more-filters">
      {kinds.length > 0 && (
        <div className="chip-row" role="group" aria-label="Kind of place">
          {chip(filters.kind === null, "Any kind", () => change({ kind: null }), "any-kind")}
          {kinds.map((option) =>
            chip(filters.kind === option.id, `${option.emoji} ${option.label}`, () => change({ kind: filters.kind === option.id ? null : option.id }), option.id),
          )}
        </div>
      )}
      <div className="chip-row" role="group" aria-label={friend ? `${friend.name}'s score` : "Group score"}>
        {chip(filters.minScore === null, "Any score", () => change({ minScore: null }), "any")}
        {SCORE_STEPS.map((step) => chip(filters.minScore === step, `${step}+`, () => change({ minScore: step }), String(step)))}
      </div>
      {friends.length > 0 && (
        <div className="chip-row" role="group" aria-label="Rated by">
          {friends.map((member) => {
            const selected = member.id === filters.friendId;
            return (
              <button
                key={member.id}
                type="button"
                className={selected ? "chip friend-chip selected" : "chip friend-chip"}
                aria-pressed={selected}
                onClick={() => change({ friendId: selected ? null : member.id })}
              >
                <Avatar name={member.name} avatar={member.avatar} size={20} />
                {member.name}
              </button>
            );
          })}
        </div>
      )}
      <label className="check-row">
        <input type="checkbox" checked={filters.notBeenOnly} onChange={(event) => change({ notBeenOnly: event.target.checked })} />
        Only places I haven't been
      </label>
      {friend && <p className="filter-note">Showing places {friend.name} rated, with {friend.name}'s score.</p>}
    </div>
  );
}

// The list's orders, as the buttons above it name them; Nearest only shows once the phone's location is known.
const ORDERS: { order: PlaceOrder; label: string }[] = [
  { order: "top", label: "Top rated" },
  { order: "friends", label: "Most friends" },
  { order: "newest", label: "Newest" },
  { order: "nearest", label: "Nearest" },
];

interface PlaceListProps extends FilterProps {
  /** The places in the part of the map on screen, in order. */
  ranked: PlaceSummary[];
  /** How many of the filtered places are on the map but outside what it shows. */
  outside: number;
  onShowAll: () => void;
  /** Called with a row's place while the mouse is over it (or it has focus), and with null after. */
  onHighlight: (placeId: string | null) => void;
  order: PlaceOrder;
  onOrder: (order: PlaceOrder) => void;
  open: boolean;
  onOpen: (open: boolean) => void;
  showFilters: boolean;
  onSelect: (placeId: string) => void;
}

/** Beside the map (a sheet that pulls up on phones): the group's places, best first. */
function PlaceList({
  ranked,
  outside,
  onShowAll,
  onHighlight,
  order,
  onOrder,
  filters,
  onFilters,
  open,
  onOpen,
  showFilters,
  onSelect,
}: PlaceListProps) {
  const { places, session, entries, loadError, reloadEntries, here } = useGroupData();
  const friend = session.members.find((member) => member.id === filters.friendId);
  const title = loadError
    ? "Places didn't load"
    : entries === null
      ? "Loading places…"
      : `${ranked.length} ${ranked.length === 1 ? "place" : "places"}${outside > 0 ? " in view" : ""}`;

  return (
    <section className={open ? "place-panel explore-list open" : "place-panel explore-list"} aria-label="Places">
      <button type="button" className="explore-list-head" aria-expanded={open} onClick={() => onOpen(!open)}>
        <span className="sheet-handle" aria-hidden="true" />
        <span className="explore-list-title">
          <strong>{title}</strong>
          <span className="list-toggle">{open ? "Hide list" : "Show list"}</span>
        </span>
      </button>
      <div className="explore-list-body">
        {showFilters && <MoreFilters filters={filters} onFilters={onFilters} />}
        {hasFilters(filters) && (
          <button type="button" className="text-action subtle" onClick={() => onFilters(NO_FILTERS)}>Clear filters</button>
        )}
        {outside > 0 && (
          <p className="list-outside">
            {outside} more outside the map's view.{" "}
            <button type="button" className="link" onClick={onShowAll}>Show all</button>
          </p>
        )}
        {loadError ? (
          <div className="panel-empty" role="alert">
            <p>{loadError}</p>
            <button type="button" className="button secondary small" onClick={reloadEntries}>Try again</button>
          </div>
        ) : entries === null ? null : places.length === 0 ? (
          <p className="panel-empty">No places yet. Add a review and it shows up here and on the map.</p>
        ) : ranked.length === 0 && outside > 0 ? null : ranked.length === 0 ? (
          <div className="panel-empty">
            <p>No places match these filters.</p>
            <button type="button" className="button secondary small" onClick={() => onFilters(NO_FILTERS)}>Clear filters</button>
          </div>
        ) : (
          <>
            <div className="chip-row list-order" role="group" aria-label="Order">
              {ORDERS.filter((option) => option.order !== "nearest" || here).map((option) => (
                <button
                  key={option.order}
                  type="button"
                  className={option.order === order ? "chip selected" : "chip"}
                  aria-pressed={option.order === order}
                  onClick={() => onOrder(option.order)}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <ol className="place-rows">
              {ranked.map((summary) => {
                const count = summary.friendCount;
                const onMap = summary.place.lat !== undefined;
                const content = (
                  <>
                    <PlaceThumb photo={firstPhoto(summary.entries)} cuisine={summary.place.cuisine} size={56} />
                    <span className="place-row-text">
                      <strong>{summary.place.name}</strong>
                      <small>
                        {friend ? `${friend.name} rated it ${timeAgo(summary.entries[0].createdAt)}` : `${count} ${count === 1 ? "friend" : "friends"}`}
                        {summary.place.city && ` · ${summary.place.city}`}
                        {!onMap && " · not on the map"}
                      </small>
                    </span>
                    <ScoreBadge score={summary.averageRating} label={friend ? `${friend.name}'s score` : "Average score"} size="small" />
                  </>
                );
                return (
                  <li
                    key={summary.place.id}
                    onMouseEnter={() => onHighlight(summary.place.id)}
                    onMouseLeave={() => onHighlight(null)}
                    onFocus={() => onHighlight(summary.place.id)}
                    onBlur={() => onHighlight(null)}
                  >
                    {onMap ? (
                      <button type="button" className="place-row" onClick={() => onSelect(summary.place.id)}>{content}</button>
                    ) : (
                      <Link to={`/places/${summary.place.id}`} className="place-row">{content}</Link>
                    )}
                  </li>
                );
              })}
            </ol>
          </>
        )}
      </div>
    </section>
  );
}

/** The place tapped on the map: a small card with its picture, score and friends' reviews, and a way into its page. */
function PlaceCard({ summary, onClose }: { summary: PlaceSummary; onClose: () => void }) {
  const { session } = useGroupData();
  const { place } = summary;
  const count = summary.friendCount;
  const reviews = newestFriendReviews(summary);
  const moreFriends = reviews.length - CARD_REVIEWS;
  return (
    <section className="place-panel place-card" aria-label={place.name}>
      <div className="place-card-main">
        <PlaceThumb photo={firstPhoto(summary.entries)} cuisine={place.cuisine} size={window.innerWidth > PHONE_WIDTH ? CARD_PHOTO : PHONE_CARD_PHOTO} />
        <div className="place-card-text">
          <h1>{place.name}</h1>
          <p className="place-card-score">
            <ScoreBadge score={summary.averageRating} label="Average score" size="large" />
            <small>{count} {count === 1 ? "friend" : "friends"}</small>
          </p>
          {(place.address || place.city) && <p className="meta">{[place.address, place.city].filter(Boolean).join(", ")}</p>}
        </div>
        <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
          <Icon name="close" size={18} />
        </button>
      </div>
      <ul className="place-card-reviews" aria-label="Friends' reviews">
        {reviews.slice(0, CARD_REVIEWS).map((entry) => {
          const name = entry.member.id === session.member.id ? "You" : entry.member.name;
          return (
            <li key={entry.id}>
              <Avatar name={entry.member.name} avatar={entry.member.avatar} size={28} />
              <div className="place-card-review">
                <p className="place-card-reviewer">
                  <strong>{name}</strong>
                  <ScoreBadge score={entry.rating} label={`${name}'s score`} size="small" />
                </p>
                {entry.note && <p className="place-card-note">{entry.note}</p>}
              </div>
            </li>
          );
        })}
      </ul>
      {moreFriends > 0 && (
        <p className="meta">{moreFriends} more {moreFriends === 1 ? "friend" : "friends"} on the place's page</p>
      )}
      <div className="place-card-actions">
        <Link to={`/places/${place.id}`} className="button primary dark">Open</Link>
        <SaveButton placeId={place.id} look="button" />
      </div>
    </section>
  );
}

/** A place the group wants to go to but nobody has rated: its kind, who wants to go, and ways to find out more. */
function WishCard({ wish, onClose }: { wish: WishItem; onClose: () => void }) {
  const { session } = useGroupData();
  const { place } = wish;
  const kind = placeKindById(place.kind);
  return (
    <section className="place-panel place-card" aria-label={place.name}>
      <div className="place-card-main">
        <PlaceThumb photo={wishPhotos(wish)[0]} cuisine={place.cuisine} size={window.innerWidth > PHONE_WIDTH ? CARD_PHOTO : PHONE_CARD_PHOTO} />
        <div className="place-card-text">
          <h1>{place.name}</h1>
          <p className="meta">{[kind && `${kind.emoji} ${kind.label}`, "Nobody has been yet"].filter(Boolean).join(" · ")}</p>
          {(place.address || place.city) && <p className="meta">{[place.address, place.city].filter(Boolean).join(", ")}</p>}
        </div>
        <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
          <Icon name="close" size={18} />
        </button>
      </div>
      <ul className="place-card-reviews" aria-label="Who wants to go">
        {wish.wanters.map((item) => {
          const member = session.members.find((candidate) => candidate.id === item.memberId);
          const name = item.memberId === session.member.id ? "You" : (member?.name ?? "A friend");
          return (
            <li key={item.memberId}>
              <Avatar name={member?.name ?? name} avatar={member?.avatar} size={28} />
              <div className="place-card-review">
                <p className="place-card-reviewer">
                  <strong>{name}</strong>
                  <small className="meta">{item.memberId === session.member.id ? "want to go" : "wants to go"}</small>
                </p>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="wish-links">
        <Link to={`/places/${place.id}`} className="button secondary small">See full page</Link>
        <WebsiteLink place={place} />
        <a href={chatGptUrl(place)} target="_blank" rel="noopener noreferrer" className="button secondary small">Ask ChatGPT</a>
        <a href={googleMapsUrl(place)} target="_blank" rel="noopener noreferrer" className="button secondary small">Google Maps</a>
      </div>
      <div className="place-card-actions">
        <Link to={`/add?place=${place.id}&from=saved`} className="button primary dark">I went — rate it</Link>
        <SaveButton placeId={place.id} look="button" />
      </div>
    </section>
  );
}

// Kept outside the page so the filters and order are still set after opening a place's full page and coming
// back. They belong to one group, since a friend filter means nothing in another.
let lastView: { groupId: string; filters: MapFilters; order: PlaceOrder } | null = null;

/** The group's places on a map, with filters along the top and a list beside it; tapping a place shows its card. */
export function ExplorePage() {
  const { pins, places, here, locate, session, loadError, wishlist } = useGroupData();
  const [searchParams, setSearchParams] = useSearchParams();
  const [listOpen, setListOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const remembered = lastView?.groupId === session.group.id ? lastView : null;
  const [filters, setFilters] = useState(remembered?.filters ?? NO_FILTERS);
  const [order, setOrder] = useState<PlaceOrder>(remembered?.order ?? "top");
  const [view, setView] = useState<MapView | null>(null);
  const [highlightedPlaceId, setHighlightedPlaceId] = useState<string | null>(null);
  const [showAllRequest, setShowAllRequest] = useState(0);
  const selectedPlaceId = searchParams.get("place");
  // Worked out again only when what they depend on changes, not each time the map moves, so the pins stay put.
  const ranked = useMemo(
    () => orderPlaces(filterPlaces(places, filters, session.member.id), order, here),
    [places, filters, session.member.id, order, here],
  );
  // The card shows the filtered scores (friends only, say) when the place is in the filtered list.
  const selected =
    ranked.find((summary) => summary.place.id === selectedPlaceId) ?? places.find((summary) => summary.place.id === selectedPlaceId);
  const shownPins = useMemo(() => {
    const shown = pinsFromPlaces(ranked);
    // The chosen place stays on the map even when the filters would hide it.
    const selectedPin = pins.find((pin) => pin.place.id === selectedPlaceId);
    if (selectedPin && !shown.some((pin) => pin.place.id === selectedPlaceId)) shown.push(selectedPin);
    return shown;
  }, [ranked, pins, selectedPlaceId]);
  const { listed, outside } = placesInView(ranked, view);
  const selectedWish = selected ? undefined : wishlist.find((wish) => !wish.summary && wish.place.id === selectedPlaceId);
  const wishPins = useMemo(() => {
    const shown = filterWishes(wishlist, filters, session.member.id);
    // The chosen place stays on the map even when the filters would hide it.
    const chosen = wishlist.find((wish) => !wish.summary && wish.place.id === selectedPlaceId);
    if (chosen && !shown.includes(chosen)) shown.push(chosen);
    return wishPinsFor(shown, session.members);
  }, [wishlist, filters, session.member.id, session.members, selectedPlaceId]);

  function changeFilters(chosen: MapFilters) {
    lastView = { groupId: session.group.id, filters: chosen, order };
    setFilters(chosen);
  }

  function changeOrder(chosen: PlaceOrder) {
    lastView = { groupId: session.group.id, filters, order: chosen };
    setOrder(chosen);
  }

  function select(placeId: string | null) {
    setSearchParams(placeId ? { place: placeId } : {}, { replace: true });
  }

  // Filters open at the top of the list, so the list opens with them (and the place card gives way).
  function toggleFilters() {
    const opening = !filtersOpen;
    setFiltersOpen(opening);
    if (opening) {
      setListOpen(true);
      select(null);
    }
  }

  return (
    <div className="explore">
      <div className="explore-map">
        <LazyFoodMap
          pins={shownPins}
          here={here}
          selectedPlaceId={selectedPlaceId}
          onSelect={select}
          sidePanel
          onLocate={locate}
          onViewChange={(next) => setView((current) => (current && sameView(current, next) ? current : next))}
          highlightedPlaceId={highlightedPlaceId}
          showAllRequest={showAllRequest}
          wishes={wishPins}
        />
      </div>

      <MapChips filters={filters} onFilters={changeFilters} filtersOpen={filtersOpen} onToggleFilters={toggleFilters} />

      {selected ? (
        <PlaceCard summary={selected} onClose={() => select(null)} />
      ) : selectedWish ? (
        <WishCard wish={selectedWish} onClose={() => select(null)} />
      ) : (
        <PlaceList
          ranked={listed}
          outside={outside}
          onShowAll={() => setShowAllRequest((count) => count + 1)}
          onHighlight={setHighlightedPlaceId}
          order={order}
          onOrder={changeOrder}
          filters={filters}
          onFilters={changeFilters}
          open={listOpen || loadError !== null}
          onOpen={setListOpen}
          showFilters={filtersOpen}
          onSelect={select}
        />
      )}
    </div>
  );
}
