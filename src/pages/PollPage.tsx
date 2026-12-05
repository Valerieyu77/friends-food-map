import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { placeKindById } from "../../shared/placeKinds.js";
import { pollClosed, pollTimeLeft, pollWinners } from "../../shared/polls.js";
import type { Poll } from "../../shared/polls.js";
import type { Place } from "../../shared/types.js";
import { PlaceThumb, firstPhoto } from "../feed/PlaceThumb.js";
import { ScoreBadge } from "../feed/ScoreBadge.js";
import { useGroupData } from "../groupData.js";
import { directionsUrl } from "../placeLinks.js";
import { wishPhotos } from "../saved.js";
import { Avatar } from "../screens/Avatar.js";
import { BackButton } from "../shell/BackButton.js";

// While a vote is open its page checks for friends' votes this often.
const LIVE_REFRESH_MILLISECONDS = 15_000;
const VOTER_FACES = 4;

/** One place in a vote: tap it to vote for it, or tap again to take your vote back. */
function PollOption({ poll, place, isWinner }: { poll: Poll; place: Place; isWinner: boolean }) {
  const { session, places, wishlist, votePoll } = useGroupData();
  const summary = places.find((candidate) => candidate.place.id === place.id);
  const wish = wishlist.find((candidate) => candidate.place.id === place.id);
  const photo = (summary && firstPhoto(summary.entries)) ?? (wish ? wishPhotos(wish)[0] : undefined);
  const voters = poll.votes.filter((vote) => vote.placeId === place.id).map((vote) => vote.member);
  const mine = voters.some((member) => member.id === session.member.id);
  const closed = pollClosed(poll);
  const kind = placeKindById(place.kind);
  const classes = ["poll-option", mine && "mine", isWinner && "winner"].filter(Boolean).join(" ");
  const content = (
    <>
      <PlaceThumb photo={photo} cuisine={place.cuisine} size={56} />
      <span className="place-row-text">
        <strong>{isWinner && "🏆 "}{place.name}</strong>
        <small>{[kind && `${kind.emoji} ${kind.label}`, place.city].filter(Boolean).join(" · ")}</small>
        <span className="poll-voters">
          {voters.slice(0, VOTER_FACES).map((member) => <Avatar key={member.id} name={member.name} avatar={member.avatar} size={20} />)}
          <span>{voters.length} {voters.length === 1 ? "vote" : "votes"}{mine && " · yours"}</span>
        </span>
      </span>
      {summary && <ScoreBadge score={summary.averageRating} label="Group average" size="small" />}
    </>
  );
  return (
    <li>
      {closed ? (
        <div className={classes}>{content}</div>
      ) : (
        <button type="button" className={classes} aria-pressed={mine} onClick={() => votePoll(poll, mine ? null : place.id)}>
          {content}
        </button>
      )}
      {closed && isWinner && (
        <div className="poll-winner-actions">
          <a href={directionsUrl(place)} target="_blank" rel="noopener noreferrer" className="button primary dark small">Directions</a>
          <Link to={`/places/${place.id}`} className="button secondary small">Open place</Link>
        </div>
      )}
    </li>
  );
}

/** A vote on where to eat: the places, who voted for which, and once it ends, the winner. */
export function PollPage() {
  const { pollId } = useParams();
  const { polls, reloadPolls, session, endPoll, notify } = useGroupData();
  const poll = polls?.find((candidate) => candidate.id === pollId);
  const open = poll !== undefined && !pollClosed(poll);
  // Re-reads the time left and friends' votes while the page is open.
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!open) return;
    const timer = window.setInterval(() => {
      setTick((tick) => tick + 1);
      if (document.visibilityState === "visible") reloadPolls();
    }, LIVE_REFRESH_MILLISECONDS);
    return () => window.clearInterval(timer);
  }, [open, reloadPolls]);

  if (polls === null) return <div className="page-narrow"><BackButton /><div className="review-card skeleton" aria-label="Loading" /></div>;
  if (!poll) {
    return (
      <div className="page-narrow">
        <BackButton />
        <div className="state-card">
          <p className="state-title">Vote not found</p>
          <Link to="/saved" className="button primary">Back to Saved</Link>
        </div>
      </div>
    );
  }

  const winners = open ? [] : pollWinners(poll);
  const isMine = poll.member.id === session.member.id;
  const voted = new Set(poll.votes.map((vote) => vote.member.id)).size;

  async function end() {
    if (!window.confirm("End the vote now? Nobody can vote after this.")) return;
    try {
      await endPoll(poll!);
    } catch (failure) {
      notify(failure instanceof Error ? failure.message : "Could not end the vote.");
    }
  }

  return (
    <div className="page-narrow">
      <BackButton />
      <header className="page-header poll-header">
        <h1 className="display">{poll.question}</h1>
        <p className="meta">
          {isMine ? "You" : poll.member.name} started it · {pollTimeLeft(poll)} · {voted} of {Math.max(voted, session.members.length)} voted
        </p>
        {!open && (
          <p className="poll-result">
            {winners.length === 0 ? "Nobody voted." : winners.length === 1 ? "The group picked:" : "It's a tie between:"}
          </p>
        )}
      </header>
      {open && <p className="meta">Tap a place to vote for it. You can change your vote until it ends.</p>}
      <ul className="poll-options">
        {poll.options.map((place) => <PollOption key={place.id} poll={poll} place={place} isWinner={winners.includes(place.id)} />)}
      </ul>
      {open && isMine && <button type="button" className="text-action subtle poll-end" onClick={() => void end()}>End now</button>}
    </div>
  );
}
