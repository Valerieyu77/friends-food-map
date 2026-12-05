import { describe, expect, it } from "vitest";
import { locationAllowed } from "./location.js";

/** A browser whose answer to "may this site read the location?" is `state`. */
function permissionsSaying(state: PermissionState) {
  return { query: async () => ({ state }) as PermissionStatus };
}

describe("locationAllowed", () => {
  it("is true only when the person already said yes, so opening the app never asks", async () => {
    expect(await locationAllowed(permissionsSaying("granted"))).toBe(true);
    expect(await locationAllowed(permissionsSaying("prompt"))).toBe(false);
    expect(await locationAllowed(permissionsSaying("denied"))).toBe(false);
  });

  it("is false when the browser cannot tell", async () => {
    expect(await locationAllowed(undefined)).toBe(false);
    expect(await locationAllowed({ query: async () => Promise.reject(new TypeError("geolocation is not a permission here")) })).toBe(false);
  });
});
