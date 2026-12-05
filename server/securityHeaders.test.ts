import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MAP_STYLE_URL } from "../src/mapStyle.js";

const config = JSON.parse(readFileSync("vercel.json", "utf8")) as { headers: { source: string; headers: { key: string; value: string }[] }[] };
const indexHtml = readFileSync("index.html", "utf8");

/** The sources a directive of the live site's content security policy allows. */
function allowed(directive: string): string[] {
  const policy = config.headers.flatMap((rule) => rule.headers).find((header) => header.key === "Content-Security-Policy")!.value;
  const rule = policy.split(";").map((part) => part.trim().split(/\s+/)).find(([name]) => name === directive);
  return rule?.slice(1) ?? [];
}

describe("the live site's security policy", () => {
  it("covers every page", () => {
    expect(config.headers.map((rule) => rule.source)).toContain("/(.*)");
  });

  it("lets the map load its style, tiles and labels", () => {
    expect(allowed("connect-src")).toContain(new URL(MAP_STYLE_URL).origin);
  });

  it("lets the page load the fonts it links to", () => {
    const fontSheets = [...indexHtml.matchAll(/<link href="(https:[^"]+)" rel="stylesheet"/g)].map(([, url]) => new URL(url).origin);
    expect(fontSheets.length).toBeGreaterThan(0);
    for (const origin of fontSheets) expect(allowed("style-src")).toContain(origin);
    expect(allowed("font-src")).toContain("https://fonts.gstatic.com");
  });

  it("lets photos load from Supabase Storage and from the phone before upload", () => {
    expect(allowed("img-src")).toEqual(expect.arrayContaining(["https://*.supabase.co", "data:", "blob:"]));
  });

  it("keeps the app out of other sites' frames and runs only its own scripts", () => {
    expect(allowed("frame-ancestors")).toEqual(["'none'"]);
    expect(allowed("script-src")).toEqual(["'self'"]);
  });
});
