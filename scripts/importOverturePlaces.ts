// Loads the places written by scripts/extract_overture_places.py into the database, replacing the ones there.
// Run with `npm run import-places`; it uses DATABASE_URL from .env, like the server.
import { readFileSync } from "node:fs";
import { createPostgresDatabase } from "../server/postgresDatabase.js";
import { createRepository } from "../server/repository.js";
import type { KnownPlaceInput } from "../server/repository.js";

const file = process.argv[2] ?? "data/overture-food-places.jsonl";
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is not set. Put it in .env.");

const places: KnownPlaceInput[] = readFileSync(file, "utf8")
  .split("\n")
  .filter((line) => line.trim())
  .map((line) => JSON.parse(line) as KnownPlaceInput);
// Photos are not touched here, so their addresses are never needed.
const repository = createRepository(createPostgresDatabase(databaseUrl), () => "");
const started = Date.now();
const count = await repository.replaceKnownPlaces(places);
console.log(`${count} known places in the database (${places.length} read from ${file}) in ${Math.round((Date.now() - started) / 1000)} s`);
console.log(`${await repository.fillMissingWebsites()} of the group's places got a website`);
process.exit(0);
