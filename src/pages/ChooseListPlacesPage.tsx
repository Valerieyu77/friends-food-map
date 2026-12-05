import { useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router";
import { placeKindById } from "../../shared/placeKinds.js";
import type { PlaceList } from "../../shared/types.js";
import { PlaceThumb, firstPhoto } from "../feed/PlaceThumb.js";
import { useGroupData } from "../groupData.js";
import { wishPhotos } from "../saved.js";
import type { WishItem } from "../saved.js";

function ChooseForm({ list, wishes }: { list: PlaceList; wishes: WishItem[] }) {
  const { setListPlaces, notify } = useGroupData();
  const navigate = useNavigate();
  const [chosen, setChosen] = useState<string[]>(() => list.placeIds.filter((id) => wishes.some((wish) => wish.place.id === id)));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toggle = (placeId: string) => setChosen((now) => (now.includes(placeId) ? now.filter((id) => id !== placeId) : [...now, placeId]));
  // Places on the list that are no longer on Want to go (someone rated them since) stay on it.
  const keep = list.placeIds.filter((id) => !wishes.some((wish) => wish.place.id === id));

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await setListPlaces(list.id, [...keep, ...chosen]);
      notify(`${list.name} has ${chosen.length + keep.length} ${chosen.length + keep.length === 1 ? "place" : "places"}.`);
      navigate(`/saved?list=${list.id}`, { replace: true });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not save the list.");
      setSaving(false);
    }
  }

  return (
    <div className="page stack">
      <header className="top">
        <h1 className="display">{list.name}</h1>
        <button type="button" className="link" onClick={() => navigate(-1)}>Cancel</button>
      </header>
      <p className="lead">Tick the places from Want to go that belong on this list.</p>
      {wishes.length === 0 ? (
        <p className="panel-empty">Nothing is on Want to go yet. Add a place first.</p>
      ) : (
        <ul className="choose-places">
          {wishes.map((wish) => {
            const kind = placeKindById(wish.place.kind);
            const on = chosen.includes(wish.place.id);
            return (
              <li key={wish.place.id}>
                <label className={on ? "choose-place on" : "choose-place"}>
                  <input type="checkbox" checked={on} onChange={() => toggle(wish.place.id)} />
                  <PlaceThumb photo={(wish.summary && firstPhoto(wish.summary.entries)) ?? wishPhotos(wish)[0]} cuisine={wish.place.cuisine} size={48} />
                  <span className="place-row-text">
                    <strong>{wish.place.name}</strong>
                    <small>{[kind && `${kind.emoji} ${kind.label}`, wish.place.city].filter(Boolean).join(" · ")}</small>
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <button type="button" className="dark" disabled={saving} onClick={() => void save()}>
        {saving ? "Saving…" : `Save ${chosen.length} ${chosen.length === 1 ? "place" : "places"}`}
      </button>
    </div>
  );
}

/** Picks which places already on Want to go belong on one of the group's lists, all at once. */
export function ChooseListPlacesPage() {
  const { listId } = useParams();
  const { lists, wishlist, saved, entries } = useGroupData();
  if (lists === null || saved === null || entries === null) return <div className="page-narrow"><div className="review-card skeleton" aria-label="Loading" /></div>;
  const list = lists.find((candidate) => candidate.id === listId);
  if (!list) return <Navigate to="/saved" replace />;
  return <div className="page-narrow"><ChooseForm list={list} wishes={wishlist} /></div>;
}
