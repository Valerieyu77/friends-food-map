import { milesBetween } from "../shared/distance.js";
import type { Coordinates } from "../shared/distance.js";
import type { WishItem } from "./saved.js";

/** A want-to-go place and how far it is in a straight line; places with no coordinates have no distance. */
export interface NearbyWish {
  wish: WishItem;
  miles?: number;
}

/** Closest first, unknown last; two unknowns keep their order. */
function compareMiles(first = Number.MAX_VALUE, second = Number.MAX_VALUE): number {
  return first - second;
}

/** The list with the closest to `here` first; places with no coordinates come last. */
export function nearbyWishes(wishes: WishItem[], here: Coordinates): NearbyWish[] {
  return wishes
    .map((wish) => {
      const { lat, lon } = wish.place;
      return lat !== undefined && lon !== undefined ? { wish, miles: milesBetween(here, { lat, lon }) } : { wish };
    })
    .sort((first, second) => compareMiles(first.miles, second.miles));
}
