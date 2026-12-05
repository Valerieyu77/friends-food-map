import { useState } from "react";
import type { FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { DIFFICULTIES, MAX_DISH_NAME, VERDICTS } from "../../shared/cookedDishes.js";
import type { DifficultyId, VerdictId } from "../../shared/cookedDishes.js";
import type { CuisineId } from "../../shared/cuisines.js";
import { useGroupData } from "../groupData.js";
import { CuisinePicker } from "../screens/CuisinePicker.js";
import { PhotoPicker, photoPayload } from "../screens/PhotoPicker.js";
import type { PhotoItem } from "../screens/PhotoPicker.js";
import { TimeWheel } from "../screens/TimeWheel.js";

/** Share a dish: photos, its name, how it turned out, how long it took and how hard it was. */
export function ShareDishPage() {
  const { shareDish, notify, dishes, session } = useGroupData();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  // "I made it too" opens this form for a friend's dish; yours then shows under theirs.
  const original = dishes?.find((dish) => dish.id === searchParams.get("basedOn") && dish.member.id !== session.member.id);
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [name, setName] = useState(original?.name ?? "");
  const [verdict, setVerdict] = useState<VerdictId | null>(null);
  const [note, setNote] = useState("");
  const [minutes, setMinutes] = useState(0);
  const [difficulty, setDifficulty] = useState<DifficultyId | null>(null);
  const [cuisine, setCuisine] = useState<CuisineId | null>(null);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (photos.length === 0) return setError("Add at least one photo of the dish.");
    if (!name.trim()) return setError("Give the dish a name.");
    if (verdict === null) return setError("Say how it turned out.");
    if (minutes === 0) return setError("Set how long it took.");
    if (difficulty === null) return setError("Pick how hard it was.");
    let upload;
    try {
      upload = photoPayload(photos);
    } catch (problem) {
      return setError((problem as Error).message);
    }
    setSharing(true);
    setError(null);
    try {
      const shared = await shareDish({ name: name.trim(), verdict, note, minutes, difficulty, cuisine, basedOn: original?.id ?? null, photos: upload.photos });
      if (original) {
        notify(`Shared your ${shared.name}. It shows under ${original.member.name}'s.`);
        navigate(`/kitchen/${original.id}`, { replace: true });
      } else {
        notify(`Shared ${shared.name}. Your friends can see it now.`);
        navigate("/kitchen", { replace: true });
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not share it. Try again.");
      setSharing(false);
    }
  }

  return (
    <div className="page-narrow">
      <form className="page stack" onSubmit={(event) => void submit(event)}>
        <header className="top">
          <h1 className="display">{original ? "I made it too" : "Share a dish"}</h1>
          <button type="button" className="link" onClick={() => navigate(-1)}>Cancel</button>
        </header>
        {original && <p className="lead">Your version of {original.member.name}'s {original.name}. It shows under theirs.</p>}

        <PhotoPicker items={photos} onChange={setPhotos} onError={setError} />

        <label>
          Dish name
          <input value={name} onChange={(event) => setName(event.target.value)} maxLength={MAX_DISH_NAME} placeholder="Tomato beef stew" />
        </label>

        <fieldset>
          <legend>How did it turn out?</legend>
          <div className="verdicts">
            {VERDICTS.map((option) => (
              <button
                key={option.id}
                type="button"
                className={option.id === verdict ? "score-option verdict selected" : "score-option verdict"}
                aria-pressed={option.id === verdict}
                onClick={() => setVerdict(option.id)}
              >
                <span className="verdict-emoji" aria-hidden="true">{option.emoji}</span>
                {option.label}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend>How long it took</legend>
          <TimeWheel minutes={minutes} onChange={setMinutes} />
        </fieldset>

        <fieldset>
          <legend>Difficulty</legend>
          <div className="difficulty-options">
            {DIFFICULTIES.map((option) => (
              <button
                key={option.id}
                type="button"
                className={option.id === difficulty ? "score-option choice selected" : "score-option choice"}
                aria-pressed={option.id === difficulty}
                onClick={() => setDifficulty(option.id)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </fieldset>

        <label>
          <span>Your thoughts <span className="optional">optional</span></span>
          <textarea value={note} onChange={(event) => setNote(event.target.value)} rows={3} maxLength={500} placeholder="A bit too salty this time" />
        </label>

        <fieldset>
          <legend>Cuisine <span className="optional">optional</span></legend>
          <CuisinePicker value={cuisine} onChange={(chosen) => setCuisine(chosen === cuisine ? null : chosen)} />
        </fieldset>

        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit" className="dark" disabled={sharing}>{sharing ? "Sharing…" : "Share dish"}</button>
      </form>
    </div>
  );
}
