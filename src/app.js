/* Model Release Calendar — filters, month view, modal, theme, i18n chrome */
(function () {
  const LANGS = [
    { id: "zh-Hans", autonym: "简体中文" },
    { id: "zh-Hant", autonym: "繁體中文" },
    { id: "en", autonym: "English" },
    { id: "ja", autonym: "日本語" },
    { id: "ko", autonym: "한국어" },
    { id: "es", autonym: "Español" },
    { id: "fr", autonym: "Français" },
    { id: "de", autonym: "Deutsch" },
    { id: "pt", autonym: "Português" },
    { id: "ru", autonym: "Русский" },
  ];

  const lang = document.documentElement.lang || window.__LANG__ || "en";
  const S = window.__STRINGS__ || {};
  const DATA = window.__DATA__ || { entries: [], updatedAt: "" };
  const entries = Array.isArray(DATA.entries) ? DATA.entries.slice() : [];
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  function t(key, vars) {
    let s = S[key] == null ? key : S[key];
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll("{" + k + "}", String(v));
    return s;
  }
  const TYPE_KEYS = {
    model: "typeModel",
    event: "typeEvent",
    benchmark: "typeBenchmark",
    price: "typePrice",
    weights: "typeWeights",
    deprecation: "typeDeprecation",
    keynote: "typeKeynote",
    paper: "typePaper",
  };
  function typeLabelOf(typ) {
    return t(TYPE_KEYS[typ] || "typeModel");
  }
  function labName(id) {
    return (S.labs && S.labs[id]) || id;
  }
  function pad(n) { return String(n).padStart(2, "0"); }

  function parseYMD(s) {
    const [y, m, d] = (s || "").split("-").map(Number);
    return { y, m, d };
  }
  function formatCardDate(dateStr) {
    const { y, m, d } = parseYMD(dateStr);
    const months = S.months || [];
    return { num: String(d), mon: (months[m - 1] || String(m)) + " " + y, y, m, d };
  }

  /* Theme */
  const themeKey = "mr-theme";
  function systemTheme() {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    const btn = $("#theme-btn");
    if (btn) {
      btn.setAttribute("aria-pressed", theme === "dark" ? "true" : "false");
      btn.textContent = theme === "dark" ? t("themeLight") : t("themeDark");
    }
  }
  function initTheme() {
    const saved = localStorage.getItem(themeKey);
    applyTheme(saved === "dark" || saved === "light" ? saved : systemTheme());
    $("#theme-btn")?.addEventListener("click", () => {
      const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      localStorage.setItem(themeKey, next);
      applyTheme(next);
    });
  }

  /* Relative updated time */
  function relTime(iso) {
    if (!iso) return "";
    const then = new Date(iso).getTime();
    if (Number.isNaN(then)) return "";
    const mins = Math.max(0, Math.round((Date.now() - then) / 60000));
    if (mins < 1) return t("updatedJustNow");
    if (mins < 60) return t(mins === 1 ? "updatedMinuteAgo" : "updatedMinutesAgo", { n: mins });
    const hours = Math.round(mins / 60);
    if (hours < 48) return t(hours === 1 ? "updatedHourAgo" : "updatedHoursAgo", { n: hours });
    const days = Math.round(hours / 24);
    return t(days === 1 ? "updatedDayAgo" : "updatedDaysAgo", { n: days });
  }
  function tickUpdated() {
    const el = $("#updated-at");
    if (!el) return;
    const iso = el.getAttribute("data-iso") || DATA.updatedAt;
    const label = relTime(iso);
    if (label) {
      el.textContent = label;
      el.setAttribute("datetime", iso);
      el.setAttribute("title", iso);
    }
  }

  /* Hero date + live snapshot tiles (America/New_York) */
  function todayYMD() {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/New_York",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const get = (typ) => (parts.find((p) => p.type === typ) || {}).value;
    return get("year") + "-" + get("month") + "-" + get("day");
  }
  function formatLongDate(dateStr) {
    const { y, m, d } = parseYMD(dateStr);
    const mon = (S.months || [])[m - 1] || String(m);
    return mon + " " + pad(d) + ", " + y;
  }
  function pickLatestRelease(list) {
    return (list || [])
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
    return (list || []).filter((e) => isInProgress(e, today)).sort(byStartDate)[0] || null;
  }
  function pickNextConference(list, today) {
    return (list || []).filter((e) => e && e.type === "event" && isNotYetStarted(e, today)).sort(byStartDate)[0] || null;
  }
  function pickNextUp(list, today) {
    return (list || [])
      .filter((e) => e && e.type === "model" && e.status === "upcoming" && e.date && !e.undated && e.date >= today)
      .sort(byStartDate)[0] || null;
  }
  function countdownLabel(e) {
    if (!e || !e.date) return "";
    const today = todayYMD();
    const end = e.endDate || e.date;
    if (e.date <= today && end >= today) {
      return e.date === today && end === today ? t("happeningToday") : t("happeningNow");
    }
    let startMs = Date.parse(e.date + "T00:00:00-05:00");
    for (const off of ["-04:00", "-05:00"]) {
      const ms = Date.parse(e.date + "T00:00:00" + off);
      if (Number.isNaN(ms)) continue;
      const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/New_York",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        hourCycle: "h23",
      }).formatToParts(new Date(ms));
      const get = (typ) => (parts.find((p) => p.type === typ) || {}).value;
      if (get("year") + "-" + get("month") + "-" + get("day") === e.date && get("hour") === "00") {
        startMs = ms;
        break;
      }
    }
    const diff = startMs - Date.now();
    if (diff <= 0) return t("happeningNow");
    const mins = Math.max(0, Math.floor(diff / 60000));
    const days = Math.floor(mins / (60 * 24));
    const hours = Math.floor((mins % (60 * 24)) / 60);
    const minutes = mins % 60;
    const parts = [];
    if (days > 0) parts.push(t(days === 1 ? "countdownDay" : "countdownDays", { n: days }));
    if (days < 2) parts.push(t(hours === 1 ? "countdownHour" : "countdownHours", { n: hours }));
    if (days === 0) parts.push(t(minutes === 1 ? "countdownMinute" : "countdownMinutes", { n: minutes }));
    return parts.join(" · ");
  }
  function renderHeroDate() {
    const el = $("#hero-date");
    if (!el) return;
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/New_York",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const get = (typ) => (parts.find((p) => p.type === typ) || {}).value;
    const day = el.querySelector(".hv-day");
    const meta = el.querySelector(".hv-meta");
    if (day) day.textContent = get("day");
    if (meta) meta.textContent = get("month") + " / " + get("year");
  }
  function captionWithoutNumber(key, n) {
    return t(key, { n: n }).replace(String(n), "").trim();
  }
  function renderStats() {
    const released = entries.filter((e) => e.status === "released").length;
    const upcoming = entries.filter((e) => e.status === "upcoming").length;
    const labs = new Set(entries.map((e) => e.lab)).size;
    const rows = [
      ["stat-entries", entries.length, "entriesCount"],
      ["stat-released", released, "statReleased"],
      ["stat-upcoming", upcoming, "statUpcoming"],
      ["stat-labs", labs, "statLabs"],
    ];
    rows.forEach(([id, n, key]) => {
      const el = document.getElementById(id);
      if (!el) return;
      const b = el.querySelector("b");
      const span = el.querySelector("span");
      if (b) b.textContent = String(n);
      if (span) span.textContent = captionWithoutNumber(key, n) || t(key, { n: n });
      el.setAttribute("data-n", String(n));
    });
    const section = $("#stats");
    if (section) section.setAttribute("aria-label", t("entriesCount", { n: entries.length }));
  }
  function liveTileHtml(kind, e, whenText) {
    const kicker = kind === "latest" ? t("latestRelease") : t("nextConference");
    const wordmark = kind === "latest" ? '<p class="hv-wordmark">' + escapeHtml(labName(e.lab)) + "</p>" : "";
    const nameClass = kind === "latest" ? "hv-model" : "hv-conf-name";
    return (
      '<a class="card-link" href="' + entryHref(e.id) + '" data-id="' + escapeAttr(e.id) + '"><span class="visually-hidden">' +
      escapeHtml(kicker + ": " + e.name) + "</span></a>" +
      '<p class="hv-kicker">' + escapeHtml(kicker) + "</p>" +
      wordmark +
      '<p class="' + nameClass + '">' + escapeHtml(e.name) + "</p>" +
      '<p class="hv-when">' + escapeHtml(whenText) + "</p>"
    );
  }
  let heroLiveSig = "";
  function renderHeroLive(force) {
    const today = todayYMD();
    const happening = pickHappeningNow(entries, today);
    const next = pickNextUp(entries, today);
    const latest = pickLatestRelease(entries);
    const conference = pickNextConference(entries, today);
    const sig = [happening && happening.id, next && next.id, latest && latest.id, conference && conference.id].join("|");
    const countText = next ? countdownLabel(next) : "";
    const confWhen = conference ? formatLongDate(conference.date) : "";
    const copy = $(".hero-copy");
    if (!force && sig === heroLiveSig) {
      const count = $("#next-up-count");
      if (count && countText) count.textContent = countText;
      const when = $("#hero-conference .hv-when");
      if (when && confWhen) when.textContent = confWhen;
      return;
    }
    heroLiveSig = sig;
    let nowBox = $("#hero-now");
    if (happening) {
      const html =
        '<a class="card-link" href="' + entryHref(happening.id) + '" data-id="' + escapeAttr(happening.id) + '"><span class="visually-hidden">' +
        escapeHtml(t("happeningNow") + ": " + happening.name) + "</span></a>" +
        '<p class="hero-now-kicker">' + escapeHtml(t("happeningNow")) + "</p>" +
        '<p class="hero-now-name">' + escapeHtml(happening.name) + "</p>";
      if (!nowBox && copy) {
        nowBox = document.createElement("div");
        nowBox.className = "hero-now";
        nowBox.id = "hero-now";
        copy.insertBefore(nowBox, copy.firstChild);
      }
      if (nowBox) nowBox.innerHTML = html;
    } else if (nowBox) {
      nowBox.remove();
    }
    let box = $("#next-up");
    if (next) {
      const html =
        '<a class="card-link" href="' + entryHref(next.id) + '" data-id="' + escapeAttr(next.id) + '"><span class="visually-hidden">' +
        escapeHtml(t("nextUp") + ": " + next.name) + "</span></a>" +
        '<p class="next-up-kicker">' + escapeHtml(t("nextUp")) + "</p>" +
        '<p class="next-up-name">' + escapeHtml(next.name) + "</p>" +
        '<span class="next-up-count" id="next-up-count">' + escapeHtml(countText) + "</span>";
      if (!box && copy) {
        box = document.createElement("div");
        box.className = "next-up";
        box.id = "next-up";
        const after = $("#hero-now");
        if (after && after.parentNode === copy) copy.insertBefore(box, after.nextSibling);
        else copy.insertBefore(box, copy.firstChild);
      }
      if (box) box.innerHTML = html;
    } else if (box) {
      box.remove();
    }
    const latestEl = $("#hero-latest");
    if (latestEl) latestEl.innerHTML = latest ? liveTileHtml("latest", latest, formatLongDate(latest.date)) : "";
    const confEl = $("#hero-conference");
    if (confEl) confEl.innerHTML = conference ? liveTileHtml("conference", conference, confWhen) : "";
  }

  /* State from URL */
  function readState() {
    const u = new URL(location.href);
    return {
      lab: u.searchParams.get("lab") || "all",
      type: u.searchParams.get("type") || "all",
      status: u.searchParams.get("status") || "all",
      view: u.searchParams.get("view") === "month" ? "month" : "timeline",
      e: u.searchParams.get("e") || "",
      month: u.searchParams.get("month") || "",
      tab: u.searchParams.get("tab") || "",
      p: Math.max(1, parseInt(u.searchParams.get("p") || "1", 10) || 1),
    };
  }
  function writeState(partial, { push } = {}) {
    const cur = readState();
    const next = Object.assign({}, cur, partial);
    const u = new URL(location.href);
    for (const [k, v] of Object.entries({ tab: next.tab, lab: next.lab, type: next.type, status: next.status, view: next.view, p: next.p, e: next.e, month: next.month })) {
      if (!v || v === "all" || (k === "view" && v === "timeline") || (k === "p" && Number(v) <= 1) || (k === "e" && !v) || (k === "month" && !v)) u.searchParams.delete(k);
      else u.searchParams.set(k, v);
    }
    if (push) history.pushState(next, "", u);
    else history.replaceState(next, "", u);
  }

  function filtered() {
    const st = readState();
    return entries.filter((e) => {
      if (st.lab !== "all" && e.lab !== st.lab) return false;
      if (st.type !== "all" && e.type !== st.type) return false;
      if (st.status !== "all" && e.status !== st.status) return false;
      return true;
    }).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.name.localeCompare(b.name)));
  }

  function entryHref(id) {
    return "./e/" + encodeURIComponent(id) + ".html";
  }
  function summaryOf(e) {
    const s = e.summary || {};
    return s[lang] || s.en || "";
  }
  function locationOf(e) {
    const loc = e.location;
    if (!loc) return "";
    if (typeof loc === "string") return loc;
    return loc[lang] || loc.en || "";
  }


  function hashId(str) {
    let h = 2166136261;
    for (let i = 0; i < String(str).length; i++) {
      h ^= String(str).charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function markSvg(id, status, type) {
    return window.MRArt ? window.MRArt.emblem(id, status, type) : "";
  }
  let skySig = "";
  function renderSky(force) {
    const el = $("#sky");
    if (!el || !window.MRArt) return;
    const today = todayYMD();
    const sig = today + "|" + entries.map((e) => e.id + e.date + e.status).join(",");
    if (!force && sig === skySig) return;
    skySig = sig;
    el.innerHTML = window.MRArt.heroSky(entries, today);
  }
  function toneClass(e, size) {
    if (e.status === "upcoming" && (size === "xl" || size === "lg")) return " is-dark";
    if (e.status === "upcoming" && size === "md") return " is-cream";
    if (size === "lg" && e.status === "released") return " is-cream";
    return "";
  }
  function assignSizes(items) {
    return items.map(function (e, i) {
      if (items.length === 1) return { e: e, size: "lg" };
      if (i === 0) return { e: e, size: "lg" };
      if (i === 1) return { e: e, size: "md" };
      if (i % 7 === 0) return { e: e, size: "md" };
      return { e: e, size: "sm" };
    });
  }
  function featuredSort(a, b) {
    const au = a.undated ? 1 : 0;
    const bu = b.undated ? 1 : 0;
    if (au !== bu) return au - bu;
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    return a.name.localeCompare(b.name);
  }
  function pickFeatured(list) {
    const upcoming = list.filter((e) => e.status === "upcoming").sort(featuredSort);
    const released = list.filter((e) => e.status === "released").sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    const up = upcoming.slice(0, 4);
    const rel = released.slice(0, 4);
    const ids = new Set(up.concat(rel).map((e) => e.id));
    return { up: up, rel: rel, ids: ids };
  }

  function ymdAddDays(s, days) {
    const p = parseYMD(s);
    const dt = new Date(Date.UTC(p.y, p.m - 1, p.d + days));
    return dt.getUTCFullYear() + "-" + pad(dt.getUTCMonth() + 1) + "-" + pad(dt.getUTCDate());
  }
  function eachYmdInclusive(start, end) {
    const out = [];
    if (!start || end < start) return out;
    let cur = start;
    while (cur <= end) {
      out.push(cur);
      cur = ymdAddDays(cur, 1);
      if (out.length > 400) break;
    }
    return out;
  }
  function monthKeyOf(e) {
    const p = parseYMD(e.date);
    return { key: p.y + "-" + pad(p.m), y: p.y, m: p.m };
  }
  function groupMonthsCentered(rest, today) {
    const map = new Map();
    for (const e of rest) {
      const g = monthKeyOf(e);
      if (!map.has(g.key)) map.set(g.key, { key: g.key, y: g.y, m: g.m, items: [] });
      map.get(g.key).items.push(e);
    }
    const thisKey = String(today || todayYMD()).slice(0, 7);
    const future = [];
    const past = [];
    for (const g of map.values()) {
      if (g.key >= thisKey) future.push(g);
      else past.push(g);
    }
    future.sort((a, b) => (a.key < b.key ? -1 : 1));
    past.sort((a, b) => (a.key < b.key ? 1 : -1));
    const byDateAsc = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.name.localeCompare(b.name));
    const byDateDesc = (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.name.localeCompare(b.name));
    for (const g of future) g.items.sort(byDateAsc);
    for (const g of past) g.items.sort(byDateDesc);
    return { future: future, past: past };
  }
  function monthGroupHtml(g, months) {
    return (
      '<section class="month-group" aria-labelledby="m-' + g.key + '">' +
      '<h2 class="month-heading" id="m-' + g.key + '"><span class="month-num">' + pad(g.m) + '</span><span class="month-name">' + escapeHtml(months[g.m - 1] || String(g.m)) + '</span><span class="month-year">' + g.y + "</span></h2>" +
      '<div class="bento">' + assignSizes(g.items).map((x) => cardHtml(x.e, x.size)).join("") + "</div></section>"
    );
  }

  /* Spotlight: only a handful of upcoming and just-released items */
  function renderFeatured() {
    const root = $("#featured");
    if (!root) return;
    const feat = pickFeatured(entries);
    let html = "";
    if (feat.up.length) {
      html += '<section class="spotlight" id="spotlight-upcoming"><h2 class="section-kicker">' + escapeHtml(t("featuredUpcoming")) + '</h2><div class="bento">' +
        feat.up.map((e, i) => cardHtml(e, ["xl", "lg", "md", "half"][i] || "sm")).join("") + "</div></section>";
    }
    if (feat.rel.length) {
      html += '<section class="spotlight" id="spotlight-released"><h2 class="section-kicker">' + escapeHtml(t("featuredReleased")) + '</h2><div class="bento">' +
        feat.rel.map((e, i) => cardHtml(e, ["lg", "md", "half", "half"][i] || "sm")).join("") + "</div></section>";
    }
    root.innerHTML = html;
  }

  /* Explorer: tabs + pages instead of one long wall */
  const PAGE_SIZE = 6;
  function deriveTab(st) {
    if (st.tab) return st.tab;
    if (st.view === "month") return "calendar";
    if (st.lab !== "all") return "lab";
    if (st.type !== "all") return "type";
    return "month";
  }
  const asc = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.name.localeCompare(b.name));
  const desc = (a, b) => -asc(a, b);
  function countBy(list, key) {
    const m = new Map();
    for (const e of list) m.set(e[key], (m.get(e[key]) || 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }
  function subChipsHtml(kind, items, current) {
    return '<div class="tab-scroller">' + items.map(([id, n]) =>
      '<button type="button" class="tab" data-filter="' + kind + '" data-value="' + escapeAttr(id) + '" aria-pressed="' + (id === current) + '">' +
      escapeHtml(kind === "lab" ? labName(id) : typeLabelOf(id)) + ' <span class="tab-n">' + n + "</span></button>").join("") + "</div>";
  }
  function renderExplorer() {
    const st = readState();
    const tab = deriveTab(st);
    setPressed("[data-filter='tab']", tab);
    const sub = $("#explore-sub");
    const panel = $("#explore-panel");
    const pager = $("#explore-pager");
    const monthRoot = $("#month-view");
    if (!panel) return;
    const today = todayYMD();
    const thisKey = today.slice(0, 7);
    const base = entries.filter((e) => st.status === "all" || e.status === st.status);
    let list = [];
    if (sub) { sub.hidden = true; sub.innerHTML = ""; }
    if (tab === "calendar") {
      panel.hidden = true;
      if (pager) pager.hidden = true;
      const count = $("#count-line");
      if (count) count.textContent = t("entriesCount", { n: base.length });
      renderMonth(base.filter((e) => (st.lab === "all" || e.lab === st.lab) && (st.type === "all" || e.type === st.type)));
      observeDepth();
      return;
    }
    if (monthRoot) monthRoot.hidden = true;
    panel.hidden = false;
    if (tab === "upcoming") {
      list = base.filter((e) => (!e.undated && e.date > today) || e.status === "upcoming" || e.status === "rumor")
        .sort((a, b) => (a.undated ? 1 : 0) - (b.undated ? 1 : 0) || asc(a, b));
    } else if (tab === "lab") {
      const labs = countBy(base, "lab");
      const cur = st.lab !== "all" ? st.lab : (labs[0] || [""])[0];
      if (sub) { sub.hidden = false; sub.innerHTML = subChipsHtml("lab", labs, cur); }
      list = base.filter((e) => e.lab === cur).sort(desc);
    } else if (tab === "type") {
      const types = countBy(base, "type");
      const cur = st.type !== "all" ? st.type : (types[0] || [""])[0];
      if (sub) { sub.hidden = false; sub.innerHTML = subChipsHtml("type", types, cur); }
      list = base.filter((e) => e.type === cur).sort(desc);
    } else if (tab === "earlier") {
      list = base.filter((e) => !e.undated && e.date.slice(0, 7) < thisKey).sort(desc);
    } else {
      list = base.filter((e) => !e.undated && (e.date.slice(0, 7) === thisKey || (e.endDate && e.date <= today && e.endDate >= today))).sort(asc);
    }
    const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    const page = Math.min(st.p, pages);
    const slice = list.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
    const count = $("#count-line");
    if (count) count.textContent = t("entriesCount", { n: list.length });
    panel.innerHTML = slice.length
      ? '<div class="stack">' + slice.map((e, i) => cardHtml(e, i === 0 ? "lg" : "sm")).join("") + "</div>"
      : '<p class="empty">' + escapeHtml(t("noResults")) + "</p>";
    if (pager) {
      pager.hidden = pages <= 1;
      const label = pager.querySelector(".pager-label");
      if (label) label.textContent = t("pageOf", { n: page, m: pages });
      const prev = pager.querySelector('[data-page="prev"]');
      const next = pager.querySelector('[data-page="next"]');
      if (prev) prev.disabled = page <= 1;
      if (next) next.disabled = page >= pages;
      pager.setAttribute("data-page-n", String(page));
    }
    observeDepth();
  }

  function cardHtml(e, size) {
    size = size || "sm";
    const d = formatCardDate(e.date);
    const badge = "badge badge-" + e.status;
    const statusLabel = e.status === "released" ? t("statusReleased") : e.status === "upcoming" ? t("statusUpcoming") : t("statusRumor");
    const typeLabel = typeLabelOf(e.type);
    const summary = size === "sm" ? "" : "<p>" + escapeHtml(summaryOf(e)) + "</p>";
    const when = e.undated
      ? '<div class="when is-undated"><span class="mon">' + escapeHtml(t("noOfficialDate")) + '</span><span class="mon">' + escapeHtml(t("announcedOn", { date: d.mon })) + "</span></div>"
      : '<div class="when"><span class="num">' + escapeHtml(d.num) + '</span><span class="mon">' + escapeHtml(d.mon) + "</span></div>";
    return (
      '<article class="tile tile-' + size + toneClass(e, size) + ' card" data-id="' + escapeAttr(e.id) + '" data-type="' + escapeAttr(e.type || '') + '">' +
      '<a class="card-link" href="' + entryHref(e.id) + '" data-id="' + escapeAttr(e.id) + '"><span class="visually-hidden">' + escapeHtml(e.name) + "</span></a>" +
      '<div class="tile-art">' + markSvg(e.id, e.status, e.type) + "</div>" +
      '<div class="tile-body">' + when +
      '<div class="meta"><span>' + escapeHtml(labName(e.lab)) + "</span><span>" + escapeHtml(typeLabel) + '</span><span class="' + badge + '">' + escapeHtml(statusLabel) + "</span></div>" +
      "<h3>" + escapeHtml(e.name) + "</h3>" + summary + "</div></article>"
    );
  }

  function escapeHtml(s) {
    return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function escapeAttr(s) { return escapeHtml(s); }

  /* Month view */
  function currentMonth(list, st) {
    if (st.month && /^\d{4}-\d{2}$/.test(st.month)) {
      const [y, m] = st.month.split("-").map(Number);
      return { y, m };
    }
    const today = todayYMD();
    const [y, m] = today.split("-").map(Number);
    return { y: y, m: m };
  }
  function shiftMonth(y, m, delta) {
    const d = new Date(y, m - 1 + delta, 1);
    return { y: d.getFullYear(), m: d.getMonth() + 1 };
  }
  function renderMonth(list) {
    const root = $("#month-view");
    const timeline = $("#timeline");
    if (!root) return;
    root.hidden = false;
    if (timeline) timeline.hidden = true;
    const st = readState();
    const { y, m } = currentMonth(list, st);
    const months = S.months || [];
    const weekdays = S.weekdays || ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    // Weekday of Y-M-01 is timezone-independent for a civil date.
    const first = new Date(y, m - 1, 1);
    const lastDay = new Date(y, m, 0).getDate();
    // Monday-start
    let start = first.getDay() - 1;
    if (start < 0) start = 6;
    const today = todayYMD();

    const byDay = new Map();
    for (const e of list) {
      if (!e || !e.date || e.undated) continue;
      const spanEnd = e.endDate && e.endDate >= e.date ? e.endDate : e.date;
      for (const ymd of eachYmdInclusive(e.date, spanEnd)) {
        const p = parseYMD(ymd);
        if (p.y === y && p.m === m) {
          if (!byDay.has(p.d)) byDay.set(p.d, []);
          byDay.get(p.d).push({ e: e, isStart: ymd === e.date, isSpan: e.date !== spanEnd });
        }
      }
    }

    let html = '<div class="month-nav">';
    html += '<button type="button" class="tool-btn" id="month-prev" aria-label="' + escapeAttr(t("monthPrev")) + '">‹</button>';
    html += "<h2>" + escapeHtml((months[m - 1] || m) + " " + y) + "</h2>";
    html += '<button type="button" class="tool-btn" id="month-next" aria-label="' + escapeAttr(t("monthNext")) + '">›</button>';
    html += '</div><div class="month-board">';
    for (const w of weekdays) html += '<div class="dow">' + escapeHtml(w) + "</div>";

    let day = 1 - start;
    for (let i = 0; i < 42; i++, day++) {
      const inMonth = day >= 1 && day <= lastDay;
      const ymd = inMonth ? y + "-" + pad(m) + "-" + pad(day) : "";
      const isToday = inMonth && ymd === today;
      const items = inMonth ? (byDay.get(day) || []) : [];
      let cls = "day-slot";
      if (!inMonth) cls += " is-out";
      if (isToday) cls += " is-today";
      if (inMonth && !items.length) cls += " is-empty";
      html += '<div class="' + cls + '">';
      if (inMonth && items.length) {
        html += '<div class="day-tile' + (isToday ? " is-today" : "") + '"><div class="day-num">' + day + "</div>";
        for (const item of items) {
          const spanCls = item.isSpan ? " day-item is-span" + (item.isStart ? " is-span-start" : "") : " day-item";
          html += '<button type="button" class="' + spanCls.trim() + '" data-id="' + escapeAttr(item.e.id) + '" data-type="' + escapeAttr(item.e.type || '') + '">' + escapeHtml(item.e.name) + "</button>";
        }
        html += "</div>";
      } else if (inMonth) {
        html += '<div class="day-num">' + day + "</div>";
      }
      html += "</div>";
      // Complete the last week so the board stays rectangular.
      if (day > lastDay && i % 7 === 6) break;
    }
    html += "</div>";
    root.innerHTML = html;
    $("#month-prev")?.addEventListener("click", () => {
      const n = shiftMonth(y, m, -1);
      writeState({ month: n.y + "-" + pad(n.m) }, { push: true });
      render();
    });
    $("#month-next")?.addEventListener("click", () => {
      const n = shiftMonth(y, m, 1);
      writeState({ month: n.y + "-" + pad(n.m) }, { push: true });
      render();
    });
  }

  /* Modal */
  let lastFocus = null;
  let trapHandler = null;
  const dialog = $("#dialog");
  const mask = $("#mask");

  function focusables(root) {
    return $$('a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])', root)
      .filter((el) => !el.hasAttribute("disabled") && el.offsetParent !== null || el === document.activeElement);
  }
  function trap(e) {
    if (e.key !== "Tab" || !dialog?.classList.contains("is-open")) return;
    const list = focusables(dialog);
    if (!list.length) return;
    const first = list[0], last = list[list.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  function trackOpen(id) {
    try {
      const body = JSON.stringify({ type: "open", id, lang, t: Date.now() });
      if (navigator.sendBeacon) navigator.sendBeacon("/api/event", new Blob([body], { type: "application/json" }));
      else fetch("/api/event", { method: "POST", body, headers: { "content-type": "application/json" }, keepalive: true }).catch(() => {});
    } catch (_) {}
  }

  function openModal(id, { push } = {}) {
    const e = entries.find((x) => x.id === id);
    if (!e || !dialog) {
      location.href = entryHref(id);
      return;
    }
    lastFocus = document.activeElement;
    const d = formatCardDate(e.date);
    const end = e.endDate ? " – " + e.endDate : "";
    const statusLabel = e.status === "released" ? t("statusReleased") : e.status === "upcoming" ? t("statusUpcoming") : t("statusRumor");
    const typeLabel = typeLabelOf(e.type);
    const loc = locationOf(e);
    let reviews = "";
    if (e.type === "model") {
      if (e.reviews && e.reviews.length) {
        reviews = "<dt>" + escapeHtml(t("reviews")) + "</dt><dd>" +
          e.reviews.map((r) => '<a href="' + escapeAttr(r.url) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(r.title) + "</a>").join("<br>") +
          "</dd>";
      } else if (e.status === "released") {
        reviews = "<dt>" + escapeHtml(t("reviews")) + "</dt><dd>" + escapeHtml(t("reviewPending")) + "</dd>";
      }
    }
    let note = "";
    if (e.status === "rumor") note = '<p class="note">' + escapeHtml(t("rumorNote")) + "</p>";
    else if (e.status === "upcoming") note = '<p class="note upcoming">' + escapeHtml(t("upcomingNote")) + "</p>";

    $("#dialog-title").textContent = e.name;
    $("#dialog-body").innerHTML =
      '<div class="dialog-art">' + markSvg(e.id, e.status, e.type) + "</div>" +
      '<div class="meta"><span>' + escapeHtml(labName(e.lab)) + "</span><span>" + escapeHtml(typeLabel) + '</span><span class="badge badge-' + e.status + '">' + escapeHtml(statusLabel) + "</span></div>" +
      '<p class="lead">' + escapeHtml(summaryOf(e)) + "</p>" + note +
      "<dl class=\"kv\">" +
      (e.undated
        ? "<dt>" + escapeHtml(t("noOfficialDate")) + "</dt><dd>" + escapeHtml(t("announcedOn", { date: d.mon })) + "</dd>"
        : "<dt>" + escapeHtml(d.mon) + "</dt><dd>" + escapeHtml(e.date + end) + "</dd>") +
      (loc ? "<dt>" + escapeHtml(t("location")) + "</dt><dd>" + escapeHtml(loc) + "</dd>" : "") +
      "<dt>" + escapeHtml(t("officialSource")) + "</dt><dd><a href=\"" + escapeAttr(e.source.url) + "\" target=\"_blank\" rel=\"noopener noreferrer\">" + escapeHtml(e.source.title) + "</a></dd>" +
      reviews + "</dl>" +
      '<div class="dialog-actions">' +
      '<a href="' + entryHref(e.id) + '">' + escapeHtml(t("openFullPage")) + "</a>" +
      '<a href="' + escapeAttr(e.source.url) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(t("source")) + "</a>" +
      '<button type="button" id="copy-link">' + escapeHtml(t("copyLink")) + "</button>" +
      "</div>";

    dialog.classList.add("is-open");
    mask?.classList.add("is-open");
    dialog.setAttribute("aria-hidden", "false");
    document.body.classList.add("is-locked");
    const closeBtn = $("#dialog-close");
    closeBtn?.focus();
    document.addEventListener("keydown", trap);
    trapHandler = trap;
    trackOpen(id);
    if (push !== false) writeState({ e: id }, { push: true });

    $("#copy-link")?.addEventListener("click", async (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      const url = new URL(location.href);
      url.searchParams.set("e", id);
      try {
        await navigator.clipboard.writeText(url.toString());
        ev.currentTarget.textContent = t("copied");
      } catch (_) {}
    });
  }

  function closeModal({ fromPop } = {}) {
    if (!dialog?.classList.contains("is-open")) return;
    dialog.classList.remove("is-open");
    mask?.classList.remove("is-open");
    dialog.setAttribute("aria-hidden", "true");
    document.body.classList.remove("is-locked");
    document.removeEventListener("keydown", trap);
    if (!fromPop && readState().e) {
      writeState({ e: "" }, { push: false });
      // Use back only when we had pushed a state; replace is safer if user landed with ?e=
      // Back-button close is handled by popstate. UI close uses replaceState so a later Back
      // leaves the page rather than reopening the modal.
    }
    if (lastFocus && typeof lastFocus.focus === "function") lastFocus.focus();
  }

  /* Filters */
  function setPressed(group, value) {
    $$(group).forEach((btn) => {
      btn.setAttribute("aria-pressed", btn.getAttribute("data-value") === value ? "true" : "false");
    });
  }
  function render() {
    const st = readState();
    setPressed("[data-filter='lab']", st.lab);
    setPressed("[data-filter='type']", st.type);
    setPressed("[data-filter='status']", st.status);
    setPressed("[data-filter='view']", st.view);
    renderStats();
    renderHeroLive();
    renderExplorer();
    if (st.e) {
      if (!dialog?.classList.contains("is-open") || $("#dialog-title")?.textContent !== (entries.find((x) => x.id === st.e) || {}).name) {
        openModal(st.e, { push: false });
      }
    } else {
      closeModal({ fromPop: true });
    }
  }

  function onCardActivate(ev, id) {
    if (!id) return;
    if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || ev.button === 1) return; // let browser open full page
    ev.preventDefault();
    openModal(id, { push: true });
  }

  function initEvents() {
    document.addEventListener("click", (ev) => {
      const langBtn = ev.target.closest("#lang-btn");
      if (langBtn) {
        const wrap = langBtn.closest(".lang-wrap");
        const open = wrap.getAttribute("data-open") === "true";
        wrap.setAttribute("data-open", open ? "false" : "true");
        langBtn.setAttribute("aria-expanded", open ? "false" : "true");
        return;
      }
      if (!ev.target.closest(".lang-wrap")) {
        $$(".lang-wrap").forEach((w) => w.setAttribute("data-open", "false"));
        $("#lang-btn")?.setAttribute("aria-expanded", "false");
      }
      const filter = ev.target.closest("[data-filter]");
      if (filter) {
        const key = filter.getAttribute("data-filter");
        const value = filter.getAttribute("data-value");
        const patch = { [key]: value, p: 1 };
        if (key === "tab") { patch.lab = "all"; patch.type = "all"; patch.view = value === "calendar" ? "month" : "timeline"; }
        if (key === "lab" || key === "type") patch.tab = key;
        writeState(patch, { push: true });
        render();
        return;
      }
      const pageBtn = ev.target.closest("[data-page]");
      if (pageBtn && !pageBtn.disabled) {
        const cur = readState().p;
        const pager = $("#explore-pager");
        const shown = Number(pager?.getAttribute("data-page-n") || cur);
        writeState({ p: pageBtn.getAttribute("data-page") === "next" ? shown + 1 : Math.max(1, shown - 1) }, { push: true });
        render();
        $("#explore")?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
        return;
      }
      const dayItem = ev.target.closest(".day-item");
      if (dayItem) {
        ev.preventDefault();
        ev.stopPropagation();
        openModal(dayItem.getAttribute("data-id"), { push: true });
        return;
      }
      const link = ev.target.closest(".card-link");
      if (link) onCardActivate(ev, link.getAttribute("data-id"));
    });

    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" && dialog?.classList.contains("is-open")) {
        ev.preventDefault();
        closeModal();
        return;
      }
      const link = ev.target.closest?.(".card-link");
      if (link && ev.key === " " ) {
        ev.preventDefault();
        onCardActivate(ev, link.getAttribute("data-id"));
      }
    });

    mask?.addEventListener("click", () => closeModal());
    $("#dialog-close")?.addEventListener("click", () => closeModal());

    window.addEventListener("popstate", () => render());
  }

  /* Depth: scroll reveals (depth-of-field blur to sharp), parallax layers, hero tilt */
  let revealObs = null;
  function observeDepth() {
    if (!revealObs) return;
    $$(".tile:not(.in), .stat:not(.in), .section-kicker:not(.in), .day-tile:not(.in)").forEach((el) => revealObs.observe(el));
    $$("#spotlight-upcoming .tile, #spotlight-released .tile, .stack .tile").forEach((el, i) => {
      if (el.hasAttribute("data-depth")) return;
      const idx = Array.prototype.indexOf.call(el.parentNode.children, el);
      el.setAttribute("data-depth", idx === 0 ? "0" : String([0.05, 0.11, 0.08, 0.14, 0.06][idx % 5]));
    });
    queueParallax();
  }
  let ticking = false;
  function queueParallax() {
    if (ticking || reduceMotion) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      const vh = innerHeight;
      const mast = $(".mast");
      if (mast) {
        const h = mast.offsetHeight || 1;
        mast.style.setProperty("--hp", Math.min(1, Math.max(0, scrollY / h)).toFixed(3));
      }
      $$("[data-depth]").forEach((el) => {
        const d = Number(el.getAttribute("data-depth")) || 0;
        if (!d) return;
        const r = el.getBoundingClientRect();
        if (r.bottom < -200 || r.top > vh + 200) return;
        const off = (r.top + r.height / 2 - vh / 2) * -d;
        el.style.setProperty("--py", Math.max(-70, Math.min(70, off)).toFixed(1) + "px");
      });
    });
  }
  function initDepth() {
    if (reduceMotion || !("IntersectionObserver" in window)) return;
    document.documentElement.classList.add("depth-on");
    revealObs = new IntersectionObserver((list) => {
      list.forEach((en) => {
        if (en.isIntersecting) { en.target.classList.add("in"); revealObs.unobserve(en.target); }
      });
    }, { rootMargin: "0px 0px -6% 0px", threshold: 0.08 });
    addEventListener("scroll", queueParallax, { passive: true });
    addEventListener("resize", queueParallax);
    const hero = $(".hero-visual");
    if (hero && matchMedia("(pointer: fine)").matches) {
      hero.addEventListener("pointermove", (ev) => {
        const r = hero.getBoundingClientRect();
        hero.style.setProperty("--mx", ((ev.clientX - r.left) / r.width - 0.5).toFixed(3));
        hero.style.setProperty("--my", ((ev.clientY - r.top) / r.height - 0.5).toFixed(3));
      });
      hero.addEventListener("pointerleave", () => { hero.style.setProperty("--mx", "0"); hero.style.setProperty("--my", "0"); });
    }
  }

  /* visually-hidden helper if CSS missed it */
  function addVisuallyHiddenCss() {
    if (document.getElementById("vh-style")) return;
    const s = document.createElement("style");
    s.id = "vh-style";
    s.textContent = ".visually-hidden{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0;}";
    document.head.appendChild(s);
  }

  async function hydrateFromApi() {
    try {
      const all = [];
      let page = 1;
      let total = Infinity;
      let updatedAt = "";
      while (all.length < total && page <= 12) {
        const res = await fetch("/api/releases?page=" + page + "&limit=20", { credentials: "same-origin" });
        if (!res.ok) break;
        const j = await res.json();
        if (j.updatedAt) updatedAt = j.updatedAt;
        total = typeof j.total === "number" ? j.total : all.length;
        const batch = Array.isArray(j.entries) ? j.entries : [];
        all.push.apply(all, batch);
        if (!batch.length) break;
        page += 1;
      }
      if (!all.length) return false;
      entries.splice(0, entries.length);
      Array.prototype.push.apply(entries, all);
      DATA.entries = entries;
      if (updatedAt) {
        DATA.updatedAt = updatedAt;
        const el = $("#updated-at");
        if (el) el.setAttribute("data-iso", updatedAt);
      }
      return true;
    } catch (_) {
      return false;
    }
  }


  const SITE_ORIGIN = "https://models.incidental.site";

  function feedUrls(lab) {
    const origin = ($("#subscribe-picker")?.getAttribute("data-origin") || SITE_ORIGIN).replace(/\/$/, "");
    const icsPath = lab ? "/calendar/" + encodeURIComponent(lab) + ".ics" : "/calendar.ics";
    const rssPath = lab ? "/feed/" + encodeURIComponent(lab) + ".xml" : "/feed.xml";
    const ics = origin + icsPath + "?lang=" + encodeURIComponent(lang);
    const rss = origin + rssPath + "?lang=" + encodeURIComponent(lang);
    return { ics, rss, webcal: ics.replace(/^https:/, "webcal:") };
  }

  function initSubscribePicker() {
    const root = $("#subscribe-picker");
    if (!root) return;
    const select = $("#sub-lab");
    if (select) {
      const seen = new Set([...select.options].map((o) => o.value));
      const labs = [...new Set(entries.map((e) => e.lab).filter(Boolean))].sort();
      for (const id of labs) {
        if (seen.has(id)) continue;
        const opt = document.createElement("option");
        opt.value = id;
        opt.textContent = labName(id);
        select.appendChild(opt);
      }
    }
    function sync() {
      const lab = select?.value || "";
      const urls = feedUrls(lab);
      const webcal = $("#sub-webcal");
      const rss = $("#sub-rss");
      if (webcal) webcal.setAttribute("href", urls.webcal);
      if (rss) rss.setAttribute("href", urls.rss);
      root.setAttribute("data-ics", urls.ics);
      root.setAttribute("data-rss", urls.rss);
    }
    if (!root.dataset.bound) {
      root.dataset.bound = "1";
      select?.addEventListener("change", sync);
      root.addEventListener("click", async (ev) => {
        const btn = ev.target.closest("[data-copy]");
        if (!btn) return;
        ev.preventDefault();
        const kind = btn.getAttribute("data-copy");
        const url = kind === "rss" ? root.getAttribute("data-rss") : root.getAttribute("data-ics");
        if (!url) return;
        try {
          await navigator.clipboard.writeText(url);
          btn.textContent = t("copied");
        } catch (_) {}
      });
    }
    sync();
  }

  function init() {
    addVisuallyHiddenCss();
    initTheme();
    renderHeroDate();
    renderSky();
    renderStats();
    renderHeroLive(true);
    tickUpdated();
    setInterval(tickUpdated, 30000);
    setInterval(function () { renderHeroLive(); }, reduceMotion ? 30000 : 1000);
    initEvents();
    initSubscribePicker();
    const st = readState();
    initDepth();
    if (st.e || st.lab !== "all" || st.type !== "all" || st.status !== "all" || st.view === "month" || st.tab || st.p > 1) {
      render();
    } else {
      observeDepth();
    }
    if (st.e) openModal(st.e, { push: false });
    hydrateFromApi().then(function (ok) {
      if (!ok) return;
      tickUpdated();
      renderSky();
      initSubscribePicker();
      renderFeatured();
      render();
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
