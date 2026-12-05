/** What kind of place it is, beside its cuisine: a sit-down meal, a coffee, a dessert, a drink at a bar. */
export const PLACE_KINDS = [
  { id: "restaurant", label: "Restaurant", emoji: "🍽️" },
  { id: "brunch", label: "Brunch", emoji: "🥞" },
  { id: "quick-bite", label: "Quick bite", emoji: "🌯" },
  { id: "cafe", label: "Café", emoji: "☕" },
  { id: "drinks", label: "Drinks", emoji: "🧋" },
  { id: "dessert", label: "Dessert", emoji: "🍰" },
  { id: "bar", label: "Bar", emoji: "🍸" },
  { id: "other", label: "Other", emoji: "📍" },
] as const;

export type PlaceKind = (typeof PLACE_KINDS)[number]["id"];

export function isPlaceKind(value: unknown): value is PlaceKind {
  return PLACE_KINDS.some((kind) => kind.id === value);
}

export function placeKindById(id: string | null | undefined) {
  return PLACE_KINDS.find((kind) => kind.id === id);
}

// OpenStreetMap's tags for food and drink, as the place search reports them (key=value), and the kind each means.
// Brunch has no tag of its own, so it is only ever chosen by hand.
const KIND_BY_TAG: Record<string, PlaceKind> = {
  "amenity=restaurant": "restaurant",
  "amenity=fast_food": "quick-bite",
  "amenity=food_court": "quick-bite",
  "amenity=cafe": "cafe",
  "shop=coffee": "cafe",
  "shop=tea": "drinks",
  "shop=beverages": "drinks",
  "amenity=ice_cream": "dessert",
  "shop=bakery": "dessert",
  "shop=pastry": "dessert",
  "shop=confectionery": "dessert",
  "shop=chocolate": "dessert",
  "amenity=bar": "bar",
  "amenity=pub": "bar",
  "amenity=biergarten": "bar",
  "amenity=nightclub": "bar",
};

/** A first guess at the kind from the map's tags; undefined when the tags say nothing about food or drink. */
export function kindFromMapTags(key: string | undefined, value: string | undefined): PlaceKind | undefined {
  return key && value ? KIND_BY_TAG[`${key}=${value}`] : undefined;
}
