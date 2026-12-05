import { pollClosed, pollTimeLeft } from "../../shared/polls.js";
import { useMemo } from "react";
import { Link, useNavigate } from "react-router";
import { CardGrid } from "../feed/CardGrid.js";
import { DiscoverySidebar } from "../feed/Discovery.js";
import { DISH_CARD_HEIGHT, DishCard } from "../feed/DishCard.js";
import { FriendsRow } from "../feed/FriendsRow.js";
import { InstallTip } from "../feed/InstallTip.js";
import { PickCard, WishNewsCard, pickCardHeight, wishCardHeight } from "../feed/PickCard.js";
import { QuickStartCard } from "../feed/QuickStartCard.js";
import { RecapCard } from "../feed/RecapCard.js";
import { useGroupData } from "../groupData.js";
import { homeNews, newsKey } from "../homeNews.js";
import { rankPlaces } from "../places.js";
import { wishPinsFor } from "../saved.js";
import { LazyFoodMap } from "../screens/LazyFoodMap.js";
import { RankedList, TOP_RATED_LINK } from "../screens/Rankings.js";
import { useMatchesMedia } from "../screenSize.js";
import { Icon } from "../shell/Icon.js";

// Placeholder heights while loading, in pixels, so the two columns look uneven like the real grid.
const SKELETON_COLUMNS = [[260, 220], [220, 260]];
// Screens wide enough for the side column; styles.css hides it at 1180px and below.
const DISCOVERY_SCREENS = "(min-width: 1181px)";
// How many places Home ranks before "See all".
const HOME_TOP_COUNT = 3;

/** Two columns of grey cards while the group's ratings load. */
export function FeedSkeleton() {
  return (
    <div className="pick-grid" aria-hidden="true">
      {SKELETON_COLUMNS.map((heights, column) => (
        <div key={column} className="pick-column">
          {heights.map((height, index) => <div key={index} className="pick-card skeleton" style={{ height }} />)}
        </div>
      ))}
    </div>
  );
}

/** A small map of the group's places at the top of Home; tapping it opens the full map. */
function HomeMap() {
  const { pins, here, wishlist, session } = useGroupData();
  const navigate = useNavigate();
  const wishes = useMemo(() => wishPinsFor(wishlist, session.members), [wishlist, session.members]);
  return (
    <div className="map-preview home-map">
      <LazyFoodMap
        pins={pins}
        wishes={wishes}
        here={here}
        selectedPlaceId={null}
        preview
        onSelect={(placeId) => navigate(placeId ? `/explore?place=${placeId}` : "/explore")}
      />
      <Link to="/explore" className="home-map-link">Open map <Icon name="arrow" size={14} /></Link>
    </div>
  );
}

/** Votes still open, at the top of Home, so nobody misses one. */
function OpenPolls() {
  const { polls, session } = useGroupData();
  const open = (polls ?? []).filter((poll) => !pollClosed(poll));
  if (open.length === 0) return null;
  return (
    <ul className="open-polls">
      {open.map((poll) => {
        const mine = poll.votes.some((vote) => vote.member.id === session.member.id);
        return (
          <li key={poll.id}>
            <Link to={`/votes/${poll.id}`} className="open-poll">
              <span className="open-poll-icon" aria-hidden="true">🗳️</span>
              <span className="place-row-text">
                <strong>{poll.question}</strong>
                <small>{poll.member.id === session.member.id ? "You" : poll.member.name} · {poll.options.length} places · {pollTimeLeft(poll)}</small>
              </span>
              <span className={mine ? "open-poll-cta done" : "open-poll-cta"}>{mine ? "Voted" : "Vote"}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** The group's three best places under the map on Home; "See all" opens the full ranking on Places. */
function HomeTopPlaces() {
  const { places } = useGroupData();
  if (places.length === 0) return null;
  return (
    <section className="home-top" aria-labelledby="home-top-title">
      <header className="feed-head">
        <h2 id="home-top-title"><Icon name="trophy" size={20} />Top places</h2>
        <Link to={TOP_RATED_LINK} className="panel-link">See all</Link>
      </header>
      <RankedList ranked={rankPlaces(places, null).slice(0, HOME_TOP_COUNT)} label="Top places" />
    </section>
  );
}

/** Home, the page the app opens on: the map and the top places, then everything new from friends, ratings and want-to-go adds together. */
export function HomePage() {
  const { session, entries, dishes, saved, loadError, reloadEntries } = useGroupData();
  // Narrower screens hide the side column (see styles.css), which has its own map; Home shows a map of its own there.
  const showsDiscovery = useMatchesMedia(DISCOVERY_SCREENS);
  const news = useMemo(() => homeNews(entries ?? [], dishes ?? [], saved ?? []), [entries, dishes, saved]);
  const memberById = (memberId: string) => session.members.find((member) => member.id === memberId);

  return (
    <div className="home-layout">
      <section className="feed" aria-label="New from friends">
        <FriendsRow />

        <InstallTip />

        <QuickStartCard />

        <RecapCard />

        <OpenPolls />

        {!showsDiscovery && <HomeMap />}

        {!showsDiscovery && <HomeTopPlaces />}

        <header className="feed-head">
          <h1>New from friends</h1>
          <Link to="/places" className="panel-link">All places</Link>
        </header>

        {loadError ? (
          <div className="state-card" role="alert">
            <p>{loadError}</p>
            <button type="button" className="button secondary" onClick={reloadEntries}>Try again</button>
          </div>
        ) : entries === null ? (
          <FeedSkeleton />
        ) : news.length === 0 ? (
          <div className="state-card">
            <p className="state-title">No reviews yet</p>
            <p>Rate a few places you love, then invite friends so their reviews show up here.</p>
            <div className="state-actions">
              <Link to="/quick-rate" className="button primary dark">Rate 3 places you love</Link>
              <Link to="/group" className="button secondary">Invite friends</Link>
            </div>
          </div>
        ) : (
          <CardGrid
            items={news}
            keyOf={newsKey}
            heightOf={(item) =>
              item.kind === "rating" ? pickCardHeight(item.entry) : item.kind === "dish" ? DISH_CARD_HEIGHT : wishCardHeight(item.saved)
            }
            render={(item) =>
              item.kind === "rating" ? (
                <PickCard entry={item.entry} myMemberId={session.member.id} />
              ) : item.kind === "dish" ? (
                <DishCard dish={item.dish} myMemberId={session.member.id} labeled />
              ) : (
                <WishNewsCard saved={item.saved} member={memberById(item.saved.memberId)} myMemberId={session.member.id} />
              )
            }
          />
        )}
      </section>

      {showsDiscovery && (
        <aside className="discovery" aria-label="Discover">
          <DiscoverySidebar />
        </aside>
      )}
    </div>
  );
}
