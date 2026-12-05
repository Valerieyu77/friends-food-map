import { useMemo, useState } from "react";
import { Link } from "react-router";
import { stickerUrl } from "../../shared/avatars.js";
import { useGroupData } from "../groupData.js";
import { RECAP_FIRST_DAYS, isEmptyRecap, monthName, monthOf, monthParam, monthRecap, previousMonth } from "../recap.js";
import { Icon } from "../shell/Icon.js";

const DISMISSED_PREFIX = "friends-food-map.recap-dismissed.";

// Browser storage can be blocked (private windows); the card then just shows again next visit.
function wasDismissed(key: string): boolean {
  try {
    return localStorage.getItem(DISMISSED_PREFIX + key) === "yes";
  } catch {
    return false;
  }
}

function dismiss(key: string): void {
  try {
    localStorage.setItem(DISMISSED_PREFIX + key, "yes");
  } catch {
    // Nothing to do: the card is hidden for now and may show again next visit.
  }
}

/** On Home in the first week of a month: last month's recap is ready, if you did anything in it. */
export function RecapCard() {
  const { entries, dishes, saved, session } = useGroupData();
  const today = useMemo(() => new Date(), []);
  const month = useMemo(() => previousMonth(monthOf(today)), [today]);
  const key = `${session.group.id}.${monthParam(month)}`;
  const [dismissed, setDismissed] = useState(() => wasDismissed(key));
  const recap = useMemo(
    () => (entries && dishes && saved ? monthRecap(entries, dishes, saved, session.member.id, month) : null),
    [entries, dishes, saved, session.member.id, month],
  );
  if (dismissed || today.getDate() > RECAP_FIRST_DAYS || !recap || isEmptyRecap(recap)) return null;

  const name = monthName(month, today);
  function close() {
    dismiss(key);
    setDismissed(true);
  }

  return (
    <section className="quick-start-card" aria-label="Your month in food">
      <img src={stickerUrl("partying_face")} alt="" width={52} height={52} />
      <div className="quick-start-text">
        <strong>Your {name} in food is ready</strong>
        <span>
          {recap.placesTried > 0 ? `${recap.placesTried} ${recap.placesTried === 1 ? "place" : "places"} tried, your favorite, ` : "Your month, "}
          and a picture to save or share.
        </span>
        <Link to={`/recap?month=${monthParam(month)}`} className="button primary dark small">See it</Link>
      </div>
      <button type="button" className="icon-button quick-start-close" aria-label="Not now" onClick={close}>
        <Icon name="close" size={16} />
      </button>
    </section>
  );
}
