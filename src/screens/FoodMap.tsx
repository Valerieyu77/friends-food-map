import { LngLatBounds, Map as MapLibreMap, Marker, NavigationControl, setWorkerUrl } from "maplibre-gl";
import type { LngLatBoundsLike, MapLayerMouseEvent, PaddingOptions, StyleSpecification } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import mapWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { useEffect, useRef, useState } from "react";
import type { Coordinates } from "../../shared/distance.js";
import { placeKindById } from "../../shared/placeKinds.js";
import type { Member, Place } from "../../shared/types.js";
import { groupNearby } from "../clusters.js";
import type { MapView } from "../mapFilters.js";
import { MAP_STYLE_URL, warmStyle } from "../mapStyle.js";
import { bestScore, friendCountLabel, starScore } from "../pinLabels.js";
import { formatRating, friendScores, placesBounds, spotsBounds } from "../places.js";
import type { PlacePin } from "../places.js";
import { PHONE_WIDTH } from "../screenSize.js";
import { US_STATES, boundsOf } from "../usStates.js";
import { avatarElement } from "./Avatar.js";

// The default for maps without want-to-go places; one shared list, so it never looks like new pins.
const NO_WISHES: WishPin[] = [];

// The map library finds its helper worker next to its own file, which a bundler moves; point it at the bundled copy.
setWorkerUrl(mapWorkerUrl);

// The place panel covers the right side on wide screens and the bottom on phones (see styles.css).
const PANEL_WIDTH = 416;
// The filter buttons along the top of the map, and the height of a pin above its point.
const MAP_BUTTONS_HEIGHT = 56;
const PIN_HEIGHT = 40;
// Room kept around the group's places when the map opens on them: about half a pin's width, so a pin near the edge
// still shows whole, and enough below for its friend count.
const PLACES_PADDING = 68;

/** Shifts a chosen place so it stays visible beside or above the panel. */
function panelOffset(): [number, number] {
  if (window.innerWidth > PHONE_WIDTH) return [-PANEL_WIDTH / 2, 0];
  // The card covers the bottom of the map, so the pin goes in the middle of what still shows above it.
  const cardHeight = document.querySelector<HTMLElement>(".place-card")?.offsetHeight ?? window.innerHeight * 0.6;
  return [0, (MAP_BUTTONS_HEIGHT + PIN_HEIGHT - cardHeight) / 2];
}

// The lower 48 states: the map always opens here, so friends' places far away are in view from the start.
const UNITED_STATES: LngLatBoundsLike = [
  [-124.8, 24.5],
  [-66.9, 49.4],
];
const COUNTRY_PADDING = 24;
const PREVIEW_PADDING = 6;
const NEARBY_ZOOM = 13;
const PLACE_ZOOM = 12;
// Zoomed in this far (a few streets on screen), every place gets its own pin, even one next door to another.
const SEPARATE_PINS_ZOOM = 17;
// Zoomed out further than this, tapping a state zooms into it.
const STATE_PICKING_MAX_ZOOM = 5;
const STATE_PADDING = 40;
const STATE_HIGHLIGHT = "#fbeae5";
const STATE_OUTLINE = "#d5ccc0";
// Pins closer than this on screen would overlap, so they merge into one bubble with a count.
// Pins carry friends' faces, a star and a friend count under them, so they need more room than the bare score did.
const PIN_OVERLAP_PIXELS = 72;
// A pin shows this many faces of the friends who rated the place, then "+2" for the rest.
const PIN_FACES = 3;
const PIN_FACE_SIZE = 20;
// How long "Location is off" stays on the map after a tap on Show where I am.
const LOCATE_NOTE_MILLISECONDS = 5000;

/** A place on the group's want-to-go list that nobody has rated yet, with the people who want to go. */
export interface WishPin {
  place: Place & { lat: number; lon: number };
  wanters: Member[];
}

interface FoodMapProps {
  pins: PlacePin[];
  here: Coordinates | undefined;
  selectedPlaceId: string | null;
  onSelect: (placeId: string | null) => void;
  /** A small map that cannot be moved and has no buttons; tapping it calls `onSelect`. */
  preview?: boolean;
  /** A panel always covers the right side on wide screens, so the whole country is framed to its left. */
  sidePanel?: boolean;
  /** Asks where the phone is, for "Show where I am"; without it, that button appears only once `here` is known. */
  onLocate?: () => Promise<Coordinates | undefined>;
  /** Told what part of the map can be seen whenever it stops moving, so a list can follow it. */
  onViewChange?: (view: MapView) => void;
  /** A place to pick out on the map, such as the list row under the mouse. */
  highlightedPlaceId?: string | null;
  /** Each time this number goes up, the map moves to show all of `pins` again. */
  showAllRequest?: number;
  /** Places the group wants to go to but nobody has rated, drawn as white bookmark pins. */
  wishes?: WishPin[];
  /** Spots to fit in view instead of the pins, again each time `key` changes, such as one list's places. */
  frame?: { key: string; spots: Coordinates[] };
  /** With `preview`: the small map can still be dragged and pinched, for a page where it is the main way to look around. */
  movable?: boolean;
  /** Pins without the line under them ("2 friends", "Want to go"), where that is already clear and they would crowd. */
  bare?: boolean;
}

/** Room around the group's places: clear of the filter buttons, the pins' own height, and the panel or the list's sheet. */
function placesPadding(sidePanel: boolean): PaddingOptions {
  const top = MAP_BUTTONS_HEIGHT + PIN_HEIGHT;
  if (window.innerWidth > PHONE_WIDTH) {
    return { top, bottom: PLACES_PADDING, left: PLACES_PADDING, right: PLACES_PADDING + (sidePanel ? PANEL_WIDTH : 0) };
  }
  const sheetHeight = document.querySelector<HTMLElement>(".place-panel")?.offsetHeight ?? 0;
  return { top, bottom: sheetHeight + PLACES_PADDING / 2, left: PLACES_PADDING, right: PLACES_PADDING };
}

/** The part of the map that can be seen: on wide screens the list or card covers its right side. */
function visibleView(target: MapLibreMap, sidePanel: boolean): MapView {
  const canvas = target.getCanvas();
  const width = canvas.clientWidth - (sidePanel && window.innerWidth > PHONE_WIDTH ? PANEL_WIDTH : 0);
  const northWest = target.unproject([0, 0]);
  const southEast = target.unproject([Math.max(width, 0), canvas.clientHeight]);
  return { west: northWest.lng, north: northWest.lat, east: southEast.lng, south: southEast.lat };
}

function countryPaddingFor(preview: boolean, sidePanel: boolean): number | PaddingOptions {
  if (preview) return PREVIEW_PADDING;
  if (sidePanel && window.innerWidth > PHONE_WIDTH) {
    return { top: COUNTRY_PADDING, bottom: COUNTRY_PADDING, left: COUNTRY_PADDING, right: COUNTRY_PADDING + PANEL_WIDTH };
  }
  return COUNTRY_PADDING;
}

export function FoodMap({
  pins,
  here,
  selectedPlaceId,
  onSelect,
  preview = false,
  sidePanel = false,
  onLocate,
  onViewChange,
  highlightedPlaceId = null,
  showAllRequest = 0,
  wishes = NO_WISHES,
  frame,
  movable = false,
  bare = false,
}: FoodMapProps) {
  const countryPadding = countryPaddingFor(preview, sidePanel);
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  const markers = useRef<Marker[]>([]);
  const hereMarker = useRef<Marker | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const onViewChangeRef = useRef(onViewChange);
  onViewChangeRef.current = onViewChange;

  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locateFailed, setLocateFailed] = useState(false);
  // Changes whenever the zoom does, so nearby pins are merged or split again.
  const [zoom, setZoom] = useState(0);

  useEffect(() => {
    let created: MapLibreMap | undefined;
    let cancelled = false;
    fetch(MAP_STYLE_URL)
      .then((response) => {
        if (!response.ok) throw new Error(`Map style failed with status ${response.status}`);
        return response.json() as Promise<StyleSpecification>;
      })
      .then((style) => {
        if (cancelled) return;
        created = createMap(warmStyle(style));
      })
      .catch(() => {
        if (!cancelled) setMapError(true);
      });
    return () => {
      cancelled = true;
      created?.remove();
      map.current = null;
    };
  }, []);

  function createMap(style: StyleSpecification): MapLibreMap {
    const created = new MapLibreMap({
      container: container.current!,
      style,
      bounds: UNITED_STATES,
      fitBoundsOptions: { padding: countryPadding },
      attributionControl: { compact: true },
      interactive: !preview || movable,
      // A small map in a page: the mouse wheel scrolls the page, and the map does not tilt or turn.
      ...(preview && movable ? { scrollZoom: false, dragRotate: false, pitchWithRotate: false, touchPitch: false } : {}),
    });
    if (preview && movable) {
      created.touchZoomRotate.disableRotation();
      created.addControl(new NavigationControl({ showCompass: false }), "top-right");
    }
    created.once("load", () => {
      // Start with the map credits folded into the small "i" button so they don't cover the app's buttons.
      container.current?.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show");
      addTappableStates(created);
    });
    created.on("click", () => onSelectRef.current(null));
    // A preview cannot be dragged, so any tap on it means "open the full map".
    if (preview && !movable) container.current?.addEventListener("click", () => onSelectRef.current(null));
    created.on("zoomend", () => setZoom(created.getZoom()));
    created.on("moveend", () => onViewChangeRef.current?.(visibleView(created, sidePanel)));
    map.current = created;
    setMapReady(true);
    return created;
  }

  // One pin per place, with the faces of friends who rated it and the group's average score; pins that would overlap merge into a count.
  useEffect(() => {
    const current = map.current;
    if (!current) return;
    for (const marker of markers.current) marker.remove();
    const selected = pins.find((pin) => pin.place.id === selectedPlaceId);
    const others = pins.filter((pin) => pin !== selected);
    const groups =
      current.getZoom() >= SEPARATE_PINS_ZOOM
        ? others.map((pin) => [pin])
        : groupNearby(
            others.map((pin) => ({ ...current.project([pin.place.lon, pin.place.lat]), item: pin })),
            PIN_OVERLAP_PIXELS,
          );
    if (selected) groups.push([selected]);
    markers.current = groups.map((group) =>
      (group.length === 1 ? placeMarker(group[0], group[0] === selected) : groupMarker(current, group)).addTo(current),
    );
    // Want-to-go places are few, so they are not merged; each keeps its own bookmark pin.
    for (const wish of wishes) markers.current.push(wishMarker(wish, wish.place.id === selectedPlaceId).addTo(current));
  }, [pins, wishes, selectedPlaceId, highlightedPlaceId, mapReady, zoom]);

  /** A white pin for a place nobody has been to: the faces of who wants to go and its kind, with "Want to go" under it. */
  function wishMarker(wish: WishPin, isSelected: boolean): Marker {
    const element = document.createElement("button");
    element.type = "button";
    element.className = isSelected ? "pin wish selected" : wish.place.id === highlightedPlaceId ? "pin wish highlighted" : "pin wish";
    const faces = document.createElement("span");
    faces.className = "pin-faces";
    for (const member of wish.wanters.slice(0, PIN_FACES)) faces.append(avatarElement(member.name, member.avatar, PIN_FACE_SIZE));
    const kind = placeKindById(wish.place.kind);
    const label = document.createElement("span");
    label.textContent = kind ? kind.emoji : "🔖";
    const tag = document.createElement("span");
    tag.className = "pin-count";
    tag.textContent = kind ? `Want to go · ${kind.label}` : "Want to go";
    element.append(faces, label);
    if (!bare) element.append(tag);
    element.setAttribute(
      "aria-label",
      `${wish.place.name}, ${kind ? `${kind.label}, ` : ""}on the want-to-go list of ${wish.wanters.map((member) => member.name).join(", ")}`,
    );
    element.addEventListener("click", (event) => {
      event.stopPropagation();
      onSelectRef.current(wish.place.id);
    });
    return new Marker({ element, anchor: "bottom" }).setLngLat([wish.place.lon, wish.place.lat]);
  }

  function placeMarker(pin: PlacePin, isSelected: boolean): Marker {
    const element = document.createElement("button");
    element.type = "button";
    element.className = isSelected ? "pin selected" : pin.place.id === highlightedPlaceId ? "pin highlighted" : "pin";
    const scores = friendScores(pin);
    const faces = document.createElement("span");
    faces.className = "pin-faces";
    for (const { member } of scores.slice(0, PIN_FACES)) faces.append(avatarElement(member.name, member.avatar, PIN_FACE_SIZE));
    if (scores.length > PIN_FACES) {
      const more = document.createElement("span");
      more.className = "pin-more";
      more.textContent = `+${scores.length - PIN_FACES}`;
      faces.append(more);
    }
    const average = document.createElement("span");
    average.textContent = starScore(pin.averageRating);
    // Under the pin's point: how many friends the score comes from.
    const friendCount = document.createElement("span");
    friendCount.className = "pin-count";
    friendCount.textContent = friendCountLabel(pin.friendCount);
    element.append(faces, average);
    if (!bare) element.append(friendCount);
    const byFriend = scores.map(({ member, rating }) => `${member.name} ${formatRating(rating)}`).join(", ");
    element.title = byFriend;
    element.setAttribute(
      "aria-label",
      `${pin.place.name}, group score ${formatRating(pin.averageRating)} from ${friendCountLabel(pin.friendCount)}. ${byFriend}`,
    );
    element.addEventListener("click", (event) => {
      event.stopPropagation();
      onSelectRef.current(pin.place.id);
    });
    return new Marker({ element, anchor: "bottom" }).setLngLat([pin.place.lon, pin.place.lat]);
  }

  function groupMarker(current: MapLibreMap, group: PlacePin[]): Marker {
    const bounds = new LngLatBounds();
    for (const pin of group) bounds.extend([pin.place.lon, pin.place.lat]);
    const element = document.createElement("button");
    element.type = "button";
    element.className = "pin-group";
    const count = document.createElement("span");
    count.className = "pin-group-count";
    count.textContent = String(group.length);
    const best = document.createElement("span");
    best.className = "pin-group-best";
    best.textContent = starScore(bestScore(group));
    element.append(count, best);
    element.setAttribute(
      "aria-label",
      `${group.length} places here, the best scored ${formatRating(bestScore(group))}. Tap to zoom in.`,
    );
    element.addEventListener("click", (event) => {
      event.stopPropagation();
      // Zooms in until the places fit apart; places next door may need street level before their pins separate.
      current.fitBounds(bounds, { padding: STATE_PADDING * 2, maxZoom: SEPARATE_PINS_ZOOM, duration: 600 });
    });
    return new Marker({ element }).setLngLat(bounds.getCenter());
  }

  // The map opens on the group's places rather than the whole country, once they have loaded. A place chosen
  // on the way in (from a place's Map button) is shown close up instead, below.
  const framedPlaces = useRef(false);
  useEffect(() => {
    const current = map.current;
    if (!current || frame || pins.length === 0 || framedPlaces.current) return;
    framedPlaces.current = true;
    if (selectedPlaceId !== null) return;
    current.fitBounds(
      placesBounds(pins),
      preview
        ? { padding: 36, maxZoom: PLACE_ZOOM - 1, duration: 0 }
        : { padding: placesPadding(sidePanel), maxZoom: NEARBY_ZOOM, duration: 0 },
    );
  }, [preview, sidePanel, pins, selectedPlaceId, mapReady]);

  // Spots chosen by the page, framed close enough to read the streets around them.
  const framedOnce = useRef(false);
  useEffect(() => {
    const current = map.current;
    if (!current || !frame || frame.spots.length === 0) return;
    current.fitBounds(spotsBounds(frame.spots), {
      // Pins stand above their spot and are about as wide as a thumb, so the edges keep room for them.
      padding: preview ? { top: PIN_HEIGHT + 16, bottom: 16, left: 48, right: 48 } : placesPadding(sidePanel),
      maxZoom: NEARBY_ZOOM,
      duration: framedOnce.current ? 600 : 0,
    });
    framedOnce.current = true;
    // Only a new key moves the map; the same spots arriving again do not.
  }, [frame?.key, mapReady]);

  // Your own blue dot.
  useEffect(() => {
    const current = map.current;
    if (!current || !here) return;
    if (!hereMarker.current) {
      const dot = document.createElement("div");
      dot.className = "here-dot";
      hereMarker.current = new Marker({ element: dot }).setLngLat([here.lon, here.lat]).addTo(current);
    } else {
      hereMarker.current.setLngLat([here.lon, here.lat]);
    }
  }, [here, mapReady]);

  // Bring a chosen place close up, clear of the place panel. Only a newly chosen place does this, not each new list
  // of pins: the list follows the map, so moving the map for every list would keep the two moving each other.
  const chosen = pins.find((candidate) => candidate.place.id === selectedPlaceId) ?? wishes.find((wish) => wish.place.id === selectedPlaceId);
  const chosenLon = chosen?.place.lon;
  const chosenLat = chosen?.place.lat;
  useEffect(() => {
    const current = map.current;
    if (chosenLon === undefined || chosenLat === undefined || !current) return;
    current.easeTo({
      center: [chosenLon, chosenLat],
      zoom: Math.max(current.getZoom(), PLACE_ZOOM),
      // A small map has no panel over it; the pin stands above its spot, so the spot goes a little below the middle.
      offset: preview ? [0, PIN_HEIGHT / 2] : panelOffset(),
      duration: 600,
    });
  }, [selectedPlaceId, chosenLon, chosenLat, mapReady, preview]);

  // The note that location is off goes away by itself after a few seconds.
  useEffect(() => {
    if (!locateFailed) return;
    const timer = window.setTimeout(() => setLocateFailed(false), LOCATE_NOTE_MILLISECONDS);
    return () => window.clearTimeout(timer);
  }, [locateFailed]);

  function centerOn(spot: Coordinates) {
    map.current?.easeTo({ center: [spot.lon, spot.lat], zoom: NEARBY_ZOOM, duration: 500 });
  }

  /** Asks where the phone is (the browser's prompt shows the first time, straight from this tap), then goes there. */
  async function showWhereIAm() {
    if (!onLocate) {
      if (here) centerOn(here);
      return;
    }
    setLocating(true);
    setLocateFailed(false);
    const found = await onLocate();
    setLocating(false);
    if (found) centerOn(found);
    else setLocateFailed(true);
  }

  // "Show all": frame every pin again, as when the map opened on the group's places.
  useEffect(() => {
    const current = map.current;
    if (!current || showAllRequest === 0 || pins.length === 0) return;
    current.fitBounds(placesBounds(pins), { padding: placesPadding(sidePanel), maxZoom: NEARBY_ZOOM, duration: 600 });
    // Only a new request moves the map, not the pins changing afterwards, so pins are left out of the dependencies.
  }, [showAllRequest]);

  function showWholeCountry() {
    onSelectRef.current(null);
    map.current?.fitBounds(UNITED_STATES, { padding: countryPadding, duration: 700 });
  }

  return (
    <>
      <div ref={container} className="map" />
      {mapError && <p className="floating-card map-error">The map could not load. Check your connection and reopen the app.</p>}
      {mapReady && !preview && (
        <button type="button" className="round-button whole-country" aria-label="Show the whole country" onClick={showWholeCountry}>
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
          </svg>
        </button>
      )}
      {locateFailed && (
        <p className="floating-card locate-note" role="status">
          Location is off. To see where you are, allow location for this site in your phone's settings.
        </p>
      )}
      {(onLocate || here) && !preview && (
        <button
          type="button"
          className="round-button locate"
          aria-label="Show where I am"
          aria-busy={locating}
          disabled={locating}
          onClick={() => void showWhereIAm()}
        >
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
          </svg>
        </button>
      )}
    </>
  );
}

/** Soft state outlines, and on the country view a state that lights up under the pointer and zooms in when tapped. */
function addTappableStates(target: MapLibreMap) {
  target.addSource("us-states", { type: "geojson", data: US_STATES, generateId: true });
  const firstLabelLayer = target.getStyle().layers.find((layer) => layer.type === "symbol")?.id;
  target.addLayer(
    {
      id: "us-states",
      type: "fill",
      source: "us-states",
      maxzoom: STATE_PICKING_MAX_ZOOM,
      paint: {
        "fill-color": STATE_HIGHLIGHT,
        "fill-opacity": ["case", ["boolean", ["feature-state", "hover"], false], 0.5, 0],
      },
    },
    firstLabelLayer,
  );
  target.addLayer(
    { id: "us-state-lines", type: "line", source: "us-states", paint: { "line-color": STATE_OUTLINE, "line-width": 1.2 } },
    firstLabelLayer,
  );
  let hovered: string | number | undefined;
  const setHovered = (id: string | number | undefined) => {
    if (hovered !== undefined) target.setFeatureState({ source: "us-states", id: hovered }, { hover: false });
    hovered = id;
    if (id !== undefined) target.setFeatureState({ source: "us-states", id }, { hover: true });
    target.getCanvas().style.cursor = id === undefined ? "" : "pointer";
  };
  target.on("mousemove", "us-states", (event: MapLayerMouseEvent) => setHovered(event.features?.[0]?.id));
  target.on("mouseleave", "us-states", () => setHovered(undefined));
  target.on("click", "us-states", (event: MapLayerMouseEvent) => {
    const name: unknown = event.features?.[0]?.properties.name;
    const state = US_STATES.features.find((candidate) => candidate.properties.name === name);
    if (!state) return;
    setHovered(undefined);
    target.fitBounds(boundsOf(state.geometry), { padding: STATE_PADDING, duration: 700 });
  });
}
