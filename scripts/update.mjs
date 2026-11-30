#!/usr/bin/env node
/**
 * Hourly, unattended data refresh. No AI / LLM calls.
 * Used by GitHub Actions to commit data/releases.json when Actions can run.
 * The Worker Cron Trigger runs the same merge and persists a snapshot
 * (Durable Object / D1 when bound / Cache API) so the live stamp moves
 * even if Actions are unavailable.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { refreshFromFeeds } from "../src/feeds.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const seedPath = path.join(root, "data/seed.json");
const outPath = path.join(root, "data/releases.json");

function loadJson(p, fallback) {
  try { return JSON.parse(fs.readFileSync(p, "utf8")); }
  catch { return fallback; }
}

const seed = loadJson(seedPath, { entries: [] });
const prev = loadJson(outPath, seed);
const result = await refreshFromFeeds(seed, prev, fetch);

if (result.allFailed) {
  console.error("all feeds failed; keeping previous file", result.errors);
  process.exit(1);
}

fs.writeFileSync(outPath, JSON.stringify(result.data, null, 2) + "\n");
console.log("wrote", result.data.entries.length, "entries; added", result.added.length, "; errors", result.errors.length);
