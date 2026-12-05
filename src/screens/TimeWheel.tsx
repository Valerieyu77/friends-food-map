import { useEffect, useRef } from "react";
import type { KeyboardEvent } from "react";

// One row of a wheel, in pixels; the same as --wheel-row in styles.css.
const ROW_HEIGHT = 40;
const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const MINUTES = Array.from({ length: 12 }, (_, step) => step * 5);

interface WheelProps {
  values: number[];
  value: number;
  unit: string;
  onChange: (value: number) => void;
}

/** One column that scrolls and stops on a value; tapping a value or pressing the arrow keys works too. */
function Wheel({ values, value, unit, onChange }: WheelProps) {
  const column = useRef<HTMLDivElement>(null);
  const index = values.indexOf(value);

  // Only the start is set from the value; after that the scrolling decides it, so a spinning wheel is never pulled back.
  useEffect(() => moveTo(index), []);

  function moveTo(row: number) {
    column.current!.scrollTop = row * ROW_HEIGHT;
  }

  function scrolled() {
    const landed = values[Math.min(values.length - 1, Math.max(0, Math.round(column.current!.scrollTop / ROW_HEIGHT)))];
    if (landed !== value) onChange(landed);
  }

  function pressed(event: KeyboardEvent) {
    const step = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
    if (step === 0 || values[index + step] === undefined) return;
    event.preventDefault();
    moveTo(index + step);
  }

  return (
    <div className="wheel">
      <div
        ref={column}
        className="wheel-column"
        role="spinbutton"
        tabIndex={0}
        aria-label={unit}
        aria-valuenow={value}
        aria-valuemin={values[0]}
        aria-valuemax={values[values.length - 1]}
        onScroll={scrolled}
        onKeyDown={pressed}
      >
        {values.map((option, row) => (
          <div key={option} className={option === value ? "wheel-value current" : "wheel-value"} onClick={() => moveTo(row)}>
            {option}
          </div>
        ))}
      </div>
      <span className="wheel-unit" aria-hidden="true">{unit}</span>
    </div>
  );
}

interface TimeWheelProps {
  minutes: number;
  /** Gets a change rather than a value: both wheels can be spinning at once, and neither may undo the other. */
  onChange: (change: (minutes: number) => number) => void;
}

/** How long something took, on two wheels like a phone's timer: hours, and minutes in steps of five. */
export function TimeWheel({ minutes, onChange }: TimeWheelProps) {
  return (
    <div className="time-wheel">
      <Wheel values={HOURS} value={Math.floor(minutes / 60)} unit="hours" onChange={(hours) => onChange((now) => hours * 60 + (now % 60))} />
      <Wheel values={MINUTES} value={minutes % 60} unit="min" onChange={(chosen) => onChange((now) => now - (now % 60) + chosen)} />
    </div>
  );
}
