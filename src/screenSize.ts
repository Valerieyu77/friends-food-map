import { useEffect, useState } from "react";

/** Narrower than this is a phone: the place panel becomes a sheet at the bottom (see styles.css). */
export const PHONE_WIDTH = 760;

/** Whether the screen matches a media query, kept up to date as the window is resized or the phone turned. */
export function useMatchesMedia(query: string): boolean {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const list = window.matchMedia(query);
    const update = () => setMatches(list.matches);
    update();
    list.addEventListener("change", update);
    return () => list.removeEventListener("change", update);
  }, [query]);
  return matches;
}
