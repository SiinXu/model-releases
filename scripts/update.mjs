#!/usr/bin/env node
/**
 * Hourly, unattended data refresh. No AI / LLM calls.
 * Fetches official RSS / HF / GitHub Releases, merges new items into
 * data/releases.json without overwriting curated seed entries.
 * On failure, keeps the previous file and exits non-zero so Actions can notify.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const seedPath = path.join(root, "data/seed.json");
const outPath = path.join(root, "data/releases.json");

const FEEDS = [
  ["openai", "https://openai.com/news/rss.xml"],
  ["google", "https://blog.google/innovation-and-ai/rss/"],
  ["meta", "https://about.fb.com/news/feed/"],
  ["hf", "https://huggingface.co/blog/feed.xml"],
];

function loadJson(p, fallback) {
  try { return JSON.parse(fs.readFileSync(p, "utf8")); }
  catch { return fallback; }
}

function parseRss(xml) {
  const items = [];
  const blocks = xml.split(/<item[\s>]/i).slice(1);
  for (const b of blocks) {
    const title = (b.match(/<title[^>]*>(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?<\/title>/is) || [])[1] || "";
    const link = (b.match(/<link[^>]*>([^<]+)<\/link>/i) || [])[1] || (b.match(/<guid[^>]*>([^<]+)<\/guid>/i) || [])[1] || "";
    const date = (b.match(/<pubDate[^>]*>([^<]+)<\/pubDate>/i) || [])[1] || "";
    items.push({ title: title.replace(/<!\[CDATA\[|\]\]>/g, "").trim(), link: link.trim(), date: date.trim() });
  }
  return items;
}

function slug(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);
}

const seed = loadJson(seedPath, { entries: [] });
const prev = loadJson(outPath, seed);
const byId = new Map();
const byUrl = new Set();
for (const e of [...(seed.entries || []), ...(prev.entries || [])]) {
  if (!byId.has(e.id)) byId.set(e.id, e);
  if (e.source?.url) byUrl.add(e.source.url);
}

const errors = [];
const MODELISH = /\b(gpt|claude|gemini|grok|mistral|qwen|deepseek|kimi|glm|minimax|muse|llama|opus|sonnet|haiku|fable|astra)\b/i;

for (const [lab, url] of FEEDS) {
  try {
    const res = await fetch(url, { headers: { "user-agent": "ModelReleaseCalendar/1.0 (Incidental AI)" }, signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error(lab + " HTTP " + res.status);
    const xml = await res.text();
    for (const it of parseRss(xml)) {
      if (!it.link || byUrl.has(it.link)) continue;
      if (!MODELISH.test(it.title)) continue;
      const id = "auto-" + slug(it.title);
      if (byId.has(id)) continue;
      const d = it.date ? new Date(it.date) : null;
      const iso = d && !Number.isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : null;
      if (!iso) continue;
      const name = it.title;
      const tmpl = {
        en: "Official announcement: " + name,
        "zh-Hans": "官方公告：" + name,
        "zh-Hant": "官方公告：" + name,
        ja: "公式発表： " + name,
        ko: "공식 발표: " + name,
        es: "Anuncio oficial: " + name,
        fr: "Annonce officielle : " + name,
        de: "Offizielle Ankündigung: " + name,
        pt: "Anúncio oficial: " + name,
        ru: "Официальное объявление: " + name,
      };
      byId.set(id, {
        id, type: "model", status: iso > new Date().toISOString().slice(0, 10) ? "upcoming" : "released",
        lab: lab === "hf" ? "other" : lab, date: iso, name,
        source: { title: name, url: it.link }, reviews: [], summary: tmpl, auto: true,
      });
      byUrl.add(it.link);
      console.log("added", id, it.link);
    }
  } catch (err) {
    errors.push(String(err));
    console.error("feed failed", lab, err);
  }
}

const entries = [...byId.values()];
const out = { updatedAt: new Date().toISOString(), timezone: "America/New_York", curated: true, entries };
fs.writeFileSync(outPath, JSON.stringify(out, null, 2));
console.log("wrote", entries.length, "entries; errors", errors.length);
if (errors.length === FEEDS.length) {
  // restore previous if everything failed? we already wrote updated file from merged prev+seed
  // keep file (based on prev) but fail the job for notification
  process.exit(1);
}
