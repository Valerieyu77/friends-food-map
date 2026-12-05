import { wheelLabel } from "../spin.js";

// The wheel's colors, slice by slice: the app's corals and warm neutrals, with a text color that reads on each.
const SLICE_COLORS = [
  { fill: "#e2725b", text: "#ffffff" },
  { fill: "#fbeae5", text: "#7a2e1d" },
  { fill: "#b4472f", text: "#ffffff" },
  { fill: "#f6efe6", text: "#4a3a32" },
];
const RADIUS = 100;

/** A point on the wheel `distance` from its middle, `angle` degrees clockwise from the top. */
function pointAt(angle: number, distance: number): [number, number] {
  const radians = (angle * Math.PI) / 180;
  return [distance * Math.sin(radians), -distance * Math.cos(radians)];
}

interface SpinWheelProps {
  names: string[];
  /** Degrees turned clockwise; a change animates when `spinning`. */
  rotation: number;
  spinning: boolean;
  onStop: () => void;
}

/** A wheel with one slice per place, turned to `rotation`, and a pointer at the top. */
export function SpinWheel({ names, rotation, spinning, onStop }: SpinWheelProps) {
  const slice = 360 / names.length;
  return (
    <div className="spin-wheel">
      <span className="spin-pointer" aria-hidden="true" />
      <svg
        viewBox="-100 -100 200 200"
        role="img"
        aria-label={`A wheel with ${names.length} places`}
        className={spinning ? "spin-disc spinning" : "spin-disc"}
        style={{ transform: `rotate(${rotation}deg)` }}
        onTransitionEnd={onStop}
      >
        {names.map((name, index) => {
          const [startX, startY] = pointAt(index * slice, RADIUS);
          const [endX, endY] = pointAt((index + 1) * slice, RADIUS);
          const colors = SLICE_COLORS[index % SLICE_COLORS.length];
          const middle = (index + 0.5) * slice;
          const [labelX, labelY] = pointAt(middle, RADIUS * 0.58);
          const { lines, fontSize } = wheelLabel(name, names.length);
          // Names on the left half are turned over, so none reads upside down while the wheel is still.
          const turn = middle > 180 ? middle + 90 : middle - 90;
          return (
            <g key={`${name}-${index}`}>
              <path d={`M0 0 L${startX} ${startY} A${RADIUS} ${RADIUS} 0 ${slice > 180 ? 1 : 0} 1 ${endX} ${endY} Z`} fill={colors.fill} />
              <text
                x={labelX}
                y={labelY}
                fill={colors.text}
                fontSize={fontSize}
                fontWeight={700}
                textAnchor="middle"
                dominantBaseline="middle"
                transform={`rotate(${turn} ${labelX} ${labelY})`}
              >
                {lines.map((line, lineIndex) => (
                  <tspan key={lineIndex} x={labelX} dy={lineIndex === 0 ? `${-(lines.length - 1) * 0.55}em` : "1.1em"}>
                    {line}
                  </tspan>
                ))}
              </text>
            </g>
          );
        })}
        <circle r={10} fill="#ffffff" stroke="#e2725b" strokeWidth={3} />
      </svg>
    </div>
  );
}
