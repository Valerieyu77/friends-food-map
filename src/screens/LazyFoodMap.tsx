import { Suspense, lazy } from "react";
import type { ComponentProps } from "react";
import type { FoodMap as FoodMapComponent } from "./FoodMap.js";

// The map library is over a megabyte, so it is downloaded the first time a map is shown, not with the app.
const FoodMap = lazy(() => import("./FoodMap.js").then((module) => ({ default: module.FoodMap })));

/** The map, loaded on demand; its spot shows the map's plain background until it arrives. */
export function LazyFoodMap(props: ComponentProps<typeof FoodMapComponent>) {
  return (
    <Suspense fallback={<div className="map" aria-label="Loading the map" />}>
      <FoodMap {...props} />
    </Suspense>
  );
}
