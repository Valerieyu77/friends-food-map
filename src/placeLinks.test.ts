import { describe, expect, it } from "vitest";
import { chatGptUrl, directionsUrl, googleMapsUrl } from "./placeLinks.js";

const auCheval = { id: "p1", name: "Au Cheval", address: "800 West Randolph Street", city: "Chicago" };

describe("place links", () => {
  it("searches Google Maps for the place by name and address", () => {
    expect(googleMapsUrl(auCheval)).toBe(
      "https://www.google.com/maps/search/?api=1&query=Au%20Cheval%2C%20800%20West%20Randolph%20Street%2C%20Chicago",
    );
  });

  it("opens ChatGPT with a question about the place that asks for Chinese and a translated menu", () => {
    const url = new URL(chatGptUrl(auCheval));
    expect(url.origin).toBe("https://chatgpt.com");
    const question = url.searchParams.get("q")!;
    expect(question).toContain("Au Cheval, 800 West Randolph Street, Chicago");
    expect(question).toContain("Simplified Chinese");
    expect(question).toContain("menu");
  });

  it("leaves out an address it does not have", () => {
    expect(googleMapsUrl({ id: "p2", name: "Sawada Coffee" })).toBe("https://www.google.com/maps/search/?api=1&query=Sawada%20Coffee");
  });

  it("does not repeat a city the place's name already has", () => {
    const url = new URL(directionsUrl({ id: "p3", name: "AMBAR Restaurant, Chicago", city: "Chicago" }));
    expect(url.searchParams.get("destination")).toBe("AMBAR Restaurant, Chicago");
  });
});
