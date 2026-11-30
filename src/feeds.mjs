/** Shared feed merge + ICS/RSS/JSON builders. No Node APIs; safe for Workers. */

export const SITE = "https://models.incidental.site";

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
  if (
    entryOrItem.auto &&
    (entryOrItem.type === "weights" || /^auto-hf-/.test(id)) &&
    shouldSkipWeights(entryOrItem.source?.title || title || id)
  ) {
    return true;
  }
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


export const ENTRY_TYPES = ["model", "event", "benchmark", "price", "weights", "deprecation", "keynote", "paper"];

export const TYPE_KEYS = {
  model: "typeModel",
  event: "typeEvent",
  benchmark: "typeBenchmark",
  price: "typePrice",
  weights: "typeWeights",
  deprecation: "typeDeprecation",
  keynote: "typeKeynote",
  paper: "typePaper",
};

export const HF_ORGS = {
  "meta-llama": "meta",
  mistralai: "mistral",
  Qwen: "qwen",
  "deepseek-ai": "deepseek",
  google: "google",
  openai: "openai",
  moonshotai: "moonshot",
  "zai-org": "zhipu",
  THUDM: "zhipu",
  MiniMaxAI: "minimax",
  "xai-org": "xai",
  microsoft: "microsoft",
};

const WEIGHT_SKIP = /(?:GGUF|NVFP4|MXFP8|-FP8(?:-|$)|ONNX|Draft|-PE$|-I2I|-T2I|lora|LoRA|\bBF16\b|\bFP16\b|\bFP32\b|\bAWQ\b|\bGPTQ\b|\bEXL2\b|\bMLX\b|pytorch|jax)/i;

/* Research dumps, quant packs, locale forks, and dated mid-gen checkpoints — not notable open-weight drops. */
const WEIGHT_NOISE = /(?:ForcedAligner|CleanRandom|RoboTwin|LIBERO|dataselection|lowres|Vision-Exp|_ttt\d|_block\d)/i;
const WEIGHT_MSFT_KEEP = /^(?:Aion|Phi(?:-\d|\d)|MAI|UserLM|Orca|Kosmos|WizardLM)\b/i;

export function shouldSkipWeights(nameOrId) {
  const raw = String(nameOrId || "").replace(/\s*\(open weights\)\s*$/i, "").trim();
  const base = (raw.includes("/") ? raw.split("/").pop() : raw) || "";
  if (!base) return true;
  if (WEIGHT_SKIP.test(base)) return true;
  if (WEIGHT_NOISE.test(base)) return true;
  if (base.includes("_")) return true;
  if (!/[A-Z]/.test(base)) return true;
  if (/(?:^|[-_.])(?:[1-9]\d{0,2}M)(?:$|[-_.])/i.test(base)) return true;
  if (/(?:^|[-_.])0\.\d+B(?:$|[-_.])/i.test(base)) return true;
  if (/(?:-|_)(?:ar|arabic|en|zh|ja|ko|es|fr|de|pt|ru|hi)$/i.test(base)) return true;
  if (/(?:^|-)(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])$/.test(base)) return true;
  const org = raw.includes("/") ? raw.split("/")[0].toLowerCase() : "";
  if ((org === "microsoft" || /^auto-hf-microsoft-/.test(String(nameOrId || ""))) && !WEIGHT_MSFT_KEEP.test(base)) {
    return true;
  }
  return false;
}

function autoSummary(name, prefix) {
  const full = prefix + name;
  return {
    en: full,
    "zh-Hans": "官方来源：" + name,
    "zh-Hant": "官方來源：" + name,
    ja: "公式情報： " + name,
    ko: "공식 출처: " + name,
    es: "Fuente oficial: " + name,
    fr: "Source officielle : " + name,
    de: "Offizielle Quelle: " + name,
    pt: "Fonte oficial: " + name,
    ru: "Официальный источник: " + name,
  };
}

function ymdDaysAgo(today, days) {
  const [y, m, d] = String(today).split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d - days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return yy + "-" + mm + "-" + dd;
}

async function ingestHfWeights(fetcher, today, byId, byUrl, added, errors) {
  const cutoff = ymdDaysAgo(today, 180);
  for (const [org, lab] of Object.entries(HF_ORGS)) {
    try {
      const url =
        "https://huggingface.co/api/models?author=" +
        encodeURIComponent(org) +
        "&sort=createdAt&direction=-1&limit=12";
      const res = await fetcher(url, {
        headers: { "user-agent": "ModelReleaseCalendar/1.0 (Incidental AI)" },
        signal: AbortSignal.timeout(20000),
      });
      if (!res.ok) throw new Error("hf " + org + " HTTP " + res.status);
      const list = await res.json();
      for (const m of Array.isArray(list) ? list : []) {
        const hid = String(m.id || "");
        const created = String(m.createdAt || "").slice(0, 10);
        if (!hid || !created || created < cutoff) continue;
        const short = hid.split("/")[1] || hid;
        if (shouldSkipWeights(hid)) continue;
        const hfUrl = "https://huggingface.co/" + hid;
        if (byUrl.has(hfUrl)) continue;
        const eid = "auto-hf-" + slug(hid);
        if (byId.has(eid)) continue;
        if (alreadyCovered(short.replace(/[-_]/g, " "), byId)) continue;
        const name = short + " (open weights)";
        const entry = {
          id: eid,
          type: "weights",
          status: created > today ? "upcoming" : "released",
          lab,
          date: created,
          name,
          source: { title: hid, url: hfUrl },
          reviews: [],
          summary: autoSummary(hid, "Official open-weights listing on Hugging Face: "),
          auto: true,
        };
        byId.set(eid, entry);
        byUrl.add(hfUrl);
        added.push(eid);
      }
    } catch (err) {
      errors.push(String(err));
    }
  }
}

async function ingestLmarena(fetcher, prev, byId, added, errors) {
  try {
    const url =
      "https://datasets-server.huggingface.co/rows?dataset=lmarena-ai/leaderboard-dataset&config=text&split=latest&offset=0&length=40";
    const res = await fetcher(url, {
      headers: { "user-agent": "ModelReleaseCalendar/1.0 (Incidental AI)" },
      signal: AbortSignal.timeout(25000),
    });
    if (!res.ok) throw new Error("lmarena HTTP " + res.status);
    const body = await res.json();
    const overall = (body.rows || [])
      .map((r) => r.row || r)
      .filter((r) => r && r.category === "overall")
      .sort((a, b) => (a.rank || 0) - (b.rank || 0));
    if (!overall.length) return prev?.meta || {};
    const date = String(overall[0].leaderboard_publish_date || "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return prev?.meta || {};
    const top = overall.slice(0, 5).map((r) => ({
      rank: r.rank,
      name: r.model_name,
      org: r.organization,
      rating: r.rating,
    }));
    const snap = { date, top };
    const prevSnap = prev?.meta?.lmarenaOverall;
    const first = top[0];
    if (first && prevSnap && prevSnap.date && prevSnap.date < date) {
      const prevTop = prevSnap.top || [];
      const prevNames = new Set(prevTop.slice(0, 3).map((x) => x.name));
      const prevFirst = prevTop[0] && prevTop[0].name;
      const lab = HF_ORGS[first.org] || (["google", "anthropic", "meta", "openai", "xai", "mistral", "qwen", "deepseek"].includes(first.org) ? first.org : "other");
      if (prevFirst && prevFirst !== first.name) {
        const eid = "auto-lmarena-overall-1-" + date;
        if (!byId.has(eid)) {
          const name = first.name + " reaches #1 on LMArena";
          const sourceUrl = "https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset";
          byId.set(eid, {
            id: eid,
            type: "benchmark",
            status: "released",
            lab,
            date,
            name,
            source: { title: "LMArena leaderboard dataset", url: sourceUrl },
            reviews: [{ title: "LMArena", url: "https://lmarena.ai/" }],
            summary: autoSummary(
              first.name + " took #1 on the " + date + " LMArena text overall snapshot, ahead of " + (prevFirst || "the previous leader") + ".",
              ""
            ),
            auto: true,
          });
          added.push(eid);
        }
      } else {
        for (const row of top.slice(0, 3)) {
          if (!prevNames.has(row.name) && row.rank <= 3) {
            const eid = "auto-lmarena-top3-" + date + "-" + slug(row.name);
            if (byId.has(eid)) continue;
            const rowLab = HF_ORGS[row.org] || (["google", "anthropic", "meta", "openai"].includes(row.org) ? row.org : "other");
            byId.set(eid, {
              id: eid,
              type: "benchmark",
              status: "released",
              lab: rowLab,
              date,
              name: row.name + " enters LMArena overall top 3",
              source: { title: "LMArena leaderboard dataset", url: "https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset" },
              reviews: [{ title: "LMArena", url: "https://lmarena.ai/" }],
              summary: autoSummary(
                row.name + " entered the top 3 (#" + String(Math.round(row.rank)) + ") on the " + date + " LMArena text overall snapshot.",
                ""
              ),
              auto: true,
            });
            added.push(eid);
          }
        }
      }
    }
    return { ...(prev?.meta || {}), lmarenaOverall: snap };
  } catch (err) {
    errors.push(String(err));
    return prev?.meta || {};
  }
}

async function ingestApiPriceEvents(fetcher, today, byId, byUrl, added, errors) {
  try {
    const url = "https://apiprice.incidental.site/api/events.json?page=1&limit=40";
    const res = await fetcher(url, {
      headers: {
        "user-agent": "ModelReleaseCalendar/1.0 (Incidental AI)",
        referer: "https://apiprice.incidental.site/en/",
      },
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) throw new Error("apiprice events HTTP " + res.status);
    const body = await res.json();
    for (const ev of body.events || []) {
      if (!ev || !ev.id) continue;
      const date = String(ev.detectedAt || "").slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
      const eid = "auto-price-" + slug(String(ev.id));
      if (byId.has(eid)) continue;
      const sourceUrl = ev.sourceUrl || "https://apiprice.incidental.site/en/";
      if (byUrl.has(sourceUrl + "#" + ev.id)) continue;
      const lab = ev.provider && HF_ORGS[ev.provider] ? HF_ORGS[ev.provider] : ev.provider || "other";
      const label = ev.displayName || ev.modelId || ev.id;
      const name = (ev.kind === "new_free_quota" ? "Quota change: " : ev.kind === "new_promotion" ? "Promotion: " : "Price change: ") + label;
      byId.set(eid, {
        id: eid,
        type: "price",
        status: date > today ? "upcoming" : "released",
        lab: ["openai","anthropic","google","meta","xai","mistral","deepseek","qwen","moonshot","zhipu"].includes(lab) ? lab : "other",
        date,
        name,
        source: { title: name, url: sourceUrl },
        reviews: [{ title: "API price tracker", url: "https://apiprice.incidental.site/en/" }],
        summary: autoSummary(name + (ev.pct != null ? " (" + ev.pct + "%)" : ""), "Recorded by the API price tracker: "),
        auto: true,
      });
      byUrl.add(sourceUrl + "#" + ev.id);
      added.push(eid);
    }
  } catch (err) {
    errors.push(String(err));
  }
}


export function mergeSnapshots(seed, live) {
  const seedEntries = seed?.entries || [];
  const liveEntries = live?.entries || [];
  if (!seedEntries.length && !liveEntries.length) return live || seed || { entries: [] };
  const byId = new Map();
  const byUrl = new Set();
  for (const e of seedEntries) {
    if (!e?.id || isDenied(e)) continue;
    byId.set(e.id, e);
    if (e.source?.url) byUrl.add(e.source.url);
  }
  for (const e of liveEntries) {
    if (!e?.id || byId.has(e.id) || isDenied(e)) continue;
    if (e.source?.url && byUrl.has(e.source.url)) continue;
    if (e.auto && alreadyCovered(e.name, byId)) continue;
    byId.set(e.id, e);
    if (e.source?.url) byUrl.add(e.source.url);
  }
  const base = live && liveEntries.length ? live : seed || {};
  return {
    ...base,
    timezone: base.timezone || seed?.timezone || "America/New_York",
    updatedAt: live?.updatedAt || seed?.updatedAt || base.updatedAt,
    entries: applyDenylist([...byId.values()]),
    meta: live?.meta || seed?.meta || base.meta,
  };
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
  const today = todayYMD();
  let attempts = 0;
  let failures = 0;
  for (const [lab, url] of FEEDS) {
    attempts += 1;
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
      failures += 1;
      errors.push(String(err));
    }
  }
  const beforeExtra = errors.length;
  attempts += 3;
  await ingestHfWeights(fetcher, today, byId, byUrl, added, errors);
  const meta = await ingestLmarena(fetcher, prev, byId, added, errors);
  await ingestApiPriceEvents(fetcher, today, byId, byUrl, added, errors);
  failures += errors.length - beforeExtra;
  const allFailed = attempts > 0 && failures === attempts && added.length === 0;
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
      meta,
    },
    errors,
    added,
    allFailed: false,
  };
}

export const LANGS = ["zh-Hans", "zh-Hant", "en", "ja", "ko", "es", "fr", "de", "pt", "ru"];

export const CAL_NAMES = {
  "zh-Hans": "模型发布日历",
  "zh-Hant": "模型發布日曆",
  en: "Model Release Calendar",
  ja: "モデル公開カレンダー",
  ko: "모델 출시 캘린더",
  es: "Calendario de lanzamientos de modelos",
  fr: "Calendrier des sorties de modèles",
  de: "Modell-Veröffentlichungskalender",
  pt: "Calendário de lançamentos de modelos",
  ru: "Календарь релизов моделей",
};

export function todayYMD(timeZone = "America/New_York") {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const get = (typ) => (parts.find((p) => p.type === typ) || {}).value;
  return get("year") + "-" + get("month") + "-" + get("day");
}

function icsEscape(s) {
  return String(s ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/\r\n/g, "\n")
    .replace(/\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

/** RFC 5545 line folding: 75 octets, continuation lines start with a single space. */
export function icsFold(line) {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const bytes = encoder.encode(line);
  if (bytes.length <= 75) return line;
  const parts = [];
  let i = 0;
  let budget = 75;
  while (i < bytes.length) {
    let end = Math.min(i + budget, bytes.length);
    while (end > i && end < bytes.length && (bytes[end] & 0xc0) === 0x80) end--;
    if (end === i) end = Math.min(i + budget, bytes.length);
    parts.push(decoder.decode(bytes.slice(i, end)));
    i = end;
    budget = 74;
  }
  return parts[0] + parts.slice(1).map((s) => "\r\n " + s).join("");
}

function ymdCompact(s) {
  return String(s || "").replaceAll("-", "");
}

/** Exclusive DATE end: day after an inclusive civil date, using UTC date arithmetic. */
export function ymdPlusOne(s) {
  const [y, m, d] = String(s).split("-").map(Number);
  if (!y || !m || !d) return "";
  const dt = new Date(Date.UTC(y, m - 1, d + 1));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return String(yy) + mm + dd;
}

function icsStamp(iso) {
  const raw = String(iso || new Date().toISOString()).replace(/[-:]/g, "").replace(/\.\d+/, "");
  if (/^\d{8}T\d{6}/.test(raw)) return raw.slice(0, 15) + "Z";
  return new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "").slice(0, 15) + "Z";
}

function summaryOf(e, lang) {
  const s = e?.summary || {};
  return s[lang] || s.en || "";
}

/**
 * All-day ICS for Google/Apple:
 * DTSTART;VALUE=DATE, DTEND exclusive, stable UID, CRLF, octet folding,
 * X-WR-CALNAME in the requested language. Undated entries are omitted.
 */
export function buildIcs(data, name, opts = {}) {
  const lang = LANGS.includes(opts.lang) ? opts.lang : "en";
  const calName = name || CAL_NAMES[lang] || CAL_NAMES.en;
  const list = (data.entries || []).filter(
    (e) => e && e.date && !e.undated && /^\d{4}-\d{2}-\d{2}$/.test(e.date)
  );
  const dtstamp = icsStamp(data.updatedAt);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Incidental AI//Model Release Calendar//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:" + icsEscape(calName),
    "X-WR-TIMEZONE:America/New_York",
  ];
  for (const e of list) {
    const inclusiveEnd = e.endDate && /^\d{4}-\d{2}-\d{2}$/.test(e.endDate) && e.endDate >= e.date
      ? e.endDate
      : e.date;
    const end = ymdPlusOne(inclusiveEnd);
    if (!end) continue;
    const desc = summaryOf(e, lang) + (e.source?.url ? "\nSource: " + e.source.url : "");
    lines.push("BEGIN:VEVENT");
    lines.push("UID:" + e.id + "@model-releases");
    lines.push("DTSTAMP:" + dtstamp);
    lines.push("DTSTART;VALUE=DATE:" + ymdCompact(e.date));
    lines.push("DTEND;VALUE=DATE:" + end);
    lines.push("SUMMARY:" + icsEscape(e.name + " (" + (e.lab || "") + ")"));
    lines.push("DESCRIPTION:" + icsEscape(desc));
    lines.push("URL:" + SITE + "/" + lang + "/e/" + e.id + ".html");
    lines.push("STATUS:" + (e.status === "rumor" ? "TENTATIVE" : "CONFIRMED"));
    lines.push("TRANSP:TRANSPARENT");
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(icsFold).join("\r\n") + "\r\n";
}

export function buildRss(data, origin = SITE, opts = {}) {
  const lang = LANGS.includes(opts.lang) ? opts.lang : "en";
  const lab = opts.lab ? String(opts.lab).toLowerCase() : "";
  const list = (data.entries || []).filter((e) => e && (!lab || e.lab === lab));
  const title = (CAL_NAMES[lang] || CAL_NAMES.en) + (lab ? " — " + lab : "");
  const items = list
    .map((e) => {
      const link = e.source?.url || origin + "/" + lang + "/e/" + e.id + ".html";
      const pub =
        e.date && /^\d{4}-\d{2}-\d{2}$/.test(e.date)
          ? "\n      <pubDate>" + new Date(e.date + "T12:00:00Z").toUTCString() + "</pubDate>"
          : "";
      return `    <item>
      <title>${esc(e.name)}</title>
      <link>${esc(link)}</link>
      <guid isPermaLink="false">${esc(e.id)}</guid>${pub}
      <category>${esc(e.type || "")}</category>
      <description>${esc(summaryOf(e, lang))}</description>
    </item>`;
    })
    .join("\n");
  const built = data.updatedAt ? "\n    <lastBuildDate>" + new Date(data.updatedAt).toUTCString() + "</lastBuildDate>" : "";
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>${esc(title)}</title>
    <link>${esc(origin)}/</link>
    <description>Confirmed AI model releases and developer conferences, with original sources.</description>${built}
    <language>${lang === "zh-Hans" ? "zh-cn" : lang === "zh-Hant" ? "zh-tw" : lang}</language>
${items}
  </channel>
</rss>
`;
}

export function buildJsonFeed(data, origin = SITE) {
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


export function pickLatestRelease(list) {
  return [...(list || [])]
    .filter((e) => e && e.status === "released" && e.type === "model" && e.date && !e.undated)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : String(a.name).localeCompare(String(b.name))))[0] || null;
}

function isNotYetStarted(e, today) {
  return !!(e && e.date && !e.undated && e.date > today);
}

function isInProgress(e, today) {
  if (!e || !e.date || e.undated) return false;
  if (e.status === "released" && e.type === "model") return false;
  const end = e.endDate || e.date;
  return e.date <= today && end >= today;
}

function byStartDate(a, b) {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  return String(a.name || "").localeCompare(String(b.name || ""));
}

export function pickHappeningNow(list, today) {
  return [...(list || [])].filter((e) => isInProgress(e, today)).sort(byStartDate)[0] || null;
}

export function pickNextConference(list, today) {
  return [...(list || [])]
    .filter((e) => e && e.type === "event" && isNotYetStarted(e, today))
    .sort(byStartDate)[0] || null;
}

export function pickNextUp(list, today) {
  return [...(list || [])]
    .filter((e) => e && e.type === "model" && e.status === "upcoming" && e.date && !e.undated && e.date >= today)
    .sort(byStartDate)[0] || null;
}

export function pickEmbedItem(list, today) {
  const next = pickNextUp(list, today);
  if (next) return { entry: next, kind: "nextUp" };
  const now = pickHappeningNow(list, today);
  if (now) return { entry: now, kind: "happeningNow" };
  const conf = pickNextConference(list, today);
  if (conf) return { entry: conf, kind: "nextConference" };
  const latest = pickLatestRelease(list);
  if (latest) return { entry: latest, kind: "latestRelease" };
  return null;
}

const EMBED_UI = {
  "zh-Hans": { nextUp: "即将到来", happeningNow: "正在进行", nextConference: "下一场大会", latestRelease: "最新发布", siteTitle: "模型发布日历", empty: "目前没有可显示的下一项。" },
  "zh-Hant": { nextUp: "即將到來", happeningNow: "正在進行", nextConference: "下一場大會", latestRelease: "最新發布", siteTitle: "模型發布日曆", empty: "目前沒有可顯示的下一項。" },
  en: { nextUp: "Next up", happeningNow: "Happening now", nextConference: "Next conference", latestRelease: "Latest release", siteTitle: "Model Release Calendar", empty: "Nothing upcoming is on file right now." },
  ja: { nextUp: "次の予定", happeningNow: "開催中", nextConference: "次のカンファレンス", latestRelease: "最新の発表", siteTitle: "モデル公開カレンダー", empty: "現在、表示できる次の項目はありません。" },
  ko: { nextUp: "다음 일정", happeningNow: "진행 중", nextConference: "다음 컨퍼런스", latestRelease: "최신 공개", siteTitle: "모델 출시 캘린더", empty: "지금 표시할 다음 항목이 없습니다." },
  es: { nextUp: "Próximamente", happeningNow: "En curso", nextConference: "Próxima conferencia", latestRelease: "Último lanzamiento", siteTitle: "Calendario de lanzamientos de modelos", empty: "Ahora mismo no hay un próximo elemento." },
  fr: { nextUp: "À venir", happeningNow: "En cours", nextConference: "Prochaine conférence", latestRelease: "Dernière sortie", siteTitle: "Calendrier des sorties de modèles", empty: "Rien à afficher pour le moment." },
  de: { nextUp: "Als Nächstes", happeningNow: "Läuft gerade", nextConference: "Nächste Konferenz", latestRelease: "Neueste Veröffentlichung", siteTitle: "Modell-Veröffentlichungskalender", empty: "Derzeit steht kein nächster Eintrag fest." },
  pt: { nextUp: "Em seguida", happeningNow: "Acontecendo agora", nextConference: "Próxima conferência", latestRelease: "Lançamento mais recente", siteTitle: "Calendário de lançamentos de modelos", empty: "Neste momento não há um próximo item." },
  ru: { nextUp: "Далее", happeningNow: "Идёт сейчас", nextConference: "Следующая конференция", latestRelease: "Последний релиз", siteTitle: "Календарь релизов моделей", empty: "Сейчас нет следующего пункта для показа." },
};

function embedUi(lang, key) {
  return (EMBED_UI[lang] || EMBED_UI.en)[key] || EMBED_UI.en[key] || key;
}

export function formatLongDateIntl(dateStr, lang, timeZone = "America/New_York") {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr || "")) return "";
  const [y, m, d] = dateStr.split("-").map(Number);
  const locale = lang === "zh-Hans" ? "zh-CN" : lang === "zh-Hant" ? "zh-TW" : lang;
  const dt = new Date(Date.UTC(y, m - 1, d, 12));
  return new Intl.DateTimeFormat(locale, { timeZone, year: "numeric", month: "long", day: "numeric" }).format(dt);
}

export function buildEmbedHtml(data, opts = {}) {
  const lang = LANGS.includes(opts.lang) ? opts.lang : "en";
  const today = opts.today || todayYMD();
  const picked = pickEmbedItem(data?.entries || [], today);
  const kicker = picked ? embedUi(lang, picked.kind) : embedUi(lang, "nextUp");
  const name = picked ? picked.entry.name : embedUi(lang, "empty");
  const when = picked && picked.entry.date ? formatLongDateIntl(picked.entry.date, lang) : "";
  const href = picked ? SITE + "/" + lang + "/e/" + picked.entry.id : SITE + "/" + lang + "/";
  const title = embedUi(lang, "siteTitle");
  return `<!DOCTYPE html>
<html lang="${esc(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(kicker)} · ${esc(title)}</title>
<meta name="robots" content="noindex">
<style>
  :root { color-scheme: light dark; --ink:#171614; --muted:#6d6962; --red:#c1121f; --paper:#f3f1ee; --cream:#efe8df; }
  * { box-sizing: border-box; }
  html, body { margin: 0; background: var(--paper); color: var(--ink); font: 15px/1.4 system-ui, sans-serif; }
  a.embed { display: block; padding: 0.9rem 1rem 0.85rem; text-decoration: none; color: inherit; min-height: 100vh; }
  .kicker { margin: 0 0 0.35rem; font-size: 0.68rem; letter-spacing: 0.14em; text-transform: uppercase; font-weight: 600; color: var(--red); }
  .name { margin: 0; font-size: 1.45rem; font-weight: 800; letter-spacing: -0.04em; line-height: 1.05; }
  .when { margin: 0.35rem 0 0; color: var(--muted); font-size: 0.92rem; }
  .site { margin: 0.7rem 0 0; font-size: 0.72rem; letter-spacing: 0.06em; text-transform: uppercase; color: var(--muted); }
</style>
</head>
<body>
<a class="embed" href="${esc(href)}" target="_top" rel="noopener noreferrer">
  <p class="kicker">${esc(kicker)}</p>
  <p class="name">${esc(name)}</p>
  ${when ? `<p class="when">${esc(when)}</p>` : ""}
  <p class="site">${esc(title)}</p>
</a>
</body>
</html>
`;
}
