import type { Coordinates } from "../shared/distance.js";

const LOCATION_TIMEOUT_MILLISECONDS = 10_000;
const REUSE_LOCATION_MILLISECONDS = 5 * 60 * 1000;

/**
 * Asks the browser where the phone is. Resolves to undefined when location is off,
 * denied, or unavailable (iPhone only allows it on https pages), so search still works without it.
 */
/**
 * Whether the browser already lets this site read the location, so asking for it shows no prompt. False when the
 * person has not answered yet, said no, or the browser cannot tell.
 */
export async function locationAllowed(
  permissions: Pick<Permissions, "query"> | undefined = navigator.permissions,
): Promise<boolean> {
  try {
    return (await permissions?.query({ name: "geolocation" }))?.state === "granted";
  } catch {
    return false;
  }
}

export function findCurrentLocation(): Promise<Coordinates | undefined> {
  if (!window.isSecureContext || !("geolocation" in navigator)) return Promise.resolve(undefined);
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({ lat: position.coords.latitude, lon: position.coords.longitude }),
      () => resolve(undefined),
      { enableHighAccuracy: false, timeout: LOCATION_TIMEOUT_MILLISECONDS, maximumAge: REUSE_LOCATION_MILLISECONDS },
    );
  });
}
