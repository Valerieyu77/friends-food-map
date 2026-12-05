import type { CuisineId } from "./cuisines.js";
import type { PlaceKind } from "./placeKinds.js";

// Overture Maps names each place's category (its taxonomy), such as "tapas_bar" or "bubble_tea_shop". These lists turn
// them into Food Map's kinds and cuisines. A category in no list keeps no guess, and someone picks it by hand.

const KIND_CATEGORIES: [PlaceKind, string[]][] = [
  [
    "bar",
    ["bar", "sports_bar", "cocktail_bar", "pub", "lounge", "brewery", "dive_bar", "wine_bar", "irish_pub", "beer_bar",
      "gastropub", "hookah_bar", "gay_bar", "distillery", "beer_garden", "speakeasy", "tiki_bar", "cigar_bar", "hotel_bar",
      "whiskey_bar", "piano_bar", "beach_bar", "winery", "wine_tasting_room", "airport_lounge"],
  ],
  ["cafe", ["coffee_shop", "cafe", "coffee_roastery", "internet_cafe", "cat_cafe", "tea_room"]],
  ["drinks", ["bubble_tea_shop", "smoothie_juice_bar", "non_alcoholic_beverage_venue", "acai_bowls"]],
  [
    "dessert",
    ["bakery", "ice_cream_shop", "dessert_shop", "candy_store", "donut_shop", "chocolatier", "frozen_yogurt_shop",
      "cupcake_shop", "popcorn_shop", "gelato_shop", "shaved_ice_shop", "pie_shop", "sugar_shack"],
  ],
  ["brunch", ["breakfast_and_brunch_restaurant", "pancake_house", "bagel_shop"]],
  [
    "quick-bite",
    ["fast_food_restaurant", "sandwich_shop", "delicatessen", "hot_dog_restaurant", "food_truck_stand", "food_court",
      "salad_bar", "pretzel_shop", "cafeteria", "doner_kebab_restaurant", "falafel_restaurant", "cheesesteak_restaurant",
      "fish_and_chips_restaurant", "empanada_restaurant", "chicken_wings_restaurant"],
  ],
];

const CUISINE_CATEGORIES: [CuisineId, string[]][] = [
  ["chinese", ["chinese", "dim_sum", "cantonese", "sichuan", "hunan", "dumpling", "taiwanese", "indo_chinese"]],
  ["japanese", ["japanese", "sushi", "ramen"]],
  ["korean", ["korean"]],
  ["thai", ["thai"]],
  ["vietnamese", ["vietnamese"]],
  ["indian", ["indian", "south_indian", "north_indian", "pakistani", "nepalese", "himalayan", "hyderabadi"]],
  ["mexican", ["mexican", "taco", "texmex"]],
  ["italian", ["italian", "pizza"]],
  ["mediterranean", ["mediterranean", "greek", "moroccan", "cypriot"]],
  [
    "middle-eastern",
    ["middle_eastern", "lebanese", "turkish", "falafel", "doner_kebab", "persian", "israeli", "syrian", "arabian", "egyptian",
      "iraqi", "yemeni", "halal"],
  ],
  ["spanish", ["spanish", "tapas_bar", "tapas", "basque", "catalan", "paella"]],
  ["french", ["french", "creperie", "brasserie"]],
  ["central-asian", ["uzbek", "mongolian", "afghan", "kazakh", "central_asian", "georgian"]],
  ["southeast-asian", ["filipino", "malaysian", "indonesian", "singaporean", "burmese", "cambodian", "laotian", "southeast_asian"]],
  [
    "latin-american",
    ["latin_american", "peruvian", "brazilian", "colombian", "venezuelan", "cuban", "salvadoran", "argentine", "caribbean",
      "puerto_rican", "dominican", "jamaican", "honduran", "guatemalan"],
  ],
  ["african", ["african", "ethiopian", "eritrean", "nigerian", "senegalese", "somali", "west_african"]],
  ["hawaiian", ["hawaiian", "poke"]],
  ["seafood", ["seafood", "oyster_bar", "fish", "crab_house"]],
  [
    "american",
    ["american", "burger", "barbecue", "steakhouse", "diner", "hot_dog", "chicken_wings", "chicken", "southern_american",
      "soul_food", "cajun_and_creole", "comfort_food", "bar_and_grill", "cheesesteak", "pancake_house"],
  ],
  [
    "cafe",
    ["coffee_shop", "cafe", "bakery", "dessert_shop", "ice_cream_shop", "donut_shop", "bubble_tea_shop", "tea_room",
      "gelato_shop", "frozen_yogurt_shop", "cupcake_shop", "chocolatier", "candy_store", "pie_shop", "coffee_roastery",
      "cat_cafe", "shaved_ice_shop", "smoothie_juice_bar"],
  ],
];

/** "korean_restaurant" → "korean"; other categories stay as they are. */
function withoutRestaurant(category: string): string {
  return category.endsWith("_restaurant") ? category.slice(0, -"_restaurant".length) : category;
}

/** The kind of place an Overture category means: any restaurant not listed elsewhere is a restaurant. */
export function kindForCategory(category: string | null | undefined): PlaceKind | undefined {
  if (!category) return undefined;
  const listed = KIND_CATEGORIES.find(([, categories]) => categories.includes(category));
  if (listed) return listed[0];
  if (category === "restaurant" || category.endsWith("_restaurant") || ["steakhouse", "diner", "bistro", "brasserie", "soul_food", "tapas_bar"].includes(category)) {
    return "restaurant";
  }
  return undefined;
}

/** The cuisine an Overture category means, or undefined when it says nothing Food Map has a cuisine for. */
export function cuisineForCategory(category: string | null | undefined): CuisineId | undefined {
  if (!category) return undefined;
  const plain = withoutRestaurant(category);
  return CUISINE_CATEGORIES.find(([, categories]) => categories.includes(plain) || categories.includes(category))?.[0];
}
