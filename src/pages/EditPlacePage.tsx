import { useState } from "react";
import type { FormEvent } from "react";
import { Navigate, useNavigate, useParams } from "react-router";
import type { CuisineId } from "../../shared/cuisines.js";
import { PLACE_KINDS } from "../../shared/placeKinds.js";
import type { PlaceKind } from "../../shared/placeKinds.js";
import type { Place, PlaceInput, SavedPlace } from "../../shared/types.js";
import { useGroupData } from "../groupData.js";
import { AddressPlace } from "../screens/AddressPlace.js";
import { CuisinePicker } from "../screens/CuisinePicker.js";
import { ListPicker } from "../screens/ListPicker.js";
import { PhotoPicker, photoPayload } from "../screens/PhotoPicker.js";
import type { PhotoItem } from "../screens/PhotoPicker.js";
import { describePlace } from "../screens/PlaceSearch.js";

function EditPlaceForm({ place, mine }: { place: Place; mine: SavedPlace | undefined }) {
  const { updatePlace, setWishPhotos, notify, lists, setPlaceLists } = useGroupData();
  const startLists = (lists ?? []).filter((list) => list.placeIds.includes(place.id)).map((list) => list.id);
  const [listIds, setListIds] = useState(startLists);
  const navigate = useNavigate();
  const [name, setName] = useState(place.name);
  const [spot, setSpot] = useState<Pick<PlaceInput, "address" | "city" | "lat" | "lon">>(place);
  const [changingAddress, setChangingAddress] = useState(false);
  const [kind, setKind] = useState<PlaceKind | null>(place.kind ?? null);
  const [cuisine, setCuisine] = useState<CuisineId | null>(place.cuisine ?? null);
  const [photos, setPhotos] = useState<PhotoItem[]>(() => (mine?.photoUrls ?? []).map((url) => ({ kind: "kept", url })));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function newAddress(found: PlaceInput) {
    setSpot({ address: found.address, city: found.city, lat: found.lat, lon: found.lon });
    setName(found.name);
    setChangingAddress(false);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return setError("Give the place a name.");
    setSaving(true);
    setError(null);
    try {
      const upload = photoPayload(photos);
      await updatePlace(place.id, {
        name: name.trim(),
        address: spot.address ?? null,
        city: spot.city ?? null,
        lat: spot.lat ?? null,
        lon: spot.lon ?? null,
        kind,
        cuisine,
      });
      const photosChanged = upload.photos.length > 0 || upload.keepPhotos.join() !== (mine?.photoUrls ?? []).join();
      if (mine && photosChanged) await setWishPhotos(place.id, upload);
      if ([...listIds].sort().join() !== [...startLists].sort().join()) await setPlaceLists(place.id, listIds);
      notify(`Saved ${name.trim()}.`);
      navigate(-1);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not save. Try again.");
      setSaving(false);
    }
  }

  return (
    <form className="page stack" onSubmit={(event) => void save(event)}>
      <header className="top">
        <h1 className="display">Edit place</h1>
        <button type="button" className="link" onClick={() => navigate(-1)}>Cancel</button>
      </header>
      <p className="lead">Changes show for everyone in the group.</p>

      {changingAddress ? (
        <AddressPlace startName={name} onConfirm={newAddress} onSearchInstead={() => setChangingAddress(false)} leaveLabel="Keep the old address" />
      ) : (
        <>
          <label>
            Name
            <input value={name} onChange={(event) => setName(event.target.value)} maxLength={120} />
          </label>
          <fieldset>
            <legend>Where</legend>
            <div className="chosen">
              <p className="where">{describePlace({ name, ...spot }) || "No address yet"}</p>
              <button type="button" className="link" onClick={() => setChangingAddress(true)}>Change</button>
            </div>
          </fieldset>
        </>
      )}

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

      <fieldset>
        <legend>Cuisine <span className="optional">optional</span></legend>
        <CuisinePicker value={cuisine} onChange={(chosen) => setCuisine(chosen === cuisine ? null : chosen)} />
      </fieldset>

      <ListPicker lists={lists ?? []} chosen={listIds} onChange={setListIds} />

      {mine && <PhotoPicker items={photos} onChange={setPhotos} onError={setError} />}

      {error && <p className="error" role="alert">{error}</p>}
      <button type="submit" className="dark" disabled={saving || changingAddress}>{saving ? "Saving…" : "Save"}</button>
    </form>
  );
}

/** Fixes a place for the group: its name, address, kind, cuisine and lists, and your own photos of it if it is on your list. */
export function EditPlacePage() {
  const { placeId } = useParams();
  const { places, wishlist, saved, entries, loadError, savedError, session } = useGroupData();
  if (loadError || savedError) return <Navigate to={`/places/${placeId}`} replace />;
  if (entries === null || saved === null) return <div className="page-narrow"><div className="review-card skeleton" aria-label="Loading" /></div>;
  const place = places.find((summary) => summary.place.id === placeId)?.place ?? wishlist.find((wish) => wish.place.id === placeId)?.place;
  if (!place) return <Navigate to="/saved" replace />;
  const mine = saved.find((item) => item.placeId === placeId && item.memberId === session.member.id);
  return <div className="page-narrow"><EditPlaceForm place={place} mine={mine} /></div>;
}
