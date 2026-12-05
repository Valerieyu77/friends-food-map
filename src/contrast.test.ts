import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const styles = readFileSync("src/styles.css", "utf8");

/** A color from the first :root block, such as "--coral-deep" → "#c0533c". */
function color(name: string): string {
  const root = styles.slice(styles.indexOf(":root"), styles.indexOf("}", styles.indexOf(":root")));
  const found = new RegExp(`${name}:\\s*(#[0-9a-f]{6})`, "i").exec(root);
  if (!found) throw new Error(`${name} is not a six-digit color in :root`);
  return found[1];
}

function luminance(hex: string): number {
  const [red, green, blue] = [1, 3, 5]
    .map((start) => parseInt(hex.slice(start, start + 2), 16) / 255)
    .map((channel) => (channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4));
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** How readable one color is on another; 4.5 or more is what ordinary text needs (WCAG AA). */
function contrast(text: string, background: string): number {
  const [lighter, darker] = [luminance(text), luminance(background)].sort((first, second) => second - first);
  return (lighter + 0.05) / (darker + 0.05);
}

describe("text colors", () => {
  it("can be read on the backgrounds they are used on", () => {
    expect(contrast("#ffffff", color("--coral-deep"))).toBeGreaterThanOrEqual(4.5);
    expect(contrast("#ffffff", color("--coral-strong"))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(color("--coral-strong"), color("--surface"))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(color("--coral-strong"), color("--coral-soft"))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(color("--muted"), color("--surface"))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(color("--muted"), color("--surface-sunken"))).toBeGreaterThanOrEqual(4.5);
  });

  it("never puts white text on the light coral, which is too pale for it", () => {
    const rules = styles.split("}").filter((rule) => /color:\s*#fff\b/i.test(rule) && /background:\s*var\(--coral\)/.test(rule));
    expect(rules).toEqual([]);
  });
});

describe("buttons and chosen things", () => {
  it("are deep coral, not black; only the toast, a message rather than a control, stays black", () => {
    const blackBackgrounds = styles.split("}").filter((rule) => /background:\s*var\(--ink\)/.test(rule)).map((rule) => rule.trim().split("{")[0].trim());
    expect(blackBackgrounds).toEqual([".toast"]);
  });
});
