/** Where the data a page needs stands. */
export type LoadState = "loading" | "failed" | "ready";

/** One piece of data a page needs: null while it is on its way, with the error message if it could not load. */
export interface LoadPart {
  data: unknown;
  error: string | null;
}

/** Failed when any piece could not load, loading while any piece is still on its way, otherwise ready. */
export function loadState(...parts: LoadPart[]): LoadState {
  if (parts.some((part) => part.error !== null)) return "failed";
  if (parts.some((part) => part.data === null)) return "loading";
  return "ready";
}
