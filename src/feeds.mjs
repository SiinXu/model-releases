/** Shared feed merge + ICS/RSS/JSON builders. No Node APIs; safe for Workers. */

export const FEEDS = [
  ["openai", "https://openai.com/news/rss.xml"],
  ["google", "https://blog.google/innovation-and-ai/rss/"],
  ["meta", "https://about.fb.com/news/feed/"],
  ["hf", "https://huggingface.co/blog/feed.xml"],
];

export const MODELISH =
  /\b(gpt|claude|gemini|grok|mistral|qwen|deepseek|kimi|glm|minimax|muse|llama|opus|sonnet|haiku|fable|astra)\b/i;
export const RELEASEISH =
  /\b(introducing|introduces|released|release of|launches|launched|announces|announced)\b/i;
/* Regional launches, product availability, feature updates — not a new model. */
export const SKIPISH =
  /\b(?:dashboard|benchmark|podcast|hiring|jobs|now available|available (?:in|to|for|on)|rolling out|rolls out|expands? (?:to|into)|coming to|comes to|expanding (?:to|access)|generally available|regional (?:launch|rollout)|in (?:the )?(?:uk|u\.?k\.?|united kingdom|eu|european union|eea|india|japan|korea|south korea|australia|canada|brazil|mexico|germany|france|singapore|uae|u\.?s\.a?\.?|united states|middle east|nordics?)|across (?:the )?(?:uk|eu|india|europe)|new capabilities|new features|new tools|improvements? to|updates? to)\b/i;
export const VERTICALISH =
  /\bfor\s+(?:law|legal|enterprise|businesses?|education|educators|healthcare|health care|life sciences?|science|scientists|developers?|devs|marketing|sales|finance|customers?|everyone|teams|government|security)\b/i;

/** Explicit bans for already-ingested junk; also applied when merging previous snapshots. */
export const DENYLIST = {
  ids: [
    "auto-introducing-muse-in-the-uk-a-personal-ai-agent-you-control",
    "auto-introducing-new-capabilities-to-gpt-rosalind",
  ],
  urls: [
    "https://about.fb.com/news/2026/11/introducing-muse-in-the-uk-a-personal-ai-agent-you-control",
    "https://openai.com/index/introducing-new-capabilities-to-gpt-rosalind",
  ],
};

const MAX_AGE_MS = 180 * 24 * 3600 * 1000;

export function normalizeUrl(u) {
  return String(u || "").trim().toLowerCase().replace(/\/+$/, "");
}

export function looksLikeNewModelTitle(title) {
  const s = String(title || "").trim();
  if (!s || SKIPISH.test(s)) return false;
  if (!MODELISH.test(s)) return false;
  if (!/^(?:introducing|introduces|announcing|announces|announced|releasing|releases|released|launching|launches|launched)\s+/i.test(s)) {
    return false;
  }
  if (/^(?:introducing|introduces|announcing|announces|announced|releasing|releases|released|launching|launches|launched)\s+new\s+(?:capabilities|features|tools)\b/i.test(s)) {
    return false;
  }
  return true;
}

export function shouldSkipTitle(title) {
  const s = String(title || "").trim();
  if (!s) return true;
  if (SKIPISH.test(s)) return true;
  if (VERTICALISH.test(s) && !looksLikeNewModelTitle(s)) return true;
  return false;
}

export function isDenied(entryOrItem) {
  if (!entryOrItem) return true;
  const id = entryOrItem.id || "";
  const title = entryOrItem.name || entryOrItem.title || entryOrItem.source?.title || "";
  const url = entryOrItem.source?.url || entryOrItem.link || entryOrItem.url || "";
  if (id && DENYLIST.ids.includes(id)) return true;
  if (url && DENYLIST.urls.some((d) => normalizeUrl(d) === normalizeUrl(url))) return true;
  if (entryOrItem.auto && shouldSkipTitle(title)) return true;
  return false;
}

export function applyDenylist(entries) {
  return (entries || []).filter((e) => !isDenied(e));
}

export function parseRss(xml) {
  const items = [];
  const blocks = String(xml).split(/<item[\s>]/i).slice(1);
  for (const b of blocks) {
    const title = (b.match(/<title[^>]*>(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?<\/title>/is) || [])[1] || "";
    const link =
      (b.match(/<link[^>]*>([^<]+)<\/link>/i) || [])[1] ||
      (b.match(/<guid[^>]*>([^<]+)<\/guid>/i) || [])[1] ||
      "";
    const date = (b.match(/<pubDate[^>]*>([^<]+)<\/pubDate>/i) || [])[1] || "";
    items.push({
      title: title.replace(/<!\[CDATA\[|\]\]>/g, "").trim(),
      link: link.trim(),
      date: date.trim(),
    });
  }
  return items;
}

export function slug(s) {
  return String(s)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

export function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function icsEscape(s) {
  return String(s ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}
function icsFold(line) {
  const out = [];
  let s = line;
  while (s.length > 73) {
    out.push(s.slice(0, 73));
    s = " " + s.slice(73);
  }
  out.push(s);
  return out.join("\r\n");
}

function alreadyCovered(title, byId) {
  const n = title.toLowerCase();
  for (const e of byId.values()) {
    const en = String(e.name || "").toLowerCase();
    if (en && en.length >= 5 && (n.includes(en) || en.includes(n))) return true;
  }
  return false;
}

function mergeItemFromFeed(it, lab, today, byId, byUrl) {
  if (!it.link || byUrl.has(it.link)) return null;
  if (isDenied({ title: it.title, link: it.link, auto: true })) return null;
  if (!MODELISH.test(it.title) || !RELEASEISH.test(it.title) || shouldSkipTitle(it.title)) return null;
  if (alreadyCovered(it.title, byId)) return null;
  const id = "auto-" + slug(it.title);
  if (byId.has(id)) return null;
  const d = it.date ? new Date(it.date) : null;
  if (!d || Number.isNaN(d.getTime())) return null;
  if (Math.abs(Date.now() - d.getTime()) > MAX_AGE_MS && d.toISOString().slice(0, 10) < today) return null;
  const iso = d.toISOString().slice(0, 10);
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
  const entry = {
    id,
    type: "model",
    status: iso > today ? "upcoming" : "released",
    lab: lab === "hf" ? "other" : lab,
    date: iso,
    name,
    source: { title: name, url: it.link },
    reviews: [],
    summary: tmpl,
    auto: true,
  };
  byId.set(id, entry);
  byUrl.add(it.link);
  return entry;
}

export async function refreshFromFeeds(seed, prev, fetcher) {
  const byId = new Map();
  const byUrl = new Set();
  for (const e of seed?.entries || []) {
    if (e?.id && !byId.has(e.id)) byId.set(e.id, e);
    if (e?.source?.url) byUrl.add(e.source.url);
  }
  for (const e of prev?.entries || []) {
    if (!e?.id || isDenied(e)) continue;
    if (!byId.has(e.id)) byId.set(e.id, e);
    if (e?.source?.url) byUrl.add(e.source.url);
  }
  const errors = [];
  const added = [];
  const today = new Date().toISOString().slice(0, 10);
  for (const [lab, url] of FEEDS) {
    try {
      const res = await fetcher(url, {
        headers: { "user-agent": "ModelReleaseCalendar/1.0 (Incidental AI)" },
        signal: AbortSignal.timeout(20000),
      });
      if (!res.ok) throw new Error(lab + " HTTP " + res.status);
      const xml = await res.text();
      for (const it of parseRss(xml)) {
        const entry = mergeItemFromFeed(it, lab, today, byId, byUrl);
        if (entry) added.push(entry.id);
      }
    } catch (err) {
      errors.push(String(err));
    }
  }
  const allFailed = errors.length === FEEDS.length;
  if (allFailed) {
    return {
      data: prev?.entries?.length ? prev : seed,
      errors,
      added,
      allFailed: true,
    };
  }
  const entries = applyDenylist([...byId.values()]);
  return {
    data: {
      updatedAt: new Date().toISOString(),
      timezone: "America/New_York",
      curated: true,
      entries,
    },
    errors,
    added,
    allFailed: false,
  };
}

export function buildIcs(data, name = "Model Release Calendar") {
  const list = data.entries || [];
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const dtstamp = stamp.slice(0, 15) + "Z";
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Incidental AI//Model Release Calendar//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:" + icsEscape(name),
    "X-WR-TIMEZONE:America/New_York",
  ];
  for (const e of list) {
    const end = e.endDate
      ? ymdPlusOne(e.endDate)
      : ymdPlusOne(e.date);
    lines.push("BEGIN:VEVENT");
    lines.push("UID:" + e.id + "@model-releases");
    lines.push("DTSTAMP:" + dtstamp);
    lines.push("DTSTART;VALUE=DATE:" + String(e.date).replaceAll("-", ""));
    lines.push("DTEND;VALUE=DATE:" + end);
    lines.push("SUMMARY:" + icsEscape(e.name + " (" + (e.lab || "") + ")"));
    lines.push("DESCRIPTION:" + icsEscape((e.summary?.en || "") + "\nSource: " + (e.source?.url || "")));
    if (e.source?.url) lines.push("URL:" + e.source.url);
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(icsFold).join("\r\n") + "\r\n";
}

function ymdPlusOne(s) {
  const t = new Date(s + "T00:00:00Z").getTime() + 86400000;
  return new Date(t).toISOString().slice(0, 10).replaceAll("-", "");
}

export function buildRss(data, origin = "https://model-releases.sinxu-xsy.workers.dev") {
  const items = (data.entries || [])
    .map(
      (e) => `    <item>
      <title>${esc(e.name)}</title>
      <link>${esc(e.source?.url || "")}</link>
      <guid isPermaLink="false">${esc(e.id)}</guid>
      <pubDate>${new Date((e.date || "") + "T12:00:00Z").toUTCString()}</pubDate>
      <description>${esc(e.summary?.en || "")}</description>
    </item>`
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Model Release Calendar</title>
    <link>${esc(origin)}/</link>
    <description>Confirmed AI model releases and developer conferences, with original sources.</description>
${items}
  </channel>
</rss>
`;
}

export function buildJsonFeed(data, origin = "https://model-releases.sinxu-xsy.workers.dev") {
  return JSON.stringify(
    {
      version: "https://jsonfeed.org/version/1.1",
      title: "Model Release Calendar",
      home_page_url: origin + "/",
      feed_url: origin + "/feed.json",
      description: "Confirmed AI model releases and developer conferences, with original sources.",
      items: (data.entries || []).map((e) => ({
        id: e.id,
        url: e.source?.url,
        title: e.name,
        content_text: e.summary?.en || "",
        date_published: e.date,
        authors: [{ name: e.lab }],
        tags: [e.type, e.status, e.lab],
      })),
    },
    null,
    2
  );
}
