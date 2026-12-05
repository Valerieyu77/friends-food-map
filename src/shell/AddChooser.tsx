import { useEffect, useRef } from "react";
import { Link } from "react-router";
import { Icon } from "./Icon.js";
import type { IconName } from "./Icon.js";

const CHOICES: { to: string; title: string; detail: string; icon: IconName }[] = [
  { to: "/add", title: "Rate a place", detail: "Somewhere you ate", icon: "plate" },
  { to: "/kitchen/new", title: "Share a dish", detail: "Something you cooked", icon: "chef" },
  { to: "/saved/add", title: "Add to Want to go", detail: "A place to try", icon: "bookmark" },
];

/** What the + button opens: a choice of what to post. Closes on a choice, a tap outside, or Escape. */
export function AddChooser({ onClose }: { onClose: () => void }) {
  const firstChoice = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    firstChoice.current?.focus();
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  return (
    <div className="add-chooser-backdrop" onClick={onClose}>
      <div
        className="add-chooser"
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-chooser-title"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="add-chooser-title">What are you sharing?</h2>
        {CHOICES.map((choice, index) => (
          <Link key={choice.to} to={choice.to} className="add-choice" ref={index === 0 ? firstChoice : undefined} onClick={onClose}>
            <span className="add-choice-icon"><Icon name={choice.icon} /></span>
            <span>
              <strong>{choice.title}</strong>
              <small>{choice.detail}</small>
            </span>
          </Link>
        ))}
        <button type="button" className="link add-chooser-cancel" onClick={onClose}>Cancel</button>
      </div>
    </div>
  );
}
