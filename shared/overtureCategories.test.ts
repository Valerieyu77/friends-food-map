import { describe, expect, it } from "vitest";
import { cuisineForCategory, kindForCategory } from "./overtureCategories.js";

describe("Overture categories", () => {
  it("turn into Food Map's kinds", () => {
    expect(kindForCategory("korean_restaurant")).toBe("restaurant");
    expect(kindForCategory("tapas_bar")).toBe("restaurant");
    expect(kindForCategory("cocktail_bar")).toBe("bar");
    expect(kindForCategory("bubble_tea_shop")).toBe("drinks");
    expect(kindForCategory("coffee_shop")).toBe("cafe");
    expect(kindForCategory("bakery")).toBe("dessert");
    expect(kindForCategory("pancake_house")).toBe("brunch");
    expect(kindForCategory("fast_food_restaurant")).toBe("quick-bite");
  });

  it("turn into Food Map's cuisines where there is one", () => {
    expect(cuisineForCategory("korean_restaurant")).toBe("korean");
    expect(cuisineForCategory("sushi_restaurant")).toBe("japanese");
    expect(cuisineForCategory("pizza_restaurant")).toBe("italian");
    expect(cuisineForCategory("tapas_bar")).toBe("spanish");
    expect(cuisineForCategory("lebanese_restaurant")).toBe("middle-eastern");
    expect(cuisineForCategory("uzbek_restaurant")).toBe("central-asian");
    expect(cuisineForCategory("peruvian_restaurant")).toBe("latin-american");
    expect(cuisineForCategory("poke_restaurant")).toBe("hawaiian");
    expect(cuisineForCategory("bubble_tea_shop")).toBe("cafe");
    expect(cuisineForCategory("diner")).toBe("american");
  });

  it("leave a guess out rather than make a wrong one", () => {
    expect(cuisineForCategory("restaurant")).toBeUndefined();
    expect(cuisineForCategory("bar")).toBeUndefined();
    expect(kindForCategory("food_and_drink")).toBeUndefined();
    expect(kindForCategory(null)).toBeUndefined();
  });
});
