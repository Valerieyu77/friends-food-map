/** How many whole turns the wheel makes before it slows to a stop. */
export const SPIN_TURNS = 5;

/**
 * The wheel's rotation, in degrees, that ends a spin with the middle of slice `index` under the pointer at the top,
 * after a few whole turns from where it is now. Slices run clockwise from the top.
 */
export function spinTarget(current: number, index: number, count: number, turns = SPIN_TURNS): number {
  const slice = 360 / count;
  const wanted = (360 - (index + 0.5) * slice) % 360;
  const now = ((current % 360) + 360) % 360;
  return current + turns * 360 + ((wanted - now + 360) % 360);
}

/** Which slice is under the pointer at the top for a rotation. */
export function sliceAt(rotation: number, count: number): number {
  const turned = ((rotation % 360) + 360) % 360;
  return Math.floor(((360 - turned) % 360) / (360 / count));
}

// The room a name has on the wheel, in its own units (radius 100): along a slice from near the middle to near the
// edge, and the largest and smallest letters used.
const LABEL_LENGTH = 74;
const LARGEST_FONT = 11;
const SMALLEST_FONT = 5;
// About how wide a letter is for its size, in this bold font.
const LETTER_WIDTH = 0.6;
// Names this long or shorter stay on one line.
const ONE_LINE = 12;

/** A name split into one or two lines, at the space nearest the middle (or the middle, without a space). */
export function nameLines(name: string): string[] {
  if (name.length <= ONE_LINE) return [name];
  const middle = name.length / 2;
  let split = -1;
  for (let index = 0; index < name.length; index++) {
    if (name[index] === " " && (split === -1 || Math.abs(index - middle) < Math.abs(split - middle))) split = index;
  }
  if (split === -1) return [name.slice(0, Math.ceil(middle)), name.slice(Math.ceil(middle))];
  return [name.slice(0, split), name.slice(split + 1)];
}

/** How a whole name fits on its slice: its lines and a letter size small enough for the longest line and the slice's width. */
export function wheelLabel(name: string, slices: number): { lines: string[]; fontSize: number } {
  const lines = nameLines(name.trim());
  const longest = Math.max(...lines.map((line) => line.length));
  // The slice's width halfway out, which the lines stack across.
  const sliceWidth = (2 * Math.PI * 58) / slices;
  const byLength = LABEL_LENGTH / (longest * LETTER_WIDTH);
  const byWidth = (sliceWidth * 0.8) / (lines.length * 1.15);
  return { lines, fontSize: Math.max(SMALLEST_FONT, Math.min(LARGEST_FONT, byLength, byWidth)) };
}
