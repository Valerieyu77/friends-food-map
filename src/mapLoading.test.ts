import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** Every source file under a folder, with its text. */
function sourceFiles(folder: string): { file: string; text: string }[] {
  return readdirSync(folder, { recursive: true, encoding: "utf8" })
    .filter((file) => /\.tsx?$/.test(file) && !file.includes(".test."))
    .map((file) => ({ file: join(folder, file), text: readFileSync(join(folder, file), "utf8") }));
}

describe("the map library", () => {
  const files = sourceFiles("src");

  it("is used only inside the map itself (other files may borrow its types, which add nothing to the download)", () => {
    const users = files.filter(({ text }) => /^import (?!type )[^;]*from "maplibre-gl/m.test(text)).map(({ file }) => file);
    expect(users).toEqual([join("src", "screens", "FoodMap.tsx")]);
  });

  it("is reached only through LazyFoodMap, so it downloads when a map is first shown and not with the app", () => {
    const direct = files
      .filter(({ text }) => /^import (?!type )[^;]*from "[./]+(screens\/)?FoodMap\.js"/m.test(text))
      .map(({ file }) => file);
    expect(direct).toEqual([]);
  });

  it("cannot shrink the map to nothing, though its own styles now load after the app's and say position: relative", () => {
    const styles = readFileSync(join("src", "styles.css"), "utf8");
    expect(styles).toMatch(/\.map\.maplibregl-map[^{]*\{[^}]*position: absolute/);
  });
});
