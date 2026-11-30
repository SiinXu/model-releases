import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const publicDir = path.join(root, "public");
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
  const ibm =
    '<link rel="preconnect" href="https://fonts.googleapis.com">\n' +
    '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n' +
    '<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:ital,wght@0,400;0,500;0,600;0,700;1,400&display=swap" rel="stylesheet">';
  const cjk = {
    "zh-Hans": "Noto+Sans+SC:wght@400;600;700",
    "zh-Hant": "Noto+Sans+TC:wght@400;600;700",
    ja: "Noto+Sans+JP:wght@400;600;700",
    ko: "Noto+Sans+KR:wght@400;600;700",
  };
  if (cjk[lang]) {
    return ibm + '\n<link href="https://fonts.googleapis.com/css2?family=' + cjk[lang] + '&display=swap" rel="stylesheet">';
  }
  return ibm;
}

function assetPrefix(depth) {
  return "../".repeat(depth);
}

function shell({ lang, depth, title, description, body, extraHead = "" }) {
  const prefix = assetPrefix(depth);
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
${extraHead}
</head>
<body>
${body}
</body>
</html>
`;
}

function langSwitcher(lang, depth, query = "") {
  const prefix = assetPrefix(depth);
  const q = query || "";
  const items = LANGS.map((id) => {
    const href = prefix + id + "/" + q;
    const cur = id === lang ? ' aria-current="true"' : "";
    return `<a href="${href}"${cur} lang="${id}" hreflang="${id}">${esc(AUTONYM[id])}</a>`;
  }).join("");
  return `<div class="lang-wrap" data-open="false">
  <button type="button" class="tool-btn" id="lang-btn" aria-expanded="false" aria-haspopup="true">${esc(t(lang, "language"))}: ${esc(AUTONYM[lang])}</button>
  <div class="lang-menu" role="menu">${items}</div>
</div>`;
}

function tools(lang, depth) {
  const prefix = assetPrefix(depth);
  return `<div class="tool-row">
  ${langSwitcher(lang, depth)}
  <button type="button" class="tool-btn" id="theme-btn">${esc(t(lang, "themeDark"))}</button>
</div>`;
}

function subscribeRow(lang, depth) {
  const prefix = assetPrefix(depth);
  return `<div class="sub-row">
  <div class="subscribe">
    <a href="${prefix}calendar.ics">${esc(t(lang, "subscribeIcs"))}</a>
    <a href="${prefix}feed.xml">${esc(t(lang, "subscribeRss"))}</a>
    <a href="${prefix}feed.json">${esc(t(lang, "subscribeJson"))}</a>
  </div>
  <time class="updated" id="updated-at" data-iso="${esc(data.updatedAt)}">${esc(t(lang, "updatedOn"))}: ${esc(data.updatedAt)}</time>
</div>`;
}

function chips(lang) {
  const labs = [...new Set(entries.map((e) => e.lab))];
  const labChips = [`<button type="button" class="chip" data-filter="lab" data-value="all" aria-pressed="true">${esc(t(lang, "all"))}</button>`]
    .concat(labs.map((id) => `<button type="button" class="chip" data-filter="lab" data-value="${esc(id)}" aria-pressed="false">${esc(labName(lang, id))}</button>`))
    .join("");
  return `<div class="controls">
  <div class="control-row"><span class="control-label">${esc(t(lang, "filterLab"))}</span>${labChips}</div>
  <div class="control-row"><span class="control-label">${esc(t(lang, "filterType"))}</span>
    <button type="button" class="chip" data-filter="type" data-value="all" aria-pressed="true">${esc(t(lang, "all"))}</button>
    <button type="button" class="chip" data-filter="type" data-value="model" aria-pressed="false">${esc(t(lang, "typeModel"))}</button>
    <button type="button" class="chip" data-filter="type" data-value="event" aria-pressed="false">${esc(t(lang, "typeEvent"))}</button>
    <span class="view-toggle">
      <button type="button" class="chip" data-filter="view" data-value="timeline" aria-pressed="true">${esc(t(lang, "viewTimeline"))}</button>
      <button type="button" class="chip" data-filter="view" data-value="month" aria-pressed="false">${esc(t(lang, "viewMonth"))}</button>
    </span>
  </div>
  <div class="control-row"><span class="control-label">${esc(t(lang, "filterStatus"))}</span>
    <button type="button" class="chip" data-filter="status" data-value="all" aria-pressed="true">${esc(t(lang, "all"))}</button>
    <button type="button" class="chip" data-filter="status" data-value="released" aria-pressed="false">${esc(t(lang, "statusReleased"))}</button>
    <button type="button" class="chip" data-filter="status" data-value="upcoming" aria-pressed="false">${esc(t(lang, "statusUpcoming"))}</button>
    <button type="button" class="chip" data-filter="status" data-value="rumor" aria-pressed="false">${esc(t(lang, "statusRumor"))}</button>
  </div>
  <p class="count-line" id="count-line">${esc(t(lang, "entriesCount", { n: entries.length }))}</p>
</div>`;
}

function cardHtml(e, lang) {
  const { y, m, d } = parseYMD(e.date);
  const mon = (locales[lang].months?.[m - 1] || m) + " " + y;
  const statusLabel =
    e.status === "released" ? t(lang, "statusReleased") : e.status === "upcoming" ? t(lang, "statusUpcoming") : t(lang, "statusRumor");
  const typeLabel = e.type === "event" ? t(lang, "typeEvent") : t(lang, "typeModel");
  return `<article class="card" data-id="${esc(e.id)}">
  <a class="card-link" href="./e/${esc(e.id)}.html" data-id="${esc(e.id)}"><span class="visually-hidden">${esc(e.name)}</span></a>
  <div class="card-body">
    <div class="when"><span class="num">${d}</span><span class="mon">${esc(mon)}</span></div>
    <div class="card-main">
      <div class="meta"><span>${esc(labName(lang, e.lab))}</span><span>${esc(typeLabel)}</span><span class="badge badge-${esc(e.status)}">${esc(statusLabel)}</span></div>
      <h3>${esc(e.name)}</h3>
      <p>${esc(summaryOf(e, lang))}</p>
    </div>
  </div>
</article>`;
}

function timelineHtml(lang) {
  const months = locales[lang].months || [];
  const groups = [];
  for (const e of entries) {
    const { y, m } = parseYMD(e.date);
    const key = y + "-" + pad(m);
    if (!groups.length || groups[groups.length - 1].key !== key) groups.push({ key, y, m, items: [] });
    groups[groups.length - 1].items.push(e);
  }
  return groups
    .map((g) => {
      const title = (months[g.m - 1] || g.m) + " " + g.y;
      return `<section class="month-group" aria-labelledby="m-${g.key}">
        <h2 class="month-heading" id="m-${g.key}">${esc(title)}<small>${g.items.length}</small></h2>
        <div class="stack">${g.items.map((e) => cardHtml(e, lang)).join("")}</div>
      </section>`;
    })
    .join("");
}

function footer(lang) {
  return `<footer class="site-footer">
  <div class="wrap">
    <p>${esc(t(lang, "footerAbout"))}</p>
    <p>${esc(t(lang, "footerDisclaimer"))}</p>
    <p>${esc(t(lang, "footerUpdate"))}</p>
    <p>${esc(t(lang, "footerSources"))}</p>
    <p>${esc(t(lang, "byline"))} · ${esc(t(lang, "owner"))}</p>
  </div>
</footer>`;
}

function modalChrome(lang) {
  return `<div class="mask" id="mask" hidden></div>
<dialog-none></dialog-none>
<div class="dialog" id="dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title" aria-hidden="true">
  <div class="dialog-bar">
    <span class="eyebrow">${esc(t(lang, "siteTitle"))}</span>
    <button type="button" class="dialog-close" id="dialog-close" aria-label="${esc(t(lang, "close"))}">×</button>
  </div>
  <h2 id="dialog-title"></h2>
  <div id="dialog-body"></div>
</div>`;
}

function indexPage(lang) {
  const now = new Date();
  const months = locales[lang].months || [];
  const body = `<a class="skip" href="#content">${esc(t(lang, "skipToContent"))}</a>
<header class="masthead">
  <div class="wrap mast-grid">
    <div class="hero-date" id="hero-date"><span class="d">${pad(now.getDate())}</span><span class="my">${esc(months[now.getMonth()] + " " + now.getFullYear())}</span></div>
    <div>
      <p class="eyebrow">${esc(t(lang, "byline"))} · ${esc(t(lang, "owner"))}</p>
      <a class="brand" href="./"><h1 class="site-title">${esc(t(lang, "siteTitle"))}</h1></a>
      <p class="tagline">${esc(t(lang, "siteTagline"))}</p>
      ${tools(lang, 1)}
    </div>
  </div>
  <div class="wrap">${subscribeRow(lang, 1)}</div>
</header>
<div class="wrap">${chips(lang)}</div>
<main id="content">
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
  });
}

function entryPage(e, lang) {
  const { y, m, d } = parseYMD(e.date);
  const mon = (locales[lang].months?.[m - 1] || m) + " " + y;
  const statusLabel =
    e.status === "released" ? t(lang, "statusReleased") : e.status === "upcoming" ? t(lang, "statusUpcoming") : t(lang, "statusRumor");
  const typeLabel = e.type === "event" ? t(lang, "typeEvent") : t(lang, "typeModel");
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
<header class="masthead"><div class="wrap">
  <a class="back-link" href="../">${esc(t(lang, "backToCalendar"))}</a>
  ${tools(lang, 2)}
</div></header>
<main id="content" class="entry-page"><div class="wrap">
  <p class="entry-hero-date">${pad(d)}</p>
  <p class="eyebrow">${esc(mon)} · ${esc(labName(lang, e.lab))}</p>
  <h1>${esc(e.name)}</h1>
  <div class="meta"><span>${esc(typeLabel)}</span><span class="badge badge-${esc(e.status)}">${esc(statusLabel)}</span></div>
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
  });
}

// ICS / RSS
function icsEscape(s) {
  return String(s ?? "").replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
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
function ymdIcs(s) {
  return s.replaceAll("-", "");
}
function buildIcs(list, name, calId) {
  const stamp = data.updatedAt.replace(/[-:]/g, "").replace(/\.\d+/, "").replace("Z", "") + (data.updatedAt.endsWith("Z") ? "Z" : "");
  const dtstamp = /^\d{8}T\d{6}/.test(stamp) ? stamp.slice(0, 15) + "Z" : new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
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
      ? ymdIcs(
          new Date(new Date(e.endDate + "T00:00:00Z").getTime() + 86400000).toISOString().slice(0, 10)
        )
      : ymdIcs(
          new Date(new Date(e.date + "T00:00:00Z").getTime() + 86400000).toISOString().slice(0, 10)
        );
    lines.push("BEGIN:VEVENT");
    lines.push("UID:" + e.id + "@model-releases");
    lines.push("DTSTAMP:" + dtstamp);
    lines.push("DTSTART;VALUE=DATE:" + ymdIcs(e.date));
    lines.push("DTEND;VALUE=DATE:" + end);
    lines.push("SUMMARY:" + icsEscape(e.name + " (" + (e.lab || "") + ")"));
    lines.push("DESCRIPTION:" + icsEscape((e.summary?.en || "") + "\nSource: " + (e.source?.url || "")));
    if (e.source?.url) lines.push("URL:" + e.source.url);
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(icsFold).join("\r\n") + "\r\n";
}

function buildRss() {
  const items = entries
    .map((e) => {
      return `    <item>
      <title>${esc(e.name)}</title>
      <link>${esc(e.source?.url || "")}</link>
      <guid isPermaLink="false">${esc(e.id)}</guid>
      <pubDate>${new Date(e.date + "T12:00:00Z").toUTCString()}</pubDate>
      <description>${esc(e.summary?.en || "")}</description>
    </item>`;
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Model Release Calendar</title>
    <link>https://model-releases.sinxu-xsy.workers.dev/</link>
    <description>Confirmed AI model releases and developer conferences, with original sources.</description>
    <lastBuildDate>${new Date(data.updatedAt).toUTCString()}</lastBuildDate>
    <language>en</language>
${items}
  </channel>
</rss>
`;
}

function buildJsonFeed() {
  return JSON.stringify(
    {
      version: "https://jsonfeed.org/version/1.1",
      title: "Model Release Calendar",
      home_page_url: "https://model-releases.sinxu-xsy.workers.dev/",
      feed_url: "https://model-releases.sinxu-xsy.workers.dev/feed.json",
      description: "Confirmed AI model releases and developer conferences, with original sources.",
      items: entries.map((e) => ({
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

// build
rmrf(publicDir);
mkdir(path.join(publicDir, "assets"));
mkdir(path.join(publicDir, "calendars"));
mkdir(path.join(publicDir, "data"));
fs.copyFileSync(path.join(root, "src/styles.css"), path.join(publicDir, "assets/styles.css"));
fs.copyFileSync(path.join(root, "src/app.js"), path.join(publicDir, "assets/app.js"));
write(path.join(publicDir, "data/releases.json"), JSON.stringify(data, null, 2));
write(path.join(root, "data/releases.json"), JSON.stringify(data, null, 2));

write(
  path.join(publicDir, "favicon.svg"),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect fill="#fff" width="32" height="32"/><text x="16" y="24" text-anchor="middle" font-size="20" font-family="Helvetica,Arial,sans-serif" font-weight="700" fill="#e10600">29</text></svg>`
);

for (const lang of LANGS) {
  write(path.join(publicDir, lang, "index.html"), indexPage(lang));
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
<link rel="canonical" href="./en/">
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

write(path.join(publicDir, "calendar.ics"), buildIcs(entries, "Model Release Calendar"));
const byLab = {};
for (const e of entries) {
  (byLab[e.lab] ||= []).push(e);
}
for (const [lab, list] of Object.entries(byLab)) {
  write(path.join(publicDir, "calendars", lab + ".ics"), buildIcs(list, "Model Release Calendar — " + lab));
}
write(path.join(publicDir, "feed.xml"), buildRss());
write(path.join(publicDir, "feed.json"), buildJsonFeed());

console.log("built", entries.length, "entries,", LANGS.length, "languages, out=", publicDir);
