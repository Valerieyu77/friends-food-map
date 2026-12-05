import { useState } from "react";
import type { KeyboardEvent } from "react";
import type { PlaceInput } from "../../shared/types.js";
import * as api from "../api.js";
import { LazyFoodMap } from "./LazyFoodMap.js";
import { describePlace } from "./PlaceSearch.js";

// The found spot is shown as a want-to-go pin, which needs an id; it is never saved under this one.
const PREVIEW_ID = "address-preview";

interface AddressPlaceProps {
  /** What was typed into the search, as a start for the name. */
  startName: string;
  /** The place at the address, once someone says the pin is in the right spot. */
  onConfirm: (place: PlaceInput) => void;
  onSearchInstead: () => void;
  /** What the way out says; searching is the usual one. */
  leaveLabel?: string;
}

/** Adds a place no search knows: its name and street address, then a look at the pin on a small map. */
export function AddressPlace({ startName, onConfirm, onSearchInstead, leaveLabel = "Search for it instead" }: AddressPlaceProps) {
  const [name, setName] = useState(startName);
  const [address, setAddress] = useState("");
  const [finding, setFinding] = useState(false);
  const [found, setFound] = useState<PlaceInput | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function find() {
    if (!name.trim()) {
      setError("Please enter the place's name.");
      return;
    }
    if (address.trim().length < 5) {
      setError("Please enter the street address, with the city.");
      return;
    }
    setFinding(true);
    setError(null);
    try {
      setFound(await api.findAddress(name.trim(), address.trim()));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not find that address.");
    } finally {
      setFinding(false);
    }
  }

  // These boxes sit inside the page's own form, so Enter looks the address up instead of sending that form.
  function findOnEnter(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    void find();
  }

  if (found && found.lat !== undefined && found.lon !== undefined) {
    const wish = { place: { ...found, id: PREVIEW_ID, lat: found.lat, lon: found.lon }, wanters: [] };
    return (
      <div className="address-place stack">
        <div className="map-preview address-map">
          <LazyFoodMap pins={[]} wishes={[wish]} here={undefined} selectedPlaceId={PREVIEW_ID} preview onSelect={() => undefined} />
        </div>
        <p>
          <strong>{found.name}</strong>
          <br />
          <span className="where">{describePlace(found)}</span>
        </p>
        <p className="hint">Is the pin in the right spot?</p>
        <div className="address-actions">
          <button type="button" className="button primary dark" onClick={() => onConfirm(found)}>
            Looks right
          </button>
          <button type="button" className="link" onClick={() => setFound(null)}>
            Change the address
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="address-place stack">
      <label>
        Place name
        <input value={name} onChange={(event) => setName(event.target.value)} onKeyDown={findOnEnter} maxLength={120} />
      </label>
      <label>
        Street address
        <input
          value={address}
          onChange={(event) => setAddress(event.target.value)}
          onKeyDown={findOnEnter}
          placeholder="e.g. 3580 Milwaukee Ave, Northbrook, IL"
          autoComplete="street-address"
          maxLength={200}
        />
      </label>
      <p className="hint">US addresses only. Copy it from Google Maps or the restaurant's page if you're not sure.</p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="address-actions">
        <button type="button" className="button secondary" onClick={() => void find()} disabled={finding}>
          {finding ? "Finding…" : "Find on map"}
        </button>
        <button type="button" className="link" onClick={onSearchInstead}>
          {leaveLabel}
        </button>
      </div>
    </div>
  );
}
