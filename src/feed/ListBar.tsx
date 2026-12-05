import { useState } from "react";
import { Link } from "react-router";
import type { FormEvent } from "react";
import { MAX_LIST_NAME } from "../../shared/types.js";
import type { PlaceList } from "../../shared/types.js";
import { useGroupData } from "../groupData.js";
import { Icon } from "../shell/Icon.js";

interface ListBarProps {
  lists: PlaceList[];
  chosen: PlaceList | undefined;
  onChoose: (listId: string | null) => void;
}

/** The group's lists inside Want to go as a row of buttons, with a way to start, rename or delete one. */
export function ListBar({ lists, chosen, onChoose }: ListBarProps) {
  const { createList, renameList, deleteList, notify } = useGroupData();
  // Which name box is open: a new list's, or the chosen list's new name.
  const [naming, setNaming] = useState<"new" | "rename" | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function open(mode: "new" | "rename") {
    setNaming(mode);
    setName(mode === "rename" ? (chosen?.name ?? "") : "");
    setError(null);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (naming === "new") onChoose((await createList(name)).id);
      else if (chosen) await renameList(chosen.id, name);
      setNaming(null);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not save the list.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!chosen || !window.confirm(`Delete the list ${chosen.name}? Its places stay on Want to go.`)) return;
    try {
      await deleteList(chosen.id);
      onChoose(null);
      notify(`Deleted ${chosen.name}.`);
    } catch (failure) {
      notify(failure instanceof Error ? failure.message : "Could not delete the list.");
    }
  }

  return (
    <div className="list-bar">
      <div className="chip-row" role="group" aria-label="Lists">
        <button type="button" className={chosen ? "chip" : "chip selected"} aria-pressed={!chosen} onClick={() => onChoose(null)}>All</button>
        {lists.map((list) => (
          <button key={list.id} type="button" className={list.id === chosen?.id ? "chip selected" : "chip"} aria-pressed={list.id === chosen?.id} onClick={() => onChoose(list.id)}>
            {list.name}
          </button>
        ))}
        <button type="button" className="chip new-list" onClick={() => open("new")}>
          <Icon name="plus" size={14} />
          New list
        </button>
      </div>
      {naming ? (
        <form className="list-name-form" onSubmit={(event) => void save(event)}>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={MAX_LIST_NAME}
            placeholder="Chicago trip"
            aria-label={naming === "new" ? "New list's name" : "List's new name"}
            autoFocus
          />
          <button type="submit" className="dark small" disabled={busy}>{naming === "new" ? "Create" : "Save"}</button>
          <button type="button" className="link" onClick={() => setNaming(null)}>Cancel</button>
          {error && <p className="error" role="alert">{error}</p>}
        </form>
      ) : (
        chosen && (
          <p className="list-actions">
            <Link to={`/saved/lists/${chosen.id}`} className="text-action">Choose places</Link>
            <button type="button" className="text-action subtle" onClick={() => open("rename")}>Rename</button>
            <button type="button" className="text-action subtle" onClick={() => void remove()}>Delete list</button>
          </p>
        )
      )}
    </div>
  );
}
