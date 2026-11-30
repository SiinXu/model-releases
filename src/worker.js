const LANGS = ["zh-Hans", "zh-Hant", "en", "ja", "ko", "es", "fr", "de", "pt", "ru"];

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

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/event" && request.method === "POST") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "POST, OPTIONS",
          "Cache-Control": "no-store",
        },
      });
    }
    if (url.pathname === "/api/event" && request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "POST, OPTIONS",
          "Access-Control-Allow-Headers": "content-type",
        },
      });
    }

    if (url.pathname === "/" || url.pathname === "") {
      const lang = pickLang(request);
      return Response.redirect(new URL(`/${lang}/`, url.origin), 302);
    }

    const res = await env.ASSETS.fetch(request);

    if (url.pathname.endsWith(".ics")) {
      const body = await res.arrayBuffer();
      return new Response(body, {
        status: res.status,
        headers: {
          "Content-Type": "text/calendar; charset=utf-8",
          "Cache-Control": "public, max-age=1800",
          "Access-Control-Allow-Origin": "*",
        },
      });
    }

    if (url.pathname.endsWith(".xml") || url.pathname === "/feed.xml") {
      const headers = new Headers(res.headers);
      headers.set("Content-Type", "application/rss+xml; charset=utf-8");
      headers.set("Cache-Control", "public, max-age=1800");
      return new Response(res.body, { status: res.status, headers });
    }

    if (url.pathname.endsWith(".json")) {
      const headers = new Headers(res.headers);
      headers.set("Content-Type", "application/json; charset=utf-8");
      headers.set("Cache-Control", "public, max-age=1800");
      headers.set("Access-Control-Allow-Origin", "*");
      return new Response(res.body, { status: res.status, headers });
    }

    return res;
  },
};
