import { useState } from "react";
import type { FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { PLACE_KINDS } from "../../shared/placeKinds.js";
import type { PlaceKind } from "../../shared/placeKinds.js";
import type { PlaceInput } from "../../shared/types.js";
import { useGroupData } from "../groupData.js";
import { searchCenter } from "../places.js";
import { AddressPlace } from "../screens/AddressPlace.js";
import { ListPicker } from "../screens/ListPicker.js";
import { PhotoPicker, photoPayload } from "../screens/PhotoPicker.js";
import type { PhotoItem } from "../screens/PhotoPicker.js";
import { PlaceSearch, describePlace } from "../screens/PlaceSearch.js";

/** Adds a place to the group's want-to-go list: find it, say what kind of place it is, and add photos of it. */
export function AddWishPage() {
  const { pins, addWish, setWishPhotos, notify, lists, setPlaceLists } = useGroupData();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  // Adding from a list on Want to go puts the place on that list too.
  const [listIds, setListIds] = useState<string[]>(() => {
    const from = searchParams.get("list");
    return from ? [from] : [];
  });
  const [place, setPlace] = useState<PlaceInput | null>(null);
  const [kind, setKind] = useState<PlaceKind | null>(null);
  // What was typed into the search when someone chose to add the place by its address; null while searching.
  const [addressName, setAddressName] = useState<string | null>(null);
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function choose(chosen: PlaceInput) {
    setPlace(chosen);
    setAddressName(null);
    // The map's guess, changed with a tap when it is wrong.
    setKind(chosen.kind ?? null);
    setError(null);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!place) {
      setError("Choose a place first.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const upload = photoPayload(photos);
      const added = await addWish({ place, kind });
      // Photos from an earlier save of the same place stay.
      if (upload.photos.length > 0) await setWishPhotos(added.placeId, { keepPhotos: added.photoUrls, photos: upload.photos });
      // A place saved before keeps the lists it was already on.
      const already = (lists ?? []).filter((list) => list.placeIds.includes(added.placeId)).map((list) => list.id);
      const chosen = listIds.filter((id) => lists?.some((list) => list.id === id));
      if (chosen.some((id) => !already.includes(id))) await setPlaceLists(added.placeId, [...new Set([...already, ...chosen])]);
      notify(`Added ${place.name} to Want to go.`);
      navigate(chosen.length === 1 ? `/saved?list=${chosen[0]}` : "/saved", { replace: true });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not add it. Try again.");
      setSaving(false);
    }
  }

  return (
    <div className="page-narrow">
      <form className="page stack" onSubmit={(event) => void save(event)}>
        <header className="top">
          <h1 className="display">Add a place</h1>
          <button type="button" className="link" onClick={() => navigate(-1)}>Cancel</button>
        </header>
        <p className="lead">Somewhere your group wants to try. Everyone in the group sees it on Want to go and on the map.</p>

        {place ? (
          <div className="chosen">
            <div>
              <strong>{place.name}</strong>
              <p className="where">{describePlace(place)}</p>
            </div>
            <button type="button" className="link" onClick={() => setPlace(null)}>Change</button>
          </div>
        ) : addressName !== null ? (
          <AddressPlace startName={addressName} onConfirm={choose} onSearchInstead={() => setAddressName(null)} />
        ) : (
          <PlaceSearch searchAround={searchCenter(pins)} onPick={choose} onAddByAddress={setAddressName} label="Which place?" />
        )}

        {place && (
          <>
            <fieldset>
              <legend>What kind of place <span className="optional">optional</span></legend>
              <div className="kind-options">
                {PLACE_KINDS.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    className={option.id === kind ? "chip selected" : "chip"}
                    aria-pressed={option.id === kind}
                    onClick={() => setKind(option.id === kind ? null : option.id)}
                  >
                    {option.emoji} {option.label}
                  </button>
                ))}
              </div>
            </fieldset>
            <ListPicker lists={lists ?? []} chosen={listIds} onChange={setListIds} />
            <PhotoPicker items={photos} onChange={setPhotos} onError={setError} />
          </>
        )}

        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit" className="dark" disabled={saving || !place}>
          {saving ? "Adding…" : "Add to Want to go"}
        </button>
      </form>
    </div>
  );
}
