import type { Place } from "../shared/types.js";

/** Where a place is, in words: "Kasama, 1001 North Winchester Avenue, Chicago", leaving out parts the name already has. */
function placeWords(place: Place): string {
  const extras = [place.address, place.city].filter((part): part is string => Boolean(part) && !place.name.includes(part as string));
  return [place.name, ...extras].join(", ");
}

/** Opens the place in Google Maps, which has its photos, hours, menu and directions. */
export function googleMapsUrl(place: Place): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(placeWords(place))}`;
}

/** Opens Google Maps directions from where the phone is, with every way to travel. */
export function directionsUrl(place: Place): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(placeWords(place))}`;
}

/**
 * Opens ChatGPT with a question about the place already typed, asking for the answer in Chinese: what it is known
 * for, what to order, and the menu translated. ChatGPT looks the place up itself.
 */
export function chatGptUrl(place: Place): string {
  const question =
    `Please answer in Simplified Chinese. Introduce this restaurant: ${placeWords(place)}. ` +
    "What is it known for, what are the must-order dishes and their prices, how long is the usual wait, " +
    "and please translate the main items of its menu into Chinese.";
  return `https://chatgpt.com/?q=${encodeURIComponent(question)}`;
}
