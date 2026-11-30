import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { markSvg, heroVisualHtml } from "../src/art.mjs";
import { buildIcs, buildRss, buildJsonFeed, buildEmbedHtml, todayYMD, CAL_NAMES, TYPE_KEYS, ENTRY_TYPES } from "../src/feeds.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const publicDir = path.join(root, "public");
const SITE = "https://models.incidental.site";
const LANGS = ["zh-Hans", "zh-Hant", "en", "ja", "ko", "es", "fr", "de", "pt", "ru"];
const CJK = new Set(["zh-Hans", "zh-Hant", "ja", "ko"]);
const AUTONYM = {
  "zh-Hans": "简体中文",
  "zh-Hant": "繁體中文",
  en: "English",
  ja: "日本語",
  ko: "한국어",
  es: "Español",
  fr: "Français",
  de: "Deutsch",
  pt: "Português",
  ru: "Русский",
};

const seedPath = fs.existsSync(path.join(root, "data/releases.json"))
  ? path.join(root, "data/releases.json")
  : path.join(root, "data/seed.json");
const data = JSON.parse(fs.readFileSync(seedPath, "utf8"));
const locales = JSON.parse(fs.readFileSync(path.join(root, "data/locales.json"), "utf8"));
if (!data.updatedAt) data.updatedAt = new Date().toISOString();

function rmrf(d) {
  if (fs.existsSync(d)) fs.rmSync(d, { recursive: true, force: true });
}
function mkdir(d) {
  fs.mkdirSync(d, { recursive: true });
}
function write(p, s) {
  mkdir(path.dirname(p));
  fs.writeFileSync(p, s);
}
function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
function t(lang, key, vars) {
  let s = locales[lang]?.[key] ?? locales.en?.[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll("{" + k + "}", String(v));
  return s;
}
function labName(lang, id) {
  return locales[lang]?.labs?.[id] || id;
}
function typeLabelOf(lang, typ) {
  return t(lang, TYPE_KEYS[typ] || "typeModel");
}
function summaryOf(e, lang) {
  return e.summary?.[lang] || e.summary?.en || "";
}
function locOf(e, lang) {
  if (!e.location) return "";
  if (typeof e.location === "string") return e.location;
  return e.location[lang] || e.location.en || "";
}
function pad(n) {
  return String(n).padStart(2, "0");
}
function parseYMD(s) {
  const [y, m, d] = String(s).split("-").map(Number);
  return { y, m, d };
}

const entries = [...(data.entries || [])].sort((a, b) =>
  a.date < b.date ? 1 : a.date > b.date ? -1 : a.name.localeCompare(b.name)
);

// fonts
function fontLinks(lang) {
  // Self-hosted Inter Tight only. CJK falls back to system faces; non-CJK pages never load CJK fonts.
  return "";
}

function assetPrefix(depth) {
  return "../".repeat(depth);
}

function pageUrl(path) {
  return SITE + path;
}
function seoHead(lang, path, title, description) {
  const url = pageUrl(path);
  const altPath = (id) => path.replace("/" + lang + "/", "/" + id + "/");
  const alternates = LANGS.map(
    (id) => `<link rel="alternate" hreflang="${id}" href="${pageUrl(altPath(id))}">`
  ).join("\n");
  return `<link rel="canonical" href="${url}">
${alternates}
<link rel="alternate" hreflang="x-default" href="${pageUrl(altPath("en"))}">
<link rel="alternate" type="text/calendar" href="${SITE}/calendar.ics" title="ICS">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Model Release Calendar">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">`;
}
function shell({ lang, depth, title, description, body, extraHead = "", path: pagePath = "" }) {
  const prefix = assetPrefix(depth);
  const seo = pagePath ? seoHead(lang, pagePath, title, description) + "\n" : "";
  return `<!DOCTYPE html>
<html lang="${esc(lang)}" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="color-scheme" content="light dark">
<link rel="icon" href="${prefix}favicon.svg" type="image/svg+xml">
${fontLinks(lang)}
<link rel="stylesheet" href="${prefix}assets/styles.css">
${seo}${extraHead}
</head>
<body>
${body}
</body>
</html>
`;
}

function langSwitcher(lang, depth, query = "", leaf = "") {
  const prefix = assetPrefix(depth);
  const q = query || "";
  const items = LANGS.map((id) => {
    const href = prefix + id + "/" + (leaf || "") + q;
    const cur = id === lang ? ' aria-current="true"' : "";
    return `<a href="${href}"${cur} lang="${id}" hreflang="${id}">${esc(AUTONYM[id])}</a>`;
  }).join("");
  return `<div class="lang-wrap" data-open="false">
  <button type="button" class="tool-btn" id="lang-btn" aria-expanded="false" aria-haspopup="true">${esc(t(lang, "language"))}: ${esc(AUTONYM[lang])}</button>
  <div class="lang-menu" role="menu">${items}</div>
</div>`;
}

function tools(lang, depth, query = "", leaf = "") {
  const prefix = assetPrefix(depth);
  return `<div class="tool-row">
  ${langSwitcher(lang, depth, query, leaf)}
  <button type="button" class="tool-btn" id="theme-btn">${esc(t(lang, "themeDark"))}</button>
</div>`;
}

function subscribeRow(lang, depth) {
  const prefix = assetPrefix(depth);
  const labs = [...new Set(entries.map((e) => e.lab))];
  const labOpts = [`<option value="">${esc(t(lang, "allLabsFeed"))}</option>`]
    .concat(labs.map((id) => `<option value="${esc(id)}">${esc(labName(lang, id))}</option>`))
    .join("");
  return `<div class="sub-row">
  <div class="subscribe">
    <a href="${prefix}calendar.ics?lang=${lang}">${esc(t(lang, "subscribeIcs"))}</a>
    <a href="${prefix}feed.xml">${esc(t(lang, "subscribeRss"))}</a>
    <a href="${prefix}feed.json">${esc(t(lang, "subscribeJson"))}</a>
  </div>
  <details class="subscribe-picker" id="subscribe-picker" data-origin="${esc(SITE)}" data-lang="${esc(lang)}">
    <summary>${esc(t(lang, "labFeed"))}</summary>
    <div class="picker-body">
      <label>
        <span class="visually-hidden">${esc(t(lang, "filterLab"))}</span>
        <select id="sub-lab" name="lab">${labOpts}</select>
      </label>
      <a id="sub-webcal" href="webcal://models.incidental.site/calendar.ics?lang=${esc(lang)}">${esc(t(lang, "subscribeWebcal"))}</a>
      <button type="button" class="text-btn" id="sub-copy-ics" data-copy="ics">${esc(t(lang, "copyIcs"))}</button>
      <a id="sub-rss" href="${esc(SITE)}/feed.xml?lang=${esc(lang)}">${esc(t(lang, "subscribeRss"))}</a>
      <button type="button" class="text-btn" id="sub-copy-rss" data-copy="rss">${esc(t(lang, "copyRss"))}</button>
    </div>
  </details>
  <time class="updated" id="updated-at" data-iso="${esc(data.updatedAt)}">${esc(t(lang, "updatedOn"))}: ${esc(data.updatedAt)}</time>
</div>`;
}

function chips(lang) {
  const labs = [...new Set(entries.map((e) => e.lab))];
  const labTabs = [`<button type="button" class="tab" data-filter="lab" data-value="all" aria-pressed="true">${esc(t(lang, "all"))}</button>`]
    .concat(labs.map((id) => `<button type="button" class="tab" data-filter="lab" data-value="${esc(id)}" aria-pressed="false">${esc(labName(lang, id))}</button>`))
    .join("");
  return `<div class="controls">
  <div class="tab-row"><span class="tab-label">${esc(t(lang, "filterLab"))}</span>
    <div class="tab-scroller" role="tablist" aria-label="${esc(t(lang, "filterLab"))}">${labTabs}</div>
  </div>
  <div class="tab-row"><span class="tab-label">${esc(t(lang, "filterType"))}</span>
    <div class="tab-scroller">
      <button type="button" class="tab" data-filter="type" data-value="all" aria-pressed="true">${esc(t(lang, "all"))}</button>
      <button type="button" class="tab" data-filter="type" data-value="model" aria-pressed="false">${esc(t(lang, "typeModel"))}</button>
      <button type="button" class="tab" data-filter="type" data-value="event" aria-pressed="false">${esc(t(lang, "typeEvent"))}</button>
      <button type="button" class="tab" data-filter="type" data-value="benchmark" aria-pressed="false">${esc(t(lang, "typeBenchmark"))}</button>
      <button type="button" class="tab" data-filter="type" data-value="weights" aria-pressed="false">${esc(t(lang, "typeWeights"))}</button>
      <button type="button" class="tab" data-filter="type" data-value="deprecation" aria-pressed="false">${esc(t(lang, "typeDeprecation"))}</button>
      <button type="button" class="tab" data-filter="type" data-value="keynote" aria-pressed="false">${esc(t(lang, "typeKeynote"))}</button>
      <button type="button" class="tab" data-filter="type" data-value="paper" aria-pressed="false">${esc(t(lang, "typePaper"))}</button>
      <button type="button" class="tab" data-filter="type" data-value="price" aria-pressed="false">${esc(t(lang, "typePrice"))}</button>
    </div>
  </div>
  <div class="tab-row"><span class="tab-label">${esc(t(lang, "filterStatus"))}</span>
    <div class="tab-scroller">
      <button type="button" class="tab" data-filter="status" data-value="all" aria-pressed="true">${esc(t(lang, "all"))}</button>
      <button type="button" class="tab" data-filter="status" data-value="released" aria-pressed="false">${esc(t(lang, "statusReleased"))}</button>
      <button type="button" class="tab" data-filter="status" data-value="upcoming" aria-pressed="false">${esc(t(lang, "statusUpcoming"))}</button>
      <button type="button" class="tab" data-filter="status" data-value="rumor" aria-pressed="false">${esc(t(lang, "statusRumor"))}</button>
    </div>
  </div>
  <div class="count-bar">
    <p class="count-line" id="count-line">${esc(t(lang, "entriesCount", { n: entries.length }))}</p>
    <div class="tab-scroller" aria-label="${esc(t(lang, "viewTimeline"))}">
      <button type="button" class="tab" data-filter="view" data-value="timeline" aria-pressed="true">${esc(t(lang, "viewTimeline"))}</button>
      <button type="button" class="tab" data-filter="view" data-value="month" aria-pressed="false">${esc(t(lang, "viewMonth"))}</button>
    </div>
  </div>
</div>`;
}


function toneClass(e, size) {
  if (e.status === "upcoming" && (size === "xl" || size === "lg")) return " is-dark";
  if (e.status === "upcoming" && size === "md") return " is-cream";
  if (size === "lg" && e.status === "released") return " is-cream";
  return "";
}

function assignSizes(items) {
  return items.map((e, i) => {
    if (items.length === 1) return { e, size: "lg" };
    if (i === 0) return { e, size: "lg" };
    if (i === 1) return { e, size: "md" };
    if (i % 7 === 0) return { e, size: "md" };
    return { e, size: "sm" };
  });
}

function cardHtml(e, lang, size = "sm") {
  const { y, m, d } = parseYMD(e.date);
  const mon = (locales[lang].months?.[m - 1] || m) + " " + y;
  const statusLabel =
    e.status === "released" ? t(lang, "statusReleased") : e.status === "upcoming" ? t(lang, "statusUpcoming") : t(lang, "statusRumor");
  const typeLabel = typeLabelOf(lang, e.type);
  const summary = size === "sm" ? "" : `<p>${esc(summaryOf(e, lang))}</p>`;
  const when = e.undated
    ? `<div class="when is-undated"><span class="mon">${esc(t(lang, "noOfficialDate"))}</span><span class="mon">${esc(t(lang, "announcedOn", { date: mon }))}</span></div>`
    : `<div class="when"><span class="num">${d}</span><span class="mon">${esc(mon)}</span></div>`;
  return `<article class="tile tile-${size}${toneClass(e, size)} card" data-id="${esc(e.id)}" data-type="${esc(e.type)}">
  <a class="card-link" href="./e/${esc(e.id)}.html" data-id="${esc(e.id)}"><span class="visually-hidden">${esc(e.name)}</span></a>
  <div class="tile-art">${markSvg(e.id, e.status)}</div>
  <div class="tile-body">
    ${when}
    <div class="meta"><span>${esc(labName(lang, e.lab))}</span><span>${esc(typeLabel)}</span><span class="badge badge-${esc(e.status)}">${esc(statusLabel)}</span></div>
    <h3>${esc(e.name)}</h3>
    ${summary}
  </div>
</article>`;
}

function featuredSort(a, b) {
  const au = a.undated ? 1 : 0;
  const bu = b.undated ? 1 : 0;
  if (au !== bu) return au - bu;
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  return a.name.localeCompare(b.name);
}

function pickFeatured() {
  const upcoming = entries.filter((e) => e.status === "upcoming").sort(featuredSort);
  const released = entries.filter((e) => e.status === "released").sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  const up = upcoming.slice(0, 4);
  const rel = released.slice(0, 4);
  const ids = new Set([...up, ...rel].map((e) => e.id));
  return { up, rel, ids };
}

function featuredHtml(lang) {
  const { up, rel } = pickFeatured();
  const upSizes = ["xl", "lg", "md", "half"];
  const relSizes = ["lg", "md", "half", "half"];
  const upTiles = up.map((e, i) => cardHtml(e, lang, upSizes[i] || "sm")).join("");
  const relTiles = rel.map((e, i) => cardHtml(e, lang, relSizes[i] || "sm")).join("");
  return `<section class="spotlight" id="spotlight-upcoming">
    <h2 class="section-kicker">${esc(t(lang, "featuredUpcoming"))}</h2>
    <div class="bento">${upTiles}</div>
  </section>
  <section class="spotlight" id="spotlight-released">
    <h2 class="section-kicker">${esc(t(lang, "featuredReleased"))}</h2>
    <div class="bento">${relTiles}</div>
  </section>`;
}

function statsHtml(lang) {
  const released = entries.filter((e) => e.status === "released").length;
  const upcoming = entries.filter((e) => e.status === "upcoming").length;
  const labs = new Set(entries.map((e) => e.lab)).size;
  const item = (id, n, label) => `<div class="stat" id="${id}" data-n="${n}"><b>${n}</b><span>${esc(label)}</span></div>`;
  const capReleased = t(lang, "statReleased", { n: released }).replace(String(released), "").trim();
  const capUpcoming = t(lang, "statUpcoming", { n: upcoming }).replace(String(upcoming), "").trim();
  const capLabs = t(lang, "statLabs", { n: labs }).replace(String(labs), "").trim();
  const capAll = t(lang, "entriesCount", { n: entries.length }).replace(String(entries.length), "").trim();
  return `<section class="stats" id="stats" aria-label="${esc(t(lang, "entriesCount", { n: entries.length }))}">
    <div class="wrap stats-row">
      ${item("stat-entries", entries.length, capAll || t(lang, "entriesCount", { n: entries.length }))}
      ${item("stat-released", released, capReleased)}
      ${item("stat-upcoming", upcoming, capUpcoming)}
      ${item("stat-labs", labs, capLabs)}
    </div>
  </section>`;
}

function groupMonthsCentered(rest, today) {
  const map = new Map();
  for (const e of rest) {
    const { y, m } = parseYMD(e.date);
    const key = y + "-" + pad(m);
    if (!map.has(key)) map.set(key, { key, y, m, items: [] });
    map.get(key).items.push(e);
  }
  const thisKey = String(today).slice(0, 7);
  const future = [];
  const past = [];
  for (const g of map.values()) {
    if (g.key >= thisKey) future.push(g);
    else past.push(g);
  }
  future.sort((a, b) => (a.key < b.key ? -1 : 1));
  past.sort((a, b) => (a.key < b.key ? 1 : -1));
  const asc = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.name.localeCompare(b.name));
  const desc = (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.name.localeCompare(b.name));
  for (const g of future) g.items.sort(asc);
  for (const g of past) g.items.sort(desc);
  return { future, past };
}

function monthGroupHtml(g, lang, months) {
  const tiles = assignSizes(g.items).map(({ e, size }) => cardHtml(e, lang, size)).join("");
  return `<section class="month-group" aria-labelledby="m-${g.key}">
        <h2 class="month-heading" id="m-${g.key}"><span class="month-num">${pad(g.m)}</span><span class="month-name">${esc(months[g.m - 1] || g.m)}</span><span class="month-year">${g.y}</span></h2>
        <div class="bento">${tiles}</div>
      </section>`;
}

function timelineHtml(lang) {
  const months = locales[lang].months || [];
  const { ids } = pickFeatured();
  const rest = entries.filter((e) => !ids.has(e.id));
  const { future, past } = groupMonthsCentered(rest, todayYMD());
  const featured = featuredHtml(lang);
  const allHead = future.length || past.length ? `<h2 class="section-kicker" id="full-cal">${esc(t(lang, "allReleases"))}</h2>` : "";
  const body = future.map((g) => monthGroupHtml(g, lang, months)).join("");
  const earlier = past.length
    ? `<h2 class="section-kicker" id="earlier-cal">${esc(t(lang, "earlierReleases"))}</h2>` + past.map((g) => monthGroupHtml(g, lang, months)).join("")
    : "";
  return featured + allHead + body + earlier;
}

function footer(lang) {
  return `<footer class="site-footer">
  <div class="wrap">
    <p>${esc(t(lang, "footerAbout"))}</p>
    <p>${esc(t(lang, "footerDisclaimer"))}</p>
    <p>${esc(t(lang, "footerUpdate"))}</p>
    <p>${esc(t(lang, "footerSources"))}</p>
    <p class="site-nav">
      <a href="/${lang}/compare/">${esc(t(lang, "navCompare"))}</a>
       · <a href="/${lang}/rumors/">${esc(t(lang, "navRumors"))}</a>
       · <a href="/${lang}/review/${esc(String(todayYMD()).slice(0, 4))}/">${esc(t(lang, "navReview", { year: String(todayYMD()).slice(0, 4) }))}</a>
       · <a href="/${lang}/embed/">${esc(t(lang, "navEmbed"))}</a>
       · <a href="https://usage.incidental.site/">${esc(t(lang, "linkUsage"))}</a>
       · <a href="https://apiprice.incidental.site/">${esc(t(lang, "linkApiPrice"))}</a>
    </p>
    <p>${esc(t(lang, "byline"))} · ${esc(t(lang, "owner"))}</p>
  </div>
</footer>`;
}

function modalChrome(lang) {
  return `<div class="mask" id="mask"></div>
<div class="dialog" id="dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title" aria-hidden="true">
  <div class="dialog-bar">
    <span class="eyebrow">${esc(t(lang, "siteTitle"))}</span>
    <button type="button" class="dialog-close" id="dialog-close" aria-label="${esc(t(lang, "close"))}">×</button>
  </div>
  <h2 id="dialog-title"></h2>
  <div id="dialog-body"></div>
</div>`;
}


const ymdToday = todayYMD;
function pickLatestRelease(list) {
  return [...(list || [])]
    .filter((e) => e && e.status === "released" && e.type === "model" && e.date && !e.undated)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.name.localeCompare(b.name)))[0] || null;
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
function pickHappeningNow(list, today) {
  return [...(list || [])].filter((e) => isInProgress(e, today)).sort(byStartDate)[0] || null;
}
function pickNextConference(list, today) {
  return [...(list || [])]
    .filter((e) => e && e.type === "event" && isNotYetStarted(e, today))
    .sort(byStartDate)[0] || null;
}
function pickNextUp(list, today) {
  return [...(list || [])]
    .filter((e) => e && e.type === "model" && e.status === "upcoming" && e.date && !e.undated && e.date >= today)
    .sort(byStartDate)[0] || null;
}
function formatLongDate(lang, dateStr) {
  const { y, m, d } = parseYMD(dateStr);
  const mon = locales[lang].months?.[m - 1] || m;
  return mon + " " + pad(d) + ", " + y;
}
function happeningNowHtml(lang, e) {
  if (!e) return "";
  return `<div class="hero-now" id="hero-now">
    <a class="card-link" href="./e/${esc(e.id)}.html" data-id="${esc(e.id)}"><span class="visually-hidden">${esc(t(lang, "happeningNow") + ": " + e.name)}</span></a>
    <p class="hero-now-kicker">${esc(t(lang, "happeningNow"))}</p>
    <p class="hero-now-name">${esc(e.name)}</p>
  </div>`;
}
function nextUpHtml(lang, e, today) {
  if (!e) return "";
  return `<div class="next-up" id="next-up">
    <a class="card-link" href="./e/${esc(e.id)}.html" data-id="${esc(e.id)}"><span class="visually-hidden">${esc(t(lang, "nextUp") + ": " + e.name)}</span></a>
    <p class="next-up-kicker">${esc(t(lang, "nextUp"))}</p>
    <p class="next-up-name">${esc(e.name)}</p>
    <span class="next-up-count" id="next-up-count">${esc(formatLongDate(lang, e.date))}</span>
  </div>`;
}
function latestTileHtml(lang, e) {
  if (!e) return "";
  return `<a class="card-link" href="./e/${esc(e.id)}.html" data-id="${esc(e.id)}"><span class="visually-hidden">${esc(t(lang, "latestRelease") + ": " + e.name)}</span></a>
    <p class="hv-kicker">${esc(t(lang, "latestRelease"))}</p>
    <p class="hv-wordmark">${esc(labName(lang, e.lab))}</p>
    <p class="hv-model">${esc(e.name)}</p>
    <p class="hv-when">${esc(formatLongDate(lang, e.date))}</p>`;
}
function conferenceTileHtml(lang, e, today) {
  if (!e) return "";
  const when = formatLongDate(lang, e.date);
  return `<a class="card-link" href="./e/${esc(e.id)}.html" data-id="${esc(e.id)}"><span class="visually-hidden">${esc(t(lang, "nextConference") + ": " + e.name)}</span></a>
    <p class="hv-kicker">${esc(t(lang, "nextConference"))}</p>
    <p class="hv-conf-name">${esc(e.name)}</p>
    <p class="hv-when">${esc(when)}</p>`;
}


const APIPRICE_LANG = { "zh-Hans": "zh-CN", "zh-Hant": "zh-TW", en: "en", ja: "ja", ko: "ko", es: "es", fr: "fr", de: "de" };
const APIPRICE_PROVIDERS = new Set(["openai", "anthropic", "google", "xai", "mistral", "deepseek", "qwen", "moonshot", "zhipu"]);
function siblingTrackerLang(lang) {
  return APIPRICE_LANG[lang] || "en";
}
function usageHref(lang) {
  return "https://usage.incidental.site/?lang=" + siblingTrackerLang(lang);
}
function apipriceHref(lang, lab) {
  const l = siblingTrackerLang(lang);
  if (lab && APIPRICE_PROVIDERS.has(lab)) return "https://apiprice.incidental.site/" + l + "/providers/" + lab + "/";
  return "https://apiprice.incidental.site/" + l + "/";
}

function subpageChrome(lang, leaf) {
  return `<a class="skip" href="#content">${esc(t(lang, "skipToContent"))}</a>
<header class="mast"><div class="wrap topbar">
  <a class="back-link" href="/${lang}/">${esc(t(lang, "backToCalendar"))}</a>
  ${tools(lang, 2, "", leaf)}
</div></header>`;
}


function rumorCardHtml(e, lang) {
  const { y, m, d } = parseYMD(e.date);
  const when = (locales[lang].months?.[m - 1] || m) + " " + pad(d) + ", " + y;
  const src = e.source?.url
    ? `<p class="rumor-source"><a href="${esc(e.source.url)}" target="_blank" rel="noopener noreferrer">${esc(e.source.title || e.source.url)}</a></p>`
    : "";
  return `<article class="rumor-card" data-type="${esc(e.type || "model")}" data-status="rumor">
    <p class="meta"><span>${esc(labName(lang, e.lab))}</span><span>${esc(typeLabelOf(lang, e.type))}</span><time datetime="${esc(e.date)}">${esc(when)}</time></p>
    <h2><a href="/${lang}/e/${esc(e.id)}">${esc(e.name)}</a></h2>
    <p class="lead">${esc(summaryOf(e, lang))}</p>
    <p class="note">${esc(t(lang, "rumorNote"))}</p>
    ${src}
  </article>`;
}


function reviewYears(list = entries) {
  const ys = new Set();
  for (const e of list || []) {
    if (e?.date && /^\d{4}/.test(e.date)) ys.add(e.date.slice(0, 4));
    if (e?.endDate && /^\d{4}/.test(e.endDate)) ys.add(e.endDate.slice(0, 4));
  }
  return [...ys].sort();
}

function entriesInYear(list, year) {
  const y0 = year + "-01-01";
  const y1 = year + "-12-31";
  return (list || []).filter((e) => {
    if (e?.date && e.date >= y0 && e.date <= y1) return true;
    if (e?.endDate && e.date && e.date <= y1 && e.endDate >= y0) return true;
    return false;
  });
}

function formatReviewDate(lang, dateStr) {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return "";
  const { y, m, d } = parseYMD(dateStr);
  return (locales[lang].months?.[m - 1] || m) + " " + pad(d) + ", " + y;
}

function reviewListHtml(lang, year, list) {
  const items = entriesInYear(list, year).slice().sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return a.name.localeCompare(b.name);
  });
  const byType = {};
  const byLab = {};
  for (const e of items) {
    byType[e.type || "model"] = (byType[e.type || "model"] || 0) + 1;
    byLab[e.lab] = (byLab[e.lab] || 0) + 1;
  }
  const typeRows = Object.entries(byType)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([typ, n]) => `<div class="review-stat"><b>${esc(String(n))}</b><span>${esc(typeLabelOf(lang, typ))}</span></div>`)
    .join("");
  const labRows = Object.entries(byLab)
    .sort((a, b) => b[1] - a[1] || labName(lang, a[0]).localeCompare(labName(lang, b[0])))
    .map(([lab, n]) => `<div class="review-stat"><b>${esc(String(n))}</b><span>${esc(labName(lang, lab))}</span></div>`)
    .join("");
  const groups = [];
  for (const typ of ENTRY_TYPES) {
    const rows = items.filter((e) => (e.type || "model") === typ);
    if (!rows.length) continue;
    const lis = rows
      .map((e) => {
        const src = e.source?.url
          ? `<a href="${esc(e.source.url)}" target="_blank" rel="noopener noreferrer">${esc(e.source.title || t(lang, "officialSource"))}</a>`
          : "";
        return `<li data-type="${esc(e.type || "model")}"><a href="/${lang}/e/${esc(e.id)}">${esc(e.name)}</a> · <time datetime="${esc(e.date || "")}">${esc(formatReviewDate(lang, e.date))}</time>${src ? " · " + src : ""}</li>`;
      })
      .join("");
    groups.push(`<section class="review-group"><h3>${esc(typeLabelOf(lang, typ))}</h3><ul class="review-entries">${lis}</ul></section>`);
  }
  return `<p class="review-total">${esc(t(lang, "entriesCount", { n: items.length }))}</p>
    <h2>${esc(t(lang, "reviewByType"))}</h2>
    <div class="review-stats">${typeRows}</div>
    <h2>${esc(t(lang, "reviewByLab"))}</h2>
    <div class="review-stats">${labRows}</div>
    <h2>${esc(t(lang, "reviewEntries"))}</h2>
    ${groups.join("")}`;
}

function reviewPage(lang, year) {
  const years = reviewYears();
  const yearLinks = years
    .map((y) => {
      const cur = y === year ? " aria-current=\"page\"" : "";
      return `<a href="/${lang}/review/${esc(y)}/"${cur}>${esc(t(lang, "navReview", { year: y }))}</a>`;
    })
    .join(" · ");
  const body = `${subpageChrome(lang, "review/" + year + "/")}
<main id="content" class="entry-page" data-page="review" data-year="${esc(year)}">
  <div class="wrap">
    <h1>${esc(t(lang, "navReview", { year }))}</h1>
    <p class="lead">${esc(t(lang, "reviewBlurb", { year }))}</p>
    ${yearLinks ? `<nav class="review-years">${yearLinks}</nav>` : ""}
    <div id="review-root">${reviewListHtml(lang, year, entries)}</div>
  </div>
</main>
${footer(lang)}
<script>window.__LANG__=${JSON.stringify(lang)};window.__STRINGS__=${JSON.stringify(locales[lang])};window.__DATA__=${JSON.stringify({ updatedAt: data.updatedAt, entries })};</script>
<script src="../../../assets/app.js" defer></script>`;
  return shell({
    lang,
    depth: 3,
    title: t(lang, "navReview", { year }) + " · " + t(lang, "siteTitle"),
    description: t(lang, "reviewBlurb", { year }),
    body,
    path: "/" + lang + "/review/" + year + "/",
  });
}


function embedSnippet(lang) {
  return `<iframe src="${SITE}/embed/next?lang=${esc(lang)}" title="${esc(t(lang, "embedTitle"))}" width="320" height="180" loading="lazy" referrerpolicy="no-referrer-when-downgrade" style="border:0;width:100%;max-width:320px;height:180px;"></iframe>`;
}

function embedPage(lang) {
  const snippet = embedSnippet(lang);
  const body = `${subpageChrome(lang, "embed/")}
<main id="content" class="entry-page" data-page="embed">
  <div class="wrap">
    <h1>${esc(t(lang, "embedTitle"))}</h1>
    <p class="lead">${esc(t(lang, "embedBlurb"))}</p>
    <h2>${esc(t(lang, "embedPreview"))}</h2>
    <div class="embed-preview">${snippet}</div>
    <h2>${esc(t(lang, "embedSnippet"))}</h2>
    <textarea id="embed-snippet" class="embed-snippet" readonly rows="6">${esc(snippet)}</textarea>
    <p><button type="button" class="text-btn" id="embed-copy">${esc(t(lang, "embedSnippet"))}</button></p>
  </div>
</main>
${footer(lang)}
<script>window.__LANG__=${JSON.stringify(lang)};window.__STRINGS__=${JSON.stringify(locales[lang])};</script>
<script src="../../assets/app.js" defer></script>`;
  return shell({
    lang,
    depth: 2,
    title: t(lang, "embedTitle") + " · " + t(lang, "siteTitle"),
    description: t(lang, "embedBlurb"),
    body,
    path: "/" + lang + "/embed/",
  });
}

function rumorsPage(lang) {
  const list = entries
    .filter((e) => e && e.status === "rumor")
    .slice()
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.name.localeCompare(b.name)));
  const bodyList = list.length
    ? `<div class="rumor-list">${list.map((e) => rumorCardHtml(e, lang)).join("")}</div>`
    : `<p class="compare-empty">${esc(t(lang, "rumorsEmpty"))}</p>`;
  const body = `${subpageChrome(lang, "rumors/")}
<main id="content" class="entry-page" data-page="rumors">
  <div class="wrap">
    <h1>${esc(t(lang, "rumorsTitle"))}</h1>
    <p class="lead">${esc(t(lang, "rumorsBlurb"))}</p>
    ${bodyList}
  </div>
</main>
${footer(lang)}
<script>window.__LANG__=${JSON.stringify(lang)};window.__STRINGS__=${JSON.stringify(locales[lang])};</script>
<script src="../../assets/app.js" defer></script>`;
  return shell({
    lang,
    depth: 2,
    title: t(lang, "rumorsTitle") + " · " + t(lang, "siteTitle"),
    description: t(lang, "rumorsBlurb"),
    body,
    path: "/" + lang + "/rumors/",
  });
}

function comparePage(lang) {
  const models = entries
    .filter((e) => e && e.type === "model")
    .slice()
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.name.localeCompare(b.name)));
  const opts = models
    .map(
      (e) =>
        `<label class="compare-opt"><input type="checkbox" name="ids" value="${esc(e.id)}"> <span>${esc(e.name)}</span> <span class="compare-lab">${esc(labName(lang, e.lab))}</span></label>`
    )
    .join("");
  const body = `${subpageChrome(lang, "compare/")}
<main id="content" class="entry-page" data-page="compare">
  <div class="wrap">
    <h1>${esc(t(lang, "compareTitle"))}</h1>
    <p class="lead">${esc(t(lang, "compareBlurb"))}</p>
    <form id="compare-form" class="compare-form">
      <p class="compare-select-label">${esc(t(lang, "compareSelect"))}</p>
      <div class="compare-opts">${opts}</div>
      <p class="compare-actions"><button type="button" class="text-btn" id="compare-share">${esc(t(lang, "compareShare"))}</button></p>
    </form>
    <div id="compare-table"></div>
  </div>
</main>
${footer(lang)}
${modalChrome(lang)}
<script>window.__LANG__=${JSON.stringify(lang)};window.__STRINGS__=${JSON.stringify(locales[lang])};window.__DATA__=${JSON.stringify({ updatedAt: data.updatedAt, entries })};</script>
<script src="../../assets/app.js" defer></script>`;
  return shell({
    lang,
    depth: 2,
    title: t(lang, "compareTitle") + " · " + t(lang, "siteTitle"),
    description: t(lang, "compareBlurb"),
    body,
    path: "/" + lang + "/compare/",
  });
}

function indexPage(lang) {
  const now = new Date();
  const today = ymdToday();
  const my = pad(now.getMonth() + 1) + " / " + now.getFullYear();
  const happening = pickHappeningNow(entries, today);
  const next = pickNextUp(entries, today);
  const latest = pickLatestRelease(entries);
  const conference = pickNextConference(entries, today);
  const body = `<a class="skip" href="#content">${esc(t(lang, "skipToContent"))}</a>
<header class="mast">
  <div class="wrap topbar">
    <a class="wordmark" href="./">${esc(t(lang, "byline"))}</a>
    ${tools(lang, 1)}
  </div>
  <div class="wrap hero">
    <div class="hero-copy">
      ${happeningNowHtml(lang, happening)}
      ${nextUpHtml(lang, next, today)}
      <p class="eyebrow">${esc(t(lang, "byline"))} · ${esc(t(lang, "owner"))}</p>
      <a class="brand" href="./"><h1 class="site-title">${esc(t(lang, "siteTitle"))}</h1></a>
      <p class="tagline">${esc(t(lang, "siteTagline"))}</p>
      ${subscribeRow(lang, 1)}
    </div>
    ${heroVisualHtml(now.getDate(), my, { latestHtml: latestTileHtml(lang, latest), conferenceHtml: conferenceTileHtml(lang, conference, today) })}
  </div>
</header>
${statsHtml(lang)}
<main id="content">
  <div class="wrap">${chips(lang)}</div>
  <div class="wrap">
    <h2 class="visually-hidden">${esc(t(lang, "calendarHeading"))}</h2>
    <div id="timeline">${timelineHtml(lang)}</div>
    <div id="month-view" hidden></div>
  </div>
</main>
${footer(lang)}
${modalChrome(lang)}
<script>window.__LANG__=${JSON.stringify(lang)};window.__STRINGS__=${JSON.stringify(locales[lang])};window.__DATA__=${JSON.stringify({ updatedAt: data.updatedAt, entries })};</script>
<script src="../assets/app.js" defer></script>`;
  return shell({
    lang,
    depth: 1,
    title: t(lang, "siteTitle") + " · " + t(lang, "byline"),
    description: t(lang, "metaDescription"),
    body,
    path: "/" + lang + "/",
  });
}

function entryPage(e, lang) {
  const { y, m, d } = parseYMD(e.date);
  const mon = (locales[lang].months?.[m - 1] || m) + " " + y;
  const statusLabel =
    e.status === "released" ? t(lang, "statusReleased") : e.status === "upcoming" ? t(lang, "statusUpcoming") : t(lang, "statusRumor");
  const typeLabel = typeLabelOf(lang, e.type);
  const loc = locOf(e, lang);
  let reviews = "";
  if (e.type === "model") {
    if (e.reviews?.length) {
      reviews =
        `<dt>${esc(t(lang, "reviews"))}</dt><dd>` +
        e.reviews.map((r) => `<a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${esc(r.title)}</a>`).join("<br>") +
        "</dd>";
    } else if (e.status === "released") {
      reviews = `<dt>${esc(t(lang, "reviews"))}</dt><dd>${esc(t(lang, "reviewPending"))}</dd>`;
    }
  }
  let note = "";
  if (e.status === "rumor") note = `<p class="note">${esc(t(lang, "rumorNote"))}</p>`;
  else if (e.status === "upcoming") note = `<p class="note upcoming">${esc(t(lang, "upcomingNote"))}</p>`;
  const body = `<a class="skip" href="#content">${esc(t(lang, "skipToContent"))}</a>
<header class="mast"><div class="wrap topbar">
  <a class="back-link" href="../">${esc(t(lang, "backToCalendar"))}</a>
  ${tools(lang, 2)}
</div></header>
<main id="content" class="entry-page"><div class="wrap">
  <div class="entry-hero">
    <div class="entry-art">${markSvg(e.id, e.status)}</div>
    <div>
      <p class="entry-hero-date">${pad(d)}</p>
      <p class="eyebrow">${esc(mon)} · ${esc(labName(lang, e.lab))}</p>
      <h1>${esc(e.name)}</h1>
      <div class="meta"><span>${esc(typeLabel)}</span><span class="badge badge-${esc(e.status)}">${esc(statusLabel)}</span></div>
    </div>
  </div>
  <p class="lead">${esc(summaryOf(e, lang))}</p>
  ${note}
  <dl class="kv">
    <dt>${esc(e.date)}${e.endDate ? " – " + esc(e.endDate) : ""}</dt>
    ${loc ? `<dt>${esc(t(lang, "location"))}</dt><dd>${esc(loc)}</dd>` : ""}
    <dt>${esc(t(lang, "officialSource"))}</dt>
    <dd><a href="${esc(e.source.url)}" target="_blank" rel="noopener noreferrer">${esc(e.source.title)}</a></dd>
    ${reviews}
  </dl>
</div></main>
${footer(lang)}`;
  return shell({
    lang,
    depth: 2,
    title: e.name + " · " + t(lang, "siteTitle"),
    description: summaryOf(e, lang),
    body,
    path: "/" + lang + "/e/" + e.id + ".html",
  });
}

// ICS / RSS / JSON feed builders imported from src/feeds.mjs

// build
rmrf(publicDir);
mkdir(path.join(publicDir, "assets"));
mkdir(path.join(publicDir, "calendars"));
mkdir(path.join(publicDir, "calendar"));
mkdir(path.join(publicDir, "feed"));
mkdir(path.join(publicDir, "feeds"));
mkdir(path.join(publicDir, "data"));
fs.copyFileSync(path.join(root, "src/styles.css"), path.join(publicDir, "assets/styles.css"));
fs.copyFileSync(path.join(root, "src/app.js"), path.join(publicDir, "assets/app.js"));
const fontSrc = path.join(root, "src/fonts");
const fontDst = path.join(publicDir, "fonts");
mkdir(fontDst);
for (const f of fs.readdirSync(fontSrc)) {
  if (f.endsWith(".woff2")) fs.copyFileSync(path.join(fontSrc, f), path.join(fontDst, f));
}
write(path.join(publicDir, "data/releases.json"), JSON.stringify(data, null, 2));
write(path.join(publicDir, "robots.txt"), `User-agent: GPTBot
Disallow: /

User-agent: CCBot
Disallow: /

User-agent: ClaudeBot
Disallow: /

User-agent: anthropic-ai
Disallow: /

User-agent: Bytespider
Disallow: /

User-agent: Google-Extended
Disallow: /

User-agent: Applebot-Extended
Disallow: /

User-agent: Googlebot
Allow: /

User-agent: Bingbot
Allow: /

User-agent: *
Allow: /
Disallow: /api/
Disallow: /data/
Disallow: /feed.json

Sitemap: https://models.incidental.site/sitemap.xml
`);

write(path.join(root, "data/releases.json"), JSON.stringify(data, null, 2));

write(
  path.join(publicDir, "favicon.svg"),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect fill="#171614" width="32" height="32" rx="8"/><circle cx="16" cy="16" r="10" fill="#efe8df"/><circle cx="16" cy="16" r="3" fill="#e10600"/></svg>`
);

for (const lang of LANGS) {
  write(path.join(publicDir, lang, "index.html"), indexPage(lang));
  write(path.join(publicDir, lang, "compare", "index.html"), comparePage(lang));
  write(path.join(publicDir, lang, "rumors", "index.html"), rumorsPage(lang));
  write(path.join(publicDir, lang, "embed", "index.html"), embedPage(lang));
  const years = reviewYears();
  for (const year of years) {
    write(path.join(publicDir, lang, "review", year, "index.html"), reviewPage(lang, year));
  }
  const currentYear = String(todayYMD()).slice(0, 4);
  const latestYear = years.includes(currentYear) ? currentYear : (years.filter((y) => y <= currentYear).slice(-1)[0] || years.slice(-1)[0] || currentYear);
  write(
    path.join(publicDir, lang, "review", "index.html"),
    `<!DOCTYPE html><html lang="${lang}"><head><meta charset="utf-8"><meta http-equiv="refresh" content="0; url=./${latestYear}/"><link rel="canonical" href="${SITE}/${lang}/review/${latestYear}/"><title>${esc(t(lang, "navReview", { year: latestYear }))}</title></head><body><p><a href="./${latestYear}/">${esc(t(lang, "navReview", { year: latestYear }))}</a></p></body></html>`
  );
  for (const e of entries) {
    write(path.join(publicDir, lang, "e", e.id + ".html"), entryPage(e, lang));
  }
}

write(
  path.join(publicDir, "index.html"),
  `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Model Release Calendar</title>
<script>
(function(){
  var langs=${JSON.stringify(LANGS)};
  var map=[["zh-hant","zh-Hant"],["zh-tw","zh-Hant"],["zh-hk","zh-Hant"],["zh-mo","zh-Hant"],["zh","zh-Hans"],["ja","ja"],["ko","ko"],["es","es"],["fr","fr"],["de","de"],["pt","pt"],["ru","ru"],["en","en"]];
  try{var s=localStorage.getItem("mr_lang"); if(s&&langs.indexOf(s)>=0){location.replace("./"+s+"/");return;}}catch(e){}
  var al=(navigator.language||"en").toLowerCase();
  var pick="en";
  for(var i=0;i<map.length;i++){if(al.indexOf(map[i][0])===0){pick=map[i][1];break;}}
  location.replace("./"+pick+"/");
})();
</script>
<link rel="canonical" href="https://models.incidental.site/en/">
<meta http-equiv="refresh" content="0; url=./en/">
</head><body>
<p><a href="./en/">Model Release Calendar</a> · <a href="./zh-Hans/">简体中文</a> · <a href="./zh-Hant/">繁體中文</a></p>
</body></html>`
);

write(
  path.join(publicDir, "404.html"),
  shell({
    lang: "en",
    depth: 0,
    title: "Not found · Model Release Calendar",
    description: "Not found",
    body: `<main class="not-found"><div class="wrap"><p class="entry-hero-date">404</p><h1>Not found</h1><p><a class="back-link" href="/en/">Back to the calendar</a></p></div></main>`,
  })
);

write(path.join(publicDir, "calendar.ics"), buildIcs({ ...data, entries }, CAL_NAMES.en, { lang: "en" }));
for (const lang of LANGS) {
  write(path.join(publicDir, lang, "calendar.ics"), buildIcs({ ...data, entries }, CAL_NAMES[lang], { lang }));
}
const byLab = {};
for (const e of entries) {
  (byLab[e.lab] ||= []).push(e);
}
for (const [lab, list] of Object.entries(byLab)) {
  write(path.join(publicDir, "calendars", lab + ".ics"), buildIcs({ ...data, entries: list }, CAL_NAMES.en + " — " + lab, { lang: "en" }));
  write(path.join(publicDir, "calendar", lab + ".ics"), buildIcs({ ...data, entries: list }, CAL_NAMES.en + " — " + lab, { lang: "en" }));
}
write(path.join(publicDir, "embed", "next.html"), buildEmbedHtml({ ...data, entries }, { lang: "en", today: todayYMD() }));
write(path.join(publicDir, "feed.xml"), buildRss({ ...data, entries }, SITE, { lang: "en" }));
write(path.join(publicDir, "feed.json"), buildJsonFeed({ ...data, entries }, SITE));
for (const [lab, list] of Object.entries(byLab)) {
  const rss = buildRss({ ...data, entries: list }, SITE, { lang: "en", lab });
  write(path.join(publicDir, "feed", lab + ".xml"), rss);
  write(path.join(publicDir, "feeds", lab + ".xml"), rss);
}

const sitemapUrls = [SITE + "/"];
for (const lang of LANGS) {
  sitemapUrls.push(SITE + "/" + lang + "/");
  sitemapUrls.push(SITE + "/" + lang + "/compare/");
  sitemapUrls.push(SITE + "/" + lang + "/rumors/");
  sitemapUrls.push(SITE + "/" + lang + "/embed/");
  sitemapUrls.push(SITE + "/" + lang + "/review/");
  for (const year of reviewYears()) sitemapUrls.push(SITE + "/" + lang + "/review/" + year + "/");
  for (const e of entries) sitemapUrls.push(SITE + "/" + lang + "/e/" + e.id + ".html");
}
write(
  path.join(publicDir, "sitemap.xml"),
  '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    sitemapUrls.map((u) => "  <url><loc>" + esc(u) + "</loc></url>").join("\n") +
    "\n</urlset>\n"
);

console.log("built", entries.length, "entries,", LANGS.length, "languages, out=", publicDir);
