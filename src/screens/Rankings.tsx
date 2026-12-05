import { useState } from "react";
import { Link } from "react-router";
import { CUISINES, cuisineById } from "../../shared/cuisines.js";
import type { CuisineId } from "../../shared/cuisines.js";
import { formatRating, rankPlaces } from "../places.js";
import type { PlaceSummary } from "../places.js";

/** Places already switched to Top rated, for "See all" next to a ranking. */
export const TOP_RATED_LINK = "/places?sort=top";

// The top three get a gold, silver and bronze number.
const MEDALS = ["gold", "silver", "bronze"];

/** Ranked places as numbered rows that open each place's page. */
export function RankedList({ ranked, label }: { ranked: PlaceSummary[]; label: string }) {
  return (
    <ol className="ranking" aria-label={label}>
      {ranked.map((summary, index) => {
        const placeCuisine = cuisineById(summary.place.cuisine);
        const count = summary.friendCount;
        return (
          <li key={summary.place.id}>
            <Link to={`/places/${summary.place.id}`}>
              <span className={`rank ${MEDALS[index] ?? ""}`}>{index + 1}</span>
              <span className="ranking-name">
                <strong>{summary.place.name}</strong>
                <span>
                  {placeCuisine ? `${placeCuisine.emoji} ${placeCuisine.label} · ` : ""}
                  {count} {count === 1 ? "friend" : "friends"}
                  {summary.place.city && ` · ${summary.place.city}`}
                </span>
              </span>
              <span className="average" aria-label={`Average score ${formatRating(summary.averageRating)} out of 10`}>
                {formatRating(summary.averageRating)}
              </span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}

/** The group's places, best first, with a row of cuisines to rank just one kind of food. */
export function Rankings({ places }: { places: PlaceSummary[] }) {
  const [cuisine, setCuisine] = useState<CuisineId | null>(null);
  const cuisinesRated = CUISINES.filter((option) => places.some((summary) => summary.place.cuisine === option.id));
  const chip = (id: CuisineId | null, label: string) => (
    <button key={id ?? "all"} type="button" className={id === cuisine ? "filter-chip selected" : "filter-chip"} aria-pressed={id === cuisine} onClick={() => setCuisine(id)}>
      {label}
    </button>
  );

  return (
    <>
      {cuisinesRated.length > 1 && (
        <div className="filter-chips" role="group" aria-label="Cuisine">
          {chip(null, "All")}
          {cuisinesRated.map((option) => chip(option.id, `${option.emoji} ${option.label}`))}
        </div>
      )}
      <RankedList ranked={rankPlaces(places, cuisine)} label="Places, best first" />
    </>
  );
}
