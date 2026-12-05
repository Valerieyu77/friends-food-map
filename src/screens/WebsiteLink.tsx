import type { Place } from "../../shared/types.js";

/** The place's own website, when the restaurant data has one. */
export function WebsiteLink({ place }: { place: Place }) {
  if (!place.website) return null;
  return (
    <a href={place.website} target="_blank" rel="noopener noreferrer" className="button secondary small">
      Website
    </a>
  );
}
