import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useGroupData } from "../groupData.js";
import { isEmptyRecap, monthName, monthParam, monthRecap, nextMonth, parseMonthParam, previousMonth, recapMonthFor, recapMonths, sameMonth } from "../recap.js";
import type { MonthKey } from "../recap.js";
import { drawRecapImage } from "../recapImage.js";
import { BackButton } from "../shell/BackButton.js";
import { Icon } from "../shell/Icon.js";

interface MadeImage {
  blob: Blob;
  url: string;
}

function isBefore(first: MonthKey, second: MonthKey): boolean {
  return first.year < second.year || (first.year === second.year && first.month < second.month);
}

/** Whether this phone can hand a picture to its share menu (Save Image, Messages, WeChat…). */
function canSharePicture(blob: Blob): boolean {
  try {
    return navigator.canShare?.({ files: [new File([blob], "recap.png", { type: "image/png" })] }) ?? false;
  } catch {
    return false;
  }
}

/** "My November in food": one person's month as numbers and a 3:4 picture to save or share. */
export function RecapPage() {
  const { entries, dishes, saved, loadError, dishesError, savedError, reloadEntries, reloadDishes, reloadSaved, session, notify } = useGroupData();
  const [searchParams, setSearchParams] = useSearchParams();
  const today = useMemo(() => new Date(), []);
  const monthText = searchParams.get("month");
  const month = useMemo(() => parseMonthParam(monthText) ?? recapMonthFor(today), [monthText, today]);
  const title = monthName(month, today);
  const memberId = session.member.id;
  const ready = entries !== null && dishes !== null && saved !== null;

  const months = useMemo(
    () => (ready ? recapMonths(entries, dishes, saved, memberId, today) : []),
    [ready, entries, dishes, saved, memberId, today],
  );
  const recap = useMemo(
    () => (ready ? monthRecap(entries, dishes, saved, memberId, month) : null),
    [ready, entries, dishes, saved, memberId, month],
  );
  const empty = recap !== null && isEmptyRecap(recap);

  const [image, setImage] = useState<MadeImage | null>(null);
  const [drawError, setDrawError] = useState<string | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);

  useEffect(() => {
    if (!recap || isEmptyRecap(recap)) return;
    let current = true;
    let made: MadeImage | null = null;
    setImage(null);
    setDrawError(null);
    setShareError(null);
    drawRecapImage(recap, title)
      .then((blob) => {
        made = { blob, url: URL.createObjectURL(blob) };
        if (current) setImage(made);
        else URL.revokeObjectURL(made.url);
      })
      .catch((failure: unknown) => {
        if (current) setDrawError(failure instanceof Error ? failure.message : "Could not make the picture.");
      });
    return () => {
      current = false;
      if (made) URL.revokeObjectURL(made.url);
    };
  }, [recap, title]);

  function goTo(next: MonthKey) {
    setSearchParams({ month: monthParam(next) }, { replace: true });
  }

  const fileName = `my-${title.toLowerCase().replaceAll(" ", "-")}-in-food.png`;
  const shares = image !== null && canSharePicture(image.blob);

  async function saveImage() {
    if (!image) return;
    setShareError(null);
    if (shares) {
      try {
        await navigator.share({ files: [new File([image.blob], fileName, { type: "image/png" })] });
      } catch (failure) {
        if (!(failure instanceof DOMException && failure.name === "AbortError")) {
          setShareError("Could not open the share menu. Press and hold the picture to save it instead.");
        }
      }
      return;
    }
    const link = document.createElement("a");
    link.href = image.url;
    link.download = fileName;
    link.click();
    notify("Picture downloaded.");
  }

  const failed = loadError ?? dishesError ?? savedError;
  function retry() {
    if (loadError) reloadEntries();
    if (dishesError) reloadDishes();
    if (savedError) reloadSaved();
  }

  const first = months[0];
  const last = months[months.length - 1];
  const canGoBack = first !== undefined && isBefore(first, month);
  const canGoForward = last !== undefined && isBefore(month, last);

  return (
    <div className="page-narrow recap-page">
      <BackButton />
      <h1 className="display">My {title} in food</h1>
      <div className="recap-months" role="group" aria-label="Month">
        <button type="button" className="icon-button" aria-label="Month before" disabled={!canGoBack} onClick={() => goTo(previousMonth(month))}>
          <Icon name="back" size={18} />
        </button>
        <span>{title}</span>
        <button type="button" className="icon-button" aria-label="Month after" disabled={!canGoForward} onClick={() => goTo(nextMonth(month))}>
          <Icon name="arrow" size={18} />
        </button>
      </div>

      {failed ? (
        <div className="state-card" role="alert">
          <p>{failed}</p>
          <button type="button" className="button secondary" onClick={retry}>Try again</button>
        </div>
      ) : !ready ? (
        <div className="recap-picture skeleton" aria-label="Loading" />
      ) : empty ? (
        <div className="state-card">
          <p>
            Nothing from you in {title}
            {last && sameMonth(month, last) ? " yet" : ""}. Rate a place, share a dish you cooked or save a place to go, and it shows up here.
          </p>
          <Link to="/add" className="button primary dark small">Rate a place</Link>
        </div>
      ) : drawError ? (
        <div className="state-card" role="alert">
          <p>{drawError}</p>
        </div>
      ) : (
        <>
          {image ? (
            <img className="recap-picture" src={image.url} width={1080} height={1440} alt={`My ${title} in food: ${recap!.placesTried} places tried${recap!.favorite ? `, favorite ${recap!.favorite.place.name}` : ""}.`} />
          ) : (
            <div className="recap-picture skeleton" aria-label="Making the picture" />
          )}
          <button type="button" className="dark" disabled={!image} onClick={() => void saveImage()}>
            {image ? "Save image" : "Making the picture…"}
          </button>
          {shareError && <p className="error" role="alert">{shareError}</p>}
          <p className="hint">
            {shares ? "Opens the share menu: choose Save Image to put it in Photos, or send it to a friend." : "Downloads the picture so you can share it."}{" "}
            Counts only what you did in {session.group.name}.
          </p>
        </>
      )}
    </div>
  );
}
