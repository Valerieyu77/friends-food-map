import { stickerUrl } from "../shared/avatars.js";
import { verdictText } from "../shared/cookedDishes.js";
import { cuisineById } from "../shared/cuisines.js";
import { cuisineSticker, cuisineTint } from "./cuisineArt.js";
import type { MonthRecap } from "./recap.js";

// A 3:4 picture, the size phones and chat apps show well.
const WIDTH = 1080;
const HEIGHT = 1440;
const PAD = 72;
const INNER = WIDTH - PAD * 2;
const GAP = 20;
const TILE_HEIGHT = 156;
const FOOTER_SPACE = 96;

const INK = "#111111";
const MUTED = "#6b6560";
const CORAL = "#e2725b";
const CORAL_DEEP = "#c0533c";
const SUNKEN = "#f6f3ef";
const FONT = `Inter, "Apple Color Emoji", "Segoe UI Emoji", system-ui, sans-serif`;

interface Tile {
  value: string;
  lines: string[];
}

function font(weight: number, size: number): string {
  return `${weight} ${size}px ${FONT}`;
}

/** Loads a picture for drawing; null if it fails, so the image still gets made without it. */
function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    // Friends' photos come from another site; without this the picture could not be saved.
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = url;
  });
}

function roundedRect(context: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number) {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.arcTo(x + width, y, x + width, y + height, radius);
  context.arcTo(x + width, y + height, x, y + height, radius);
  context.arcTo(x, y + height, x, y, radius);
  context.arcTo(x, y, x + width, y, radius);
  context.closePath();
}

/** Sets the largest font from `size` down to `smallest` that fits, then shortens the text only if it still does not. */
function fitText(context: CanvasRenderingContext2D, text: string, maxWidth: number, weight: number, size: number, smallest: number): string {
  let current = size;
  context.font = font(weight, current);
  while (context.measureText(text).width > maxWidth && current > smallest) {
    current -= 2;
    context.font = font(weight, current);
  }
  if (context.measureText(text).width <= maxWidth) return text;
  let shortened = [...text];
  while (shortened.length > 1 && context.measureText(`${shortened.join("").trimEnd()}…`).width > maxWidth) shortened = shortened.slice(0, -1);
  return `${shortened.join("").trimEnd()}…`;
}

/** Draws a picture filling the box, cropped like a cover photo. */
function drawCover(context: CanvasRenderingContext2D, image: HTMLImageElement, x: number, y: number, width: number, height: number) {
  const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
  const drawnWidth = image.naturalWidth * scale;
  const drawnHeight = image.naturalHeight * scale;
  context.drawImage(image, x + (width - drawnWidth) / 2, y + (height - drawnHeight) / 2, drawnWidth, drawnHeight);
}

/** A photo, or the cuisine's tint with its sticker (or emoji) in the middle, in a rounded box; true if it was a photo. */
async function drawPhotoBox(
  context: CanvasRenderingContext2D,
  box: { x: number; y: number; width: number; height: number; radius: number },
  photo: string | undefined,
  cuisine: string | undefined,
  fallbackEmoji: string,
): Promise<boolean> {
  const { x, y, width, height, radius } = box;
  const image = photo ? await loadImage(photo) : null;
  context.save();
  roundedRect(context, x, y, width, height, radius);
  context.clip();
  if (image) {
    drawCover(context, image, x, y, width, height);
  } else {
    context.fillStyle = cuisineTint(cuisine);
    context.fillRect(x, y, width, height);
    const size = Math.min(width, height) * 0.5;
    const sticker = cuisineSticker(cuisine);
    const stickerImage = sticker ? await loadImage(stickerUrl(sticker)) : null;
    if (stickerImage) {
      context.drawImage(stickerImage, x + (width - size) / 2, y + (height - size) / 2 - height * 0.08, size, size);
    } else {
      context.font = font(400, size * 0.8);
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(cuisineById(cuisine)?.emoji ?? fallbackEmoji, x + width / 2, y + height / 2 - height * 0.08);
      context.textAlign = "left";
      context.textBaseline = "alphabetic";
    }
  }
  context.restore();
  return image !== null;
}

function tilesFor(recap: MonthRecap): Tile[] {
  const tiles: Tile[] = [];
  if (recap.placesTried > 0) tiles.push({ value: String(recap.placesTried), lines: [recap.placesTried === 1 ? "place tried" : "places tried"] });
  if (recap.averageScore !== undefined) tiles.push({ value: recap.averageScore.toFixed(1), lines: ["average score"] });
  if (recap.topCuisine) {
    const cuisine = cuisineById(recap.topCuisine.cuisine)!;
    const times = recap.topCuisine.count === 1 ? "once" : `${recap.topCuisine.count} times`;
    tiles.push({ value: `${cuisine.emoji} ${cuisine.label}`, lines: ["eaten most", times] });
  }
  if (recap.wantToGoAdded > 0) tiles.push({ value: String(recap.wantToGoAdded), lines: ["added to", "Want to go"] });
  if (recap.biggestSpend) tiles.push({ value: `$${recap.biggestSpend.priceAmount}`, lines: ["biggest spend", recap.biggestSpend.place.name] });
  if (recap.cheapestFind) tiles.push({ value: `$${recap.cheapestFind.priceAmount}`, lines: ["cheapest find", recap.cheapestFind.place.name] });
  return tiles;
}

function drawTile(context: CanvasRenderingContext2D, tile: Tile, x: number, y: number, width: number) {
  context.fillStyle = SUNKEN;
  roundedRect(context, x, y, width, TILE_HEIGHT, 28);
  context.fill();
  const textWidth = width - 56;
  context.fillStyle = INK;
  context.fillText(fitText(context, tile.value, textWidth, 800, 56, 26), x + 28, y + 72);
  context.fillStyle = MUTED;
  tile.lines.forEach((line, index) => {
    context.fillText(fitText(context, line, textWidth, 600, 26, 20), x + 28, y + 110 + index * 30);
  });
}

async function drawFavorite(context: CanvasRenderingContext2D, recap: MonthRecap, y: number, height: number) {
  const favorite = recap.favorite!;
  const isPhoto = await drawPhotoBox(context, { x: PAD, y, width: INNER, height, radius: 36 }, favorite.photoUrls[0], favorite.place.cuisine, "🍽️");

  if (isPhoto) {
    // A dark fade at the bottom so the white name reads on any photo.
    context.save();
    roundedRect(context, PAD, y, INNER, height, 36);
    context.clip();
    const fade = context.createLinearGradient(0, y + height * 0.45, 0, y + height);
    fade.addColorStop(0, "rgba(0,0,0,0)");
    fade.addColorStop(1, "rgba(0,0,0,0.62)");
    context.fillStyle = fade;
    context.fillRect(PAD, y, INNER, height);
    context.restore();
  }

  const score = `${favorite.rating}/10`;
  context.font = font(800, 40);
  const pillWidth = context.measureText(score).width + 44;
  const pillX = PAD + INNER - 32 - pillWidth;
  const bottom = y + height - 36;
  context.fillStyle = CORAL;
  roundedRect(context, pillX, bottom - 60, pillWidth, 64, 32);
  context.fill();
  context.fillStyle = "#ffffff";
  context.fillText(score, pillX + 22, bottom - 14);

  context.fillStyle = isPhoto ? "rgba(255,255,255,0.88)" : MUTED;
  context.font = font(700, 26);
  context.fillText("Favorite place", PAD + 36, bottom - 72);
  context.fillStyle = isPhoto ? "#ffffff" : INK;
  context.fillText(fitText(context, favorite.place.name, pillX - PAD - 36 - 24, 800, 52, 30), PAD + 36, bottom - 12);
}

async function drawKitchen(context: CanvasRenderingContext2D, recap: MonthRecap, y: number) {
  context.fillStyle = SUNKEN;
  roundedRect(context, PAD, y, INNER, TILE_HEIGHT, 28);
  context.fill();
  const best = recap.bestDish!;
  const thumb = TILE_HEIGHT - 32;
  await drawPhotoBox(context, { x: PAD + 16, y: y + 16, width: thumb, height: thumb, radius: 20 }, best.photoUrls[0], best.cuisine, "🍳");
  const textX = PAD + 16 + thumb + 28;
  const textWidth = PAD + INNER - 28 - textX;
  const cooked = recap.dishesCooked === 1 ? "1 dish cooked at home" : `${recap.dishesCooked} dishes cooked at home`;
  context.fillStyle = INK;
  context.fillText(fitText(context, cooked, textWidth, 800, 36, 26), textX, y + 54);
  context.fillStyle = MUTED;
  context.fillText(fitText(context, `Best: ${best.name}`, textWidth, 600, 26, 20), textX, y + 94);
  context.fillText(fitText(context, verdictText(best.verdict), textWidth, 600, 26, 20), textX, y + 128);
}

/** Draws "My November in food" as a 3:4 PNG: the favorite place's photo, the month's numbers, and home cooking. */
export async function drawRecapImage(recap: MonthRecap, monthTitle: string): Promise<Blob> {
  try {
    await Promise.all([document.fonts.load(font(800, 80)), document.fonts.load(font(700, 26)), document.fonts.load(font(600, 26))]);
  } catch {
    // Without the web font the picture uses the system font, which is fine.
  }
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser cannot make pictures.");

  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, WIDTH, HEIGHT);

  context.fillStyle = MUTED;
  context.font = font(700, 26);
  context.fillText("FRIENDS FOOD MAP", PAD, PAD + 26);
  // "My November" in black and "in food" in coral, on one line.
  const lead = `My ${monthTitle} `;
  fitText(context, `${lead}in food`, INNER, 800, 76, 44);
  context.fillStyle = INK;
  context.fillText(lead, PAD, PAD + 116);
  context.fillStyle = CORAL_DEEP;
  context.fillText("in food", PAD + context.measureText(lead).width, PAD + 116);

  const tiles = tilesFor(recap);
  const tileRows = Math.ceil(tiles.length / 2);
  const tilesHeight = tileRows * TILE_HEIGHT + Math.max(tileRows - 1, 0) * GAP;
  const kitchenHeight = recap.bestDish ? TILE_HEIGHT + GAP : 0;
  let y = PAD + 156;
  const room = HEIGHT - FOOTER_SPACE - y - tilesHeight - kitchenHeight - GAP;

  if (recap.favorite) {
    const photoHeight = Math.max(320, Math.min(680, room));
    await drawFavorite(context, recap, y, photoHeight);
    y += photoHeight + GAP;
  }

  const halfWidth = (INNER - GAP) / 2;
  tiles.forEach((tile, index) => {
    const lastAlone = index === tiles.length - 1 && tiles.length % 2 === 1;
    const x = index % 2 === 0 ? PAD : PAD + halfWidth + GAP;
    drawTile(context, tile, x, y + Math.floor(index / 2) * (TILE_HEIGHT + GAP), lastAlone ? INNER : halfWidth);
  });
  y += tilesHeight + (tiles.length > 0 ? GAP : 0);

  if (recap.bestDish) await drawKitchen(context, recap, y);

  context.fillStyle = MUTED;
  context.font = font(600, 24);
  context.textAlign = "center";
  context.fillText("friends-food-map.vercel.app", WIDTH / 2, HEIGHT - 44);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Could not make the picture."))), "image/png");
  });
}
