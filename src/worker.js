import { buildIcs, buildRss, buildJsonFeed, buildEmbedHtml, refreshFromFeeds, applyDenylist, mergeSnapshots, SITE, CAL_NAMES } from "./feeds.mjs";

const LANGS = ["zh-Hans", "zh-Hant", "en", "ja", "ko", "es", "fr", "de", "pt", "ru"];
const SNAPSHOT_URL = "https://raw.githubusercontent.com/SiinXu/model-releases/main/data/releases.json";
const CACHE_REQ = new Request("https://model-releases.internal/snapshot/releases.json");
const CACHE_TTL_SECONDS = 720; // 12 minutes
const PAGE_SIZE_MAX = 20;
const RATE_LIMIT = 60;
const AI_UA =
  /GPTBot|CCBot|ClaudeBot|Claude-Web|anthropic-ai|Bytespider|Google-Extended|Applebot-Extended|cohere-ai|Meta-ExternalAgent|Diffbot|Amazonbot|PetalBot/i;

export class ReleaseSnapshot {
  constructor(ctx) {
    this.ctx = ctx;
  }
  async fetch(request) {
    if (request.method === "PUT" || request.method === "POST") {
      const text = await request.text();
      const data = JSON.parse(text);
      if (!data || !Array.isArray(data.entries) || !data.entries.length) {
        return new Response("invalid", { status: 400 });
      }
      await this.ctx.storage.put("snapshot", text);
      return new Response("ok");
    }
    const text = await this.ctx.storage.get("snapshot");
    if (!text) return new Response("missing", { status: 404 });
    return new Response(text, { headers: { "Content-Type": "application/json; charset=utf-8" } });
  }
}

function pickLang(request) {
  const cookie = request.headers.get("Cookie") || "";
  const m = cookie.match(/(?:^|;\s*)mr_lang=([^;]+)/);
  if (m && LANGS.includes(decodeURIComponent(m[1]))) return decodeURIComponent(m[1]);
  const al = (request.headers.get("Accept-Language") || "").toLowerCase();
  const map = [
    ["zh-hant", "zh-Hant"],
    ["zh-tw", "zh-Hant"],
    ["zh-hk", "zh-Hant"],
    ["zh-mo", "zh-Hant"],
    ["zh", "zh-Hans"],
    ["ja", "ja"],
    ["ko", "ko"],
    ["es", "es"],
    ["fr", "fr"],
    ["de", "de"],
    ["pt", "pt"],
    ["ru", "ru"],
    ["en", "en"],
  ];
  for (const [prefix, lang] of map) {
    if (al.includes(prefix)) return lang;
  }
  return "en";
}

function isAiUa(request) {
  return AI_UA.test(request.headers.get("User-Agent") || "");
}

function isSameOrigin(request) {
  const url = new URL(request.url);
  const site = (request.headers.get("Sec-Fetch-Site") || "").toLowerCase();
  if (site === "same-origin" || site === "same-site") return true;
  const origin = request.headers.get("Origin");
  if (origin && origin === url.origin) return true;
  const referer = request.headers.get("Referer") || "";
  if (referer.startsWith(url.origin + "/")) return true;
  return false;
}

async function tooManyRequests(request) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const minute = Math.floor(Date.now() / 60000);
  const key = new Request("https://rl.model-releases.internal/" + encodeURIComponent(ip) + "/" + minute);
  const cache = caches.default;
  const hit = await cache.match(key);
  let n = 0;
  if (hit) n = parseInt(await hit.text(), 10) || 0;
  n += 1;
  await cache.put(
    key,
    new Response(String(n), { headers: { "Cache-Control": "max-age=70", "Content-Type": "text/plain" } })
  );
  return n > RATE_LIMIT;
}

function isFreshCache(res) {
  const dateHdr = res.headers.get("Date");
  if (!dateHdr) return false;
  const then = Date.parse(dateHdr);
  if (Number.isNaN(then)) return false;
  return Date.now() - then < CACHE_TTL_SECONDS * 1000;
}

function validSnapshot(data) {
  return data && Array.isArray(data.entries) && data.entries.length;
}

function cleanSnapshot(data) {
  if (!data || !Array.isArray(data.entries)) return data;
  const entries = applyDenylist(data.entries);
  if (entries.length === data.entries.length) return data;
  return { ...data, entries };
}

function stampMs(data) {
  if (!data || !data.updatedAt) return 0;
  const n = Date.parse(data.updatedAt);
  return Number.isNaN(n) ? 0 : n;
}

function newestSnapshot(...candidates) {
  let best = null;
  for (const data of candidates) {
    if (!validSnapshot(data)) continue;
    if (!best || stampMs(data) >= stampMs(best)) best = data;
  }
  return best;
}

async function readBundled(env) {
  try {
    const res = await env.ASSETS.fetch(new Request("https://bundled/data/releases.json"));
    if (res.ok) return await res.json();
  } catch (_) {}
  return { updatedAt: "", entries: [] };
}

async function readCache() {
  try {
    const hit = await caches.default.match(CACHE_REQ);
    if (!hit) return { data: null, fresh: false };
    const data = await hit.clone().json();
    if (!validSnapshot(data)) return { data: null, fresh: false };
    return { data, fresh: isFreshCache(hit) };
  } catch (err) {
    console.error("cache read failed", err);
    return { data: null, fresh: false };
  }
}

async function writeCache(data) {
  try {
    await caches.default.put(
      CACHE_REQ,
      new Response(JSON.stringify(data), {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "public, max-age=" + CACHE_TTL_SECONDS,
          Date: new Date().toUTCString(),
        },
      })
    );
  } catch (err) {
    console.error("cache write failed", err);
  }
}

async function readD1(env) {
  if (!env.DB) return null;
  try {
    const row = await env.DB.prepare(
      "SELECT payload FROM model_releases_snapshot WHERE id = 1"
    ).first();
    if (!row || !row.payload) return null;
    const data = JSON.parse(row.payload);
    return validSnapshot(data) ? data : null;
  } catch (err) {
    console.error("d1 read failed", err);
    return null;
  }
}

async function writeD1(env, data) {
  if (!env.DB) return false;
  try {
    await env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS model_releases_snapshot (id INTEGER PRIMARY KEY CHECK (id = 1), updated_at TEXT NOT NULL, payload TEXT NOT NULL)"
    ).run();
    await env.DB.prepare(
      "INSERT OR REPLACE INTO model_releases_snapshot (id, updated_at, payload) VALUES (1, ?, ?)"
    )
      .bind(data.updatedAt || "", JSON.stringify(data))
      .run();
    return true;
  } catch (err) {
    console.error("d1 write failed", err);
    return false;
  }
}

async function snapshotStub(env) {
  if (!env.SNAPSHOT) return null;
  const id = env.SNAPSHOT.idFromName("releases");
  return env.SNAPSHOT.get(id);
}

async function readDurable(env) {
  try {
    const stub = await snapshotStub(env);
    if (!stub) return null;
    const res = await stub.fetch("https://snapshot/releases");
    if (!res.ok) return null;
    const data = await res.json();
    return validSnapshot(data) ? data : null;
  } catch (err) {
    console.error("do read failed", err);
    return null;
  }
}

async function writeDurable(env, data) {
  try {
    const stub = await snapshotStub(env);
    if (!stub) return false;
    const res = await stub.fetch("https://snapshot/releases", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    return res.ok;
  } catch (err) {
    console.error("do write failed", err);
    return false;
  }
}

async function readPersisted(env) {
  return (await readD1(env)) || (await readDurable(env));
}

async function writePersisted(env, data) {
  const d1 = await writeD1(env, data);
  const dur = await writeDurable(env, data);
  return d1 || dur;
}

async function fetchGithubSnapshot({ bypassCache } = {}) {
  const init = {
    headers: {
      "User-Agent": "ModelReleaseCalendar/1.0 (Incidental AI)",
      Accept: "application/json",
    },
  };
  if (bypassCache) init.cache = "no-store";
  else init.cf = { cacheTtl: CACHE_TTL_SECONDS, cacheEverything: true };
  const res = await fetch(SNAPSHOT_URL, init);
  if (!res.ok) throw new Error("github snapshot HTTP " + res.status);
  const data = await res.json();
  if (!validSnapshot(data)) throw new Error("github snapshot empty");
  return data;
}

async function getData(env) {
  const bundled = cleanSnapshot(await readBundled(env));
  const cached = await readCache();
  const persisted = cleanSnapshot(await readPersisted(env));
  const cachedData = cleanSnapshot(cached.data);
  const bestStored = newestSnapshot(persisted, cachedData);
  let raw;
  if (persisted && stampMs(persisted) >= stampMs(cachedData)) {
    if (!cached.fresh || persisted.updatedAt !== cached.data?.updatedAt || persisted.entries?.length !== cached.data?.entries?.length) {
      await writeCache(persisted);
    }
    raw = persisted;
  } else if (cached.fresh && cachedData) {
    raw = cachedData;
  } else {
    try {
      const github = cleanSnapshot(await fetchGithubSnapshot({ bypassCache: false }));
      const winner = newestSnapshot(github, bestStored);
      if (winner) await writeCache(winner);
      raw = winner || bundled;
    } catch (err) {
      console.error("github snapshot fetch failed", err);
      raw = bestStored || bundled;
    }
  }
  return mergeSnapshots(bundled, raw);
}

function robotsTxt() {
  return `User-agent: GPTBot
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
`;
}

function json(obj, status = 200, extra = {}) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": extra.cache || "public, max-age=60",
      ...extra.headers,
    },
  });
}

async function handleReleasesApi(request, env) {
  if (isAiUa(request)) return new Response("Blocked", { status: 403 });
  if (!isSameOrigin(request)) return json({ error: "same-origin required" }, 403, { cache: "no-store" });
  if (await tooManyRequests(request)) return json({ error: "rate limit" }, 429, { cache: "no-store" });
  const url = new URL(request.url);
  const page = Math.max(1, parseInt(url.searchParams.get("page") || "1", 10) || 1);
  const limit = Math.min(PAGE_SIZE_MAX, Math.max(1, parseInt(url.searchParams.get("limit") || "20", 10) || 20));
  const data = await getData(env);
  const entries = Array.isArray(data.entries) ? data.entries : [];
  const total = entries.length;
  const start = (page - 1) * limit;
  const slice = entries.slice(start, start + limit);
  return json(
    {
      updatedAt: data.updatedAt || "",
      timezone: data.timezone || "America/New_York",
      page,
      pageSize: limit,
      total,
      entries: slice,
    },
    200,
    { cache: "no-store" }
  );
}

async function scheduledRefresh(env) {
  const bundled = await readBundled(env);
  let prev = await readPersisted(env);
  if (!prev) {
    const cached = await readCache();
    prev = cached.data;
  }
  if (!prev) {
    try {
      prev = await fetchGithubSnapshot({ bypassCache: true });
    } catch (_) {
      prev = bundled;
    }
  }
  const result = await refreshFromFeeds(bundled, prev, fetch);
  if (result.allFailed) {
    console.error("scheduled: all feeds failed; keeping last data", result.errors);
    if (prev && validSnapshot(prev)) await writeCache(prev);
    return { ok: false, kept: true, count: prev && prev.entries ? prev.entries.length : 0, errors: result.errors };
  }
  const data = result.data;
  const persisted = await writePersisted(env, data);
  await writeCache(data);
  console.log(
    "scheduled: wrote",
    data.entries.length,
    "entries, added",
    result.added.length,
    "errors",
    result.errors.length,
    "persisted",
    persisted,
    "updatedAt",
    data.updatedAt
  );
  return { ok: true, updatedAt: data.updatedAt, count: data.entries.length, added: result.added.length, persisted };
}

export default {
  async scheduled(controller, env) {
    return scheduledRefresh(env);
  },

  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/robots.txt") {
      return new Response(robotsTxt(), {
        headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" },
      });
    }

    if (isAiUa(request) && (url.pathname.startsWith("/api/") || url.pathname.startsWith("/data/") || url.pathname === "/feed.json")) {
      return new Response("Blocked", { status: 403, headers: { "Cache-Control": "no-store" } });
    }

    if (url.pathname === "/api/event" && request.method === "POST") {
      return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
    }
    if (url.pathname === "/api/event" && request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": url.origin,
          "Access-Control-Allow-Methods": "POST, OPTIONS",
          "Access-Control-Allow-Headers": "content-type",
        },
      });
    }

    if (url.pathname === "/api/releases") {
      return handleReleasesApi(request, env);
    }

    if (url.pathname === "/data/releases.json") {
      return json({ error: "use /api/releases?page=1&limit=20" }, 404, { cache: "no-store" });
    }

    if (url.pathname === "/" || url.pathname === "") {
      const lang = pickLang(request);
      return Response.redirect(new URL(`/${lang}/`, url.origin), 302);
    }

    if (
      url.pathname === "/calendar.ics" ||
      url.pathname.startsWith("/calendars/") ||
      url.pathname.startsWith("/calendar/")
    ) {
      const qLang = url.searchParams.get("lang");
      const lang = LANGS.includes(qLang) ? qLang : pickLang(request);
      const data = await getData(env);
      let list = data.entries || [];
      let name = CAL_NAMES[lang] || CAL_NAMES.en;
      const labM = url.pathname.match(/^\/calendars?\/([a-z0-9-]+)\.ics$/);
      if (labM) {
        list = list.filter((e) => e.lab === labM[1]);
        name = name + " — " + labM[1];
      } else if (url.pathname !== "/calendar.ics") {
        // unknown /calendar/* path, fall through
      }
      if (url.pathname === "/calendar.ics" || labM) {
        const body = buildIcs({ ...data, entries: list }, name, { lang });
        return new Response(body, {
          headers: {
            "Content-Type": "text/calendar; charset=utf-8",
            "Cache-Control": "public, max-age=300",
          },
        });
      }
    }

    const feedLab = url.pathname.match(/^\/feeds?\/([a-z0-9-]+)\.xml$/);
    if (url.pathname === "/feed.xml" || feedLab) {
      const qLang = url.searchParams.get("lang");
      const lang = LANGS.includes(qLang) ? qLang : pickLang(request);
      const lab = feedLab ? feedLab[1] : (url.searchParams.get("lab") || "").toLowerCase();
      if (lab && !/^[a-z0-9-]+$/.test(lab)) {
        return new Response("not found", { status: 404, headers: { "Cache-Control": "no-store" } });
      }
      const data = await getData(env);
      const list = lab ? (data.entries || []).filter((e) => e.lab === lab) : data.entries || [];
      return new Response(buildRss({ ...data, entries: list }, SITE, { lang, lab }), {
        headers: {
          "Content-Type": "application/rss+xml; charset=utf-8",
          "Cache-Control": "public, max-age=300",
        },
      });
    }

    if (url.pathname === "/embed/next" || url.pathname === "/embed/next.html") {
      const qLang = url.searchParams.get("lang");
      const lang = LANGS.includes(qLang) ? qLang : pickLang(request);
      const data = await getData(env);
      return new Response(buildEmbedHtml(data, { lang }), {
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "public, max-age=300",
          "Content-Security-Policy": "frame-ancestors *;",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    if (url.pathname === "/feed.json") {
      if (!isSameOrigin(request)) return json({ error: "same-origin required" }, 403, { cache: "no-store" });
      if (await tooManyRequests(request)) return json({ error: "rate limit" }, 429, { cache: "no-store" });
      const data = await getData(env);
      return new Response(buildJsonFeed(data, SITE), {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "public, max-age=300",
        },
      });
    }

    const res = await env.ASSETS.fetch(request);
    return res;
  },
};
