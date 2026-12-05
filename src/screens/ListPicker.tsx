import type { PlaceList } from "../../shared/types.js";

/** Which of the group's lists a place is on; tap a list to put the place on it or take it off. Hidden without lists. */
export function ListPicker({ lists, chosen, onChange }: { lists: PlaceList[]; chosen: string[]; onChange: (listIds: string[]) => void }) {
  if (lists.length === 0) return null;
  return (
    <fieldset>
      <legend>Lists <span className="optional">optional</span></legend>
      <div className="kind-options">
        {lists.map((list) => {
          const on = chosen.includes(list.id);
          return (
            <button
              key={list.id}
              type="button"
              className={on ? "chip selected" : "chip"}
              aria-pressed={on}
              onClick={() => onChange(on ? chosen.filter((id) => id !== list.id) : [...chosen, list.id])}
            >
              {list.name}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
