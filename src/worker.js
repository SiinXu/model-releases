import { refreshFromFeeds, buildIcs, buildRss, buildJsonFeed } from "./feeds.mjs";

const LANGS = ["zh-Hans", "zh-Hant", "en", "ja", "ko", "es", "fr", "de", "pt", "ru"];
const KV_KEY = "releases";
const CACHE_URL = "https://model-releases.internal/sync/releases.json";
const PAGE_SIZE_MAX = 20;
const RATE_LIMIT = 60;
const AI_UA =
  /GPTBot|CCBot|ClaudeBot|Claude-Web|anthropic-ai|Bytespider|Google-Extended|Applebot-Extended|cohere-ai|Meta-ExternalAgent|Diffbot|Amazonbot|PetalBot/i;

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

async function readBundled(env) {
  try {
    const res = await env.ASSETS.fetch(new Request("https://bundled/data/releases.json"));
    if (res.ok) return await res.json();
  } catch (_) {}
  return { updatedAt: "", entries: [] };
}

async function readCache() {
  try {
    const hit = await caches.default.match(new Request(CACHE_URL));
    if (hit) {
      const data = await hit.json();
      if (data && Array.isArray(data.entries) && data.entries.length) return data;
    }
  } catch (err) {
    console.error("cache read failed", err);
  }
  return null;
}

async function writeStore(env, data) {
  const body = JSON.stringify(data);
  if (env.SYNC) {
    await env.SYNC.put(KV_KEY, body);
  }
  try {
    await caches.default.put(
      new Request(CACHE_URL),
      new Response(body, {
        headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=2592000" },
      })
    );
  } catch (err) {
    console.error("cache write failed", err);
  }
}

async function getData(env) {
  try {
    if (env.SYNC) {
      const fromKv = await env.SYNC.get(KV_KEY, "json");
      if (fromKv && Array.isArray(fromKv.entries) && fromKv.entries.length) return fromKv;
    }
  } catch (err) {
    console.error("kv read failed", err);
  }
  const cached = await readCache();
  if (cached) return cached;
  return readBundled(env);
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
    { cache: "public, max-age=120" }
  );
}

async function scheduledRefresh(env) {
  const bundled = await readBundled(env);
  const prev = (await getData(env)) || bundled;
  const result = await refreshFromFeeds(bundled, prev, fetch);
  if (result.allFailed) {
    console.error("scheduled: all feeds failed; keeping last data", result.errors);
    return { ok: false, kept: true, errors: result.errors, count: (prev.entries || []).length, store: env.SYNC ? "kv" : "cache-or-bundled" };
  }
  await writeStore(env, result.data);
  console.log(
    "scheduled: wrote",
    result.data.entries.length,
    "entries, added",
    result.added.length,
    "errors",
    result.errors.length
  );
  return {
    ok: true,
    updatedAt: result.data.updatedAt,
    count: result.data.entries.length,
    added: result.added,
    errors: result.errors,
  };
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

    if (url.pathname === "/calendar.ics" || url.pathname.startsWith("/calendars/")) {
      const data = await getData(env);
      let list = data.entries || [];
      let name = "Model Release Calendar";
      const m = url.pathname.match(/^\/calendars\/([a-z0-9-]+)\.ics$/);
      if (m) {
        list = list.filter((e) => e.lab === m[1]);
        name = "Model Release Calendar — " + m[1];
      } else if (url.pathname !== "/calendar.ics") {
        // fall through to assets
      } else {
        const body = buildIcs({ ...data, entries: list }, name);
        return new Response(body, {
          headers: {
            "Content-Type": "text/calendar; charset=utf-8",
            "Cache-Control": "public, max-age=300",
          },
        });
      }
      if (m) {
        const body = buildIcs({ ...data, entries: list }, name);
        return new Response(body, {
          headers: {
            "Content-Type": "text/calendar; charset=utf-8",
            "Cache-Control": "public, max-age=300",
          },
        });
      }
    }

    if (url.pathname === "/feed.xml") {
      const data = await getData(env);
      return new Response(buildRss(data, url.origin), {
        headers: {
          "Content-Type": "application/rss+xml; charset=utf-8",
          "Cache-Control": "public, max-age=300",
        },
      });
    }

    if (url.pathname === "/feed.json") {
      if (!isSameOrigin(request)) return json({ error: "same-origin required" }, 403, { cache: "no-store" });
      if (await tooManyRequests(request)) return json({ error: "rate limit" }, 429, { cache: "no-store" });
      const data = await getData(env);
      return new Response(buildJsonFeed(data, url.origin), {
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
