import { useState } from "react";
import type { FormEvent } from "react";
import { MAX_RECIPE_LENGTH } from "../../shared/cookedDishes.js";
import type { CookedDish } from "../../shared/cookedDishes.js";
import { useGroupData } from "../groupData.js";
import { peopleNames } from "../reactionSummary.js";

/**
 * How to make a dish. Friends tap Teach me until the cook adds it; the cook sees who asked and writes it here,
 * and can change it later.
 */
export function DishRecipe({ dish }: { dish: CookedDish }) {
  const { session, toggleLearn, saveRecipe } = useGroupData();
  const myId = session.member.id;
  const isMine = dish.member.id === myId;
  const asked = dish.learners.some((learner) => learner.member.id === myId);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(dish.recipe ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await saveRecipe(dish, text);
      setEditing(false);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not save it. Try again.");
    } finally {
      setSaving(false);
    }
  }

  if (editing) {
    return (
      <form className="dish-recipe stack" onSubmit={(event) => void save(event)}>
        <label>
          How to make it
          <textarea
            value={text}
            onChange={(event) => setText(event.target.value)}
            rows={8}
            maxLength={MAX_RECIPE_LENGTH}
            placeholder={"What you need, then the steps.\nBeef, tomatoes, onion…\n1. Brown the beef…"}
          />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="row-buttons">
          <button type="submit" className="dark" disabled={saving}>{saving ? "Saving…" : "Save"}</button>
          <button type="button" className="secondary" onClick={() => setEditing(false)}>Cancel</button>
        </div>
      </form>
    );
  }

  const who = dish.learners.length > 0 ? `${peopleNames(dish.learners.map((learner) => learner.member), myId)} ${dish.learners.length === 1 && !asked ? "wants" : "want"} to learn this.` : undefined;
  return (
    <section className="dish-recipe" aria-labelledby="dish-recipe-title">
      <h2 id="dish-recipe-title" className="section-title">How to make it</h2>
      {dish.recipe ? (
        <p className="dish-recipe-text">{dish.recipe}</p>
      ) : (
        <p className="meta">{isMine ? "Not written yet." : `${dish.member.name} hasn't written it yet.`}</p>
      )}
      {who && <p className="meta">{who}</p>}
      {isMine ? (
        <button type="button" className={dish.recipe ? "button secondary small" : "button primary dark small"} onClick={() => { setText(dish.recipe ?? ""); setEditing(true); }}>
          {dish.recipe ? "Edit how to make it" : "Add how to make it"}
        </button>
      ) : (
        !dish.recipe && (
          <button type="button" className={asked ? "button secondary small selected" : "button primary dark small"} aria-pressed={asked} onClick={() => toggleLearn(dish)}>
            {asked ? "🙋 You asked to learn" : "🙋 Teach me"}
          </button>
        )
      )}
    </section>
  );
}
