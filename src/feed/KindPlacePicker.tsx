import type { ReactNode } from "react";
import { PLACE_KINDS, placeKindById } from "../../shared/placeKinds.js";
import type { PlaceKind } from "../../shared/placeKinds.js";
import { wishPhotos } from "../saved.js";
import type { WishItem } from "../saved.js";
import { PlaceThumb, firstPhoto } from "./PlaceThumb.js";

/** A want-to-go place's kind; one nobody gave a kind counts as Other. */
export const kindOfWish = (wish: WishItem): PlaceKind => wish.place.kind ?? "other";

export function placesOfKind(wishes: WishItem[], kind: PlaceKind): WishItem[] {
  return wishes.filter((wish) => kindOfWish(wish) === kind);
}

interface KindPlacePickerProps {
  /** The places to pick from: Want to go, or one of its lists. */
  wishes: WishItem[];
  /** "Vote on", "Spin for". */
  label: string;
  /** Where the places come from, as "from Chicago". */
  from: string;
  kind: PlaceKind | null;
  onKind: (kind: PlaceKind) => void;
  chosen: string[];
  onToggle: (placeId: string) => void;
  minimum: number;
  /** Said when the kind has fewer places than `minimum`. */
  tooFew: string;
  /** Shown between the kinds and the places once a kind is picked, such as a vote's question. */
  children?: ReactNode;
}

/** Picks a kind of place (with how many each has), then shows its places ticked or not, for a vote or the wheel. */
export function KindPlacePicker({ wishes, label, from, kind, onKind, chosen, onToggle, minimum, tooFew, children }: KindPlacePickerProps) {
  // The kinds of place on hand, in the app's usual order, with how many places each has.
  const kinds = PLACE_KINDS.map((option) => ({ ...option, count: placesOfKind(wishes, option.id).length })).filter((option) => option.count > 0);
  const places = kind ? placesOfKind(wishes, kind) : [];
  return (
    <>
      <fieldset>
        <legend>{label} <span className="optional">{from}</span></legend>
        {kinds.length === 0 ? (
          <p className="panel-empty">Save a few places first.</p>
        ) : (
          <div className="kind-options">
            {kinds.map((option) => (
              <button
                key={option.id}
                type="button"
                className={option.id === kind ? "chip selected" : "chip"}
                aria-pressed={option.id === kind}
                onClick={() => onKind(option.id)}
              >
                {option.emoji} {option.label} · {option.count}
              </button>
            ))}
          </div>
        )}
      </fieldset>
      {kind && (
        <>
          {children}
          <fieldset>
            <legend>
              Places <span className="optional">untick any to leave out</span>
            </legend>
            {places.length < minimum ? (
              <p className="panel-empty">{tooFew}</p>
            ) : (
              <ul className="choose-places">
                {places.map((wish) => {
                  const on = chosen.includes(wish.place.id);
                  const placeKind = placeKindById(wish.place.kind);
                  return (
                    <li key={wish.place.id}>
                      <label className={on ? "choose-place on" : "choose-place"}>
                        <input type="checkbox" checked={on} onChange={() => onToggle(wish.place.id)} />
                        <PlaceThumb photo={(wish.summary && firstPhoto(wish.summary.entries)) ?? wishPhotos(wish)[0]} cuisine={wish.place.cuisine} size={48} />
                        <span className="place-row-text">
                          <strong>{wish.place.name}</strong>
                          <small>{[placeKind && `${placeKind.emoji} ${placeKind.label}`, wish.place.city].filter(Boolean).join(" · ")}</small>
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </fieldset>
        </>
      )}
    </>
  );
}
