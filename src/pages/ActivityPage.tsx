import { useEffect, useState } from "react";
import { Link } from "react-router";
import { stickerUrl } from "../../shared/avatars.js";
import { verdictText } from "../../shared/cookedDishes.js";
import { REACTIONS } from "../../shared/reactions.js";
import { ACTIVITY_DAYS, isNew } from "../activity.js";
import { PlaceThumb } from "../feed/PlaceThumb.js";
import type { ActivityItem } from "../activity.js";
import { useGroupData } from "../groupData.js";
import { formatRating } from "../places.js";
import { Avatar } from "../screens/Avatar.js";
import { timeAgo } from "../time.js";

const SKELETON_ROWS = 4;

/** Who did it, what it says, where it opens, and its picture. */
function describe(item: ActivityItem) {
  switch (item.kind) {
    case "rating":
      return {
        who: item.entry.member,
        link: `/places/${item.entry.place.id}`,
        photo: item.entry.photoUrls[0],
        cuisine: item.entry.place.cuisine,
        text: <>rated <strong>{item.entry.place.name}</strong> {formatRating(item.entry.rating)}/10</>,
      };
    case "dish":
      return {
        who: item.dish.member,
        link: `/kitchen/${item.dish.id}`,
        photo: item.dish.photoUrls[0],
        cuisine: item.dish.cuisine,
        text: <>cooked <strong>{item.dish.name}</strong> · {verdictText(item.dish.verdict)}</>,
      };
    case "reaction":
    case "dish-reaction": {
      const reaction = REACTIONS.find((candidate) => candidate.id === item.reaction.reaction);
      const sticker = reaction && (
        <img className="activity-sticker" src={stickerUrl(reaction.sticker)} alt={reaction.label} title={reaction.label} width={22} height={22} />
      );
      return item.kind === "reaction"
        ? {
            who: item.reaction.member,
            link: `/places/${item.entry.place.id}`,
            photo: item.entry.photoUrls[0],
            cuisine: item.entry.place.cuisine,
            text: <>reacted {sticker} to your review of <strong>{item.entry.place.name}</strong></>,
          }
        : {
            who: item.reaction.member,
            link: `/kitchen/${item.dish.id}`,
            photo: item.dish.photoUrls[0],
            cuisine: item.dish.cuisine,
            text: <>reacted {sticker} to your dish <strong>{item.dish.name}</strong></>,
          };
    }
    case "learn":
      return {
        who: item.member,
        link: `/kitchen/${item.dish.id}`,
        photo: item.dish.photoUrls[0],
        cuisine: item.dish.cuisine,
        text: <>wants to learn your <strong>{item.dish.name}</strong>. Add how to make it.</>,
      };
    case "recipe":
      return {
        who: item.dish.member,
        link: `/kitchen/${item.dish.id}`,
        photo: item.dish.photoUrls[0],
        cuisine: item.dish.cuisine,
        text: <>shared how to make <strong>{item.dish.name}</strong></>,
      };
    case "poll":
      return {
        who: item.poll.member,
        link: `/votes/${item.poll.id}`,
        photo: undefined,
        cuisine: item.poll.options[0]?.cuisine,
        text: <>started a vote: <strong>{item.poll.question}</strong></>,
      };
    case "version":
      return {
        who: item.dish.member,
        link: `/kitchen/${item.dish.id}`,
        photo: item.dish.photoUrls[0],
        cuisine: item.dish.cuisine,
        text: <>made your <strong>{item.original.name}</strong> too</>,
      };
  }
}

function ActivityRow({ item, fresh }: { item: ActivityItem; fresh: boolean }) {
  const { who, link, photo, cuisine, text } = describe(item);
  return (
    <li>
      <Link to={link} className={fresh ? "activity-row new" : "activity-row"}>
        <span className="activity-dot" aria-hidden="true" />
        <Avatar name={who.name} avatar={who.avatar} size={44} />
        <span className="activity-text">
          <span>
            <strong>{who.name}</strong> {text}
          </span>
          <small>
            {fresh && <span className="new-label">New · </span>}
            {timeAgo(item.at)}
          </small>
        </span>
        <PlaceThumb photo={photo} cuisine={cuisine} size={48} />
      </Link>
    </li>
  );
}

function ActivityList({ items, seenAt }: { items: ActivityItem[]; seenAt: string | undefined }) {
  return (
    <ul className="activity-list">
      {items.map((item) => <ActivityRow key={item.id} item={item} fresh={isNew(item, seenAt)} />)}
    </ul>
  );
}

/** Friends' new ratings and dishes, and what friends did with yours. Opening it clears the bell's red dot. */
export function ActivityPage() {
  const { activity, activitySeenAt, newActivityCount, markActivitySeen, entries, loadError, reloadEntries } = useGroupData();
  // What counts as new is fixed when the page opens, so items stay marked while you read them.
  const [seenBefore] = useState(activitySeenAt);
  useEffect(() => {
    if (newActivityCount > 0) markActivitySeen();
  }, [newActivityCount, markActivitySeen]);

  const fresh = activity.filter((item) => isNew(item, seenBefore));
  const earlier = activity.filter((item) => !isNew(item, seenBefore));

  return (
    <div className="page-narrow">
      <header className="page-header">
        <h1 className="display">Activity</h1>
      </header>
      {loadError ? (
        <div className="state-card" role="alert">
          <p>{loadError}</p>
          <button type="button" className="button secondary" onClick={reloadEntries}>Try again</button>
        </div>
      ) : entries === null ? (
        <ul className="activity-list" aria-label="Loading">
          {Array.from({ length: SKELETON_ROWS }, (_, index) => <li key={index} className="activity-row skeleton" />)}
        </ul>
      ) : activity.length === 0 ? (
        <div className="state-card">
          <img src={stickerUrl("glowing_star")} alt="" width={88} height={88} />
          <p className="state-title">Nothing yet</p>
          <p>When friends post a review or a dish they cooked, or react to yours, it shows up here.</p>
          <Link to="/" className="button primary dark">Browse friends' picks</Link>
        </div>
      ) : (
        <>
          {fresh.length > 0 ? (
            <section className="activity-section" aria-labelledby="activity-new">
              <h2 id="activity-new" className="section-title">New</h2>
              <ActivityList items={fresh} seenAt={seenBefore} />
            </section>
          ) : (
            <p className="panel-empty">You're all caught up.</p>
          )}
          {earlier.length > 0 && (
            <section className="activity-section" aria-labelledby="activity-earlier">
              <h2 id="activity-earlier" className="section-title">Earlier</h2>
              <ActivityList items={earlier} seenAt={seenBefore} />
            </section>
          )}
          <p className="panel-empty">Showing the last {ACTIVITY_DAYS} days.</p>
        </>
      )}
    </div>
  );
}
