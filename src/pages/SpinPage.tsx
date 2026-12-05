import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import type { PlaceKind } from "../../shared/placeKinds.js";
import { KindPlacePicker, placesOfKind } from "../feed/KindPlacePicker.js";
import { useGroupData } from "../groupData.js";
import { directionsUrl } from "../placeLinks.js";
import { SpinWheel } from "../screens/SpinWheel.js";
import { sliceAt, spinTarget } from "../spin.js";

const MIN_SLICES = 2;

/** Lets chance pick where to eat: a kind of place, its places ticked onto a wheel, and a spin. */
export function SpinPage() {
  const { wishlist, lists } = useGroupData();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const list = lists?.find((candidate) => candidate.id === searchParams.get("list"));
  const inView = list ? wishlist.filter((wish) => list.placeIds.includes(wish.place.id)) : wishlist;
  const [kind, setKind] = useState<PlaceKind | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [landedOn, setLandedOn] = useState<string | null>(null);
  // The ticked places in the order the list shows them, one slice each.
  const onWheel = kind ? placesOfKind(inView, kind).filter((wish) => chosen.includes(wish.place.id)) : [];
  const winner = onWheel.find((wish) => wish.place.id === landedOn);

  function chooseKind(picked: PlaceKind) {
    setKind(picked);
    setChosen(placesOfKind(inView, picked).map((wish) => wish.place.id));
    setLandedOn(null);
  }

  function toggle(placeId: string) {
    setChosen((now) => (now.includes(placeId) ? now.filter((id) => id !== placeId) : [...now, placeId]));
    setLandedOn(null);
  }

  function spin() {
    if (onWheel.length < MIN_SLICES || spinning) return;
    const index = Math.floor(Math.random() * onWheel.length);
    const target = spinTarget(rotation, index, onWheel.length);
    setLandedOn(null);
    // Without motion the wheel jumps straight to where it stops.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setRotation(target);
      setLandedOn(onWheel[index].place.id);
      return;
    }
    setSpinning(true);
    setRotation(target);
  }

  function stopped() {
    setSpinning(false);
    setLandedOn(onWheel[sliceAt(rotation, onWheel.length)].place.id);
  }

  return (
    <div className="page-narrow">
      <div className="page stack">
        <header className="top">
          <h1 className="display">Spin the wheel</h1>
          <button type="button" className="link" onClick={() => navigate(-1)}>Done</button>
        </header>
        <KindPlacePicker
          wishes={inView}
          label="Spin for"
          from={list ? `from ${list.name}` : "from Want to go"}
          kind={kind}
          onKind={chooseKind}
          chosen={chosen}
          onToggle={toggle}
          minimum={MIN_SLICES}
          tooFew={`The wheel needs at least ${MIN_SLICES} places. Pick another kind, or save more of these.`}
        />
        {onWheel.length >= MIN_SLICES && (
          <section className="spin-section" aria-label="The wheel">
            <SpinWheel names={onWheel.map((wish) => wish.place.name)} rotation={rotation} spinning={spinning} onStop={stopped} />
            {winner ? (
              <div className="spin-result" role="status">
                <p className="spin-result-title">🎉 Let's go to <strong>{winner.place.name}</strong></p>
                <div className="poll-winner-actions">
                  <a href={directionsUrl(winner.place)} target="_blank" rel="noopener noreferrer" className="button primary dark small">Directions</a>
                  <Link to={`/places/${winner.place.id}`} className="button secondary small">Open place</Link>
                </div>
              </div>
            ) : null}
            <button type="button" className="dark" disabled={spinning} onClick={spin}>
              {spinning ? "Spinning…" : winner ? "Spin again" : "Spin"}
            </button>
          </section>
        )}
      </div>
    </div>
  );
}
