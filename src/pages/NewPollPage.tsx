import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import type { PlaceKind } from "../../shared/placeKinds.js";
import { MAX_POLL_OPTIONS, MAX_POLL_QUESTION, MIN_POLL_OPTIONS, POLL_HOURS, questionFor } from "../../shared/polls.js";
import { KindPlacePicker, placesOfKind } from "../feed/KindPlacePicker.js";
import { useGroupData } from "../groupData.js";

/**
 * Starts a vote on where to go: first a kind of place (restaurants, desserts…), whose places from Want to go (or one of
 * its lists) all start ticked, then how long it stays open.
 */
export function NewPollPage() {
  const { wishlist, lists, createPoll, notify } = useGroupData();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const list = lists?.find((candidate) => candidate.id === searchParams.get("list"));
  const inView = list ? wishlist.filter((wish) => list.placeIds.includes(wish.place.id)) : wishlist;
  const [kind, setKind] = useState<PlaceKind | null>(null);
  const [question, setQuestion] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);

  function chooseKind(picked: PlaceKind) {
    setKind(picked);
    setQuestion(questionFor(picked));
    // Every place of that kind starts ticked; untick the ones to leave out.
    setChosen(placesOfKind(inView, picked).slice(0, MAX_POLL_OPTIONS).map((wish) => wish.place.id));
    setError(null);
  }
  const [hours, setHours] = useState<number>(POLL_HOURS[1]);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggle(placeId: string) {
    if (chosen.includes(placeId)) setChosen(chosen.filter((id) => id !== placeId));
    else if (chosen.length < MAX_POLL_OPTIONS) setChosen([...chosen, placeId]);
    else setError(`A vote has at most ${MAX_POLL_OPTIONS} places.`);
  }

  async function start() {
    if (chosen.length < MIN_POLL_OPTIONS) return setError(`Leave at least ${MIN_POLL_OPTIONS} places ticked.`);
    setStarting(true);
    setError(null);
    try {
      const poll = await createPoll({ question, placeIds: chosen, hours });
      notify("Vote started. Your friends got a notification.");
      navigate(`/votes/${poll.id}`, { replace: true });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not start the vote.");
      setStarting(false);
    }
  }

  return (
    <div className="page-narrow">
      <div className="page stack">
        <header className="top">
          <h1 className="display">Start a vote</h1>
          <button type="button" className="link" onClick={() => navigate(-1)}>Cancel</button>
        </header>
        <KindPlacePicker
          wishes={inView}
          label="Vote on"
          from={list ? `from ${list.name}` : "from Want to go"}
          kind={kind}
          onKind={chooseKind}
          chosen={chosen}
          onToggle={toggle}
          minimum={MIN_POLL_OPTIONS}
          tooFew={`A vote needs at least ${MIN_POLL_OPTIONS} places. Pick another kind, or save more of these.`}
        >
          <label>
            Question
            <input value={question} onChange={(event) => setQuestion(event.target.value)} maxLength={MAX_POLL_QUESTION} />
          </label>
        </KindPlacePicker>
        <fieldset>
          <legend>Open for</legend>
          <div className="difficulty-options">
            {POLL_HOURS.map((option) => (
              <button
                key={option}
                type="button"
                className={option === hours ? "score-option choice selected" : "score-option choice"}
                aria-pressed={option === hours}
                onClick={() => setHours(option)}
              >
                {option === 1 ? "1 hour" : `${option} hours`}
              </button>
            ))}
          </div>
        </fieldset>
        {error && <p className="error" role="alert">{error}</p>}
        <button type="button" className="dark" disabled={starting || chosen.length < MIN_POLL_OPTIONS} onClick={() => void start()}>
          {starting ? "Starting…" : `Start the vote${chosen.length > 0 ? ` on ${chosen.length} places` : ""}`}
        </button>
      </div>
    </div>
  );
}
