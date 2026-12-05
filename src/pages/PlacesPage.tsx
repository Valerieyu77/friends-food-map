import { Link, useSearchParams } from "react-router";
import { CardGrid } from "../feed/CardGrid.js";
import { PickCard, pickCardHeight } from "../feed/PickCard.js";
import { useGroupData } from "../groupData.js";
import { Rankings } from "../screens/Rankings.js";
import { Icon } from "../shell/Icon.js";
import { FeedSkeleton } from "./HomePage.js";

/**
 * Places: the group's restaurant ratings, newest first, or (`?sort=top`) every place ranked best first,
 * with the map a tap away.
 */
export function PlacesPage() {
  const { session, entries, places, loadError, reloadEntries } = useGroupData();
  const [searchParams, setSearchParams] = useSearchParams();
  const topRated = searchParams.get("sort") === "top";
  const choose = (top: boolean) => setSearchParams(top ? { sort: "top" } : {}, { replace: true });

  return (
    <div className="home-layout">
      <section className="feed" aria-label="Places friends rated">
        <header className="feed-head">
          <h1>Places</h1>
          <Link to="/explore" className="pill-link"><Icon name="map" size={16} />Map</Link>
        </header>

        <div className="segmented" role="group" aria-label="Order">
          <button type="button" className={topRated ? "" : "selected"} aria-pressed={!topRated} onClick={() => choose(false)}>Newest</button>
          <button type="button" className={topRated ? "selected" : ""} aria-pressed={topRated} onClick={() => choose(true)}>
            <Icon name="trophy" size={16} />Top rated
          </button>
        </div>

        {loadError ? (
          <div className="state-card" role="alert">
            <p>{loadError}</p>
            <button type="button" className="button secondary" onClick={reloadEntries}>Try again</button>
          </div>
        ) : entries === null ? (
          <FeedSkeleton />
        ) : entries.length === 0 ? (
          <div className="state-card">
            <p className="state-title">No places rated yet</p>
            <p>Rate a place you went to, and your friends' ratings show up here too.</p>
            <div className="state-actions">
              <Link to="/add" className="button primary dark">Rate a place</Link>
            </div>
          </div>
        ) : topRated ? (
          <Rankings places={places} />
        ) : (
          <CardGrid
            items={entries}
            keyOf={(entry) => entry.id}
            heightOf={pickCardHeight}
            render={(entry) => <PickCard entry={entry} myMemberId={session.member.id} />}
          />
        )}
      </section>
    </div>
  );
}
