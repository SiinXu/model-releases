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
    if (mins < 60) return t("updatedMinutesAgo", { n: mins });
    const hours = Math.round(mins / 60);
    if (hours < 48) return t("updatedHoursAgo", { n: hours });
    return t("updatedDaysAgo", { n: Math.round(hours / 24) });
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

  /* Hero date (today, America/New_York conceptually already box-local) */
  function renderHeroDate() {
    const el = $("#hero-date");
    if (!el) return;
    const now = new Date();
    const months = S.months || [];
    el.innerHTML =
      '<span class="d">' + pad(now.getDate()) + "</span>" +
      '<span class="my">' + (months[now.getMonth()] || "") + " " + now.getFullYear() + "</span>";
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
    };
  }
  function writeState(partial, { push } = {}) {
    const cur = readState();
    const next = Object.assign({}, cur, partial);
    const u = new URL(location.href);
    for (const [k, v] of Object.entries({ lab: next.lab, type: next.type, status: next.status, view: next.view, e: next.e, month: next.month })) {
      if (!v || v === "all" || (k === "view" && v === "timeline") || (k === "e" && !v) || (k === "month" && !v)) u.searchParams.delete(k);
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

  function renderCards(list) {
    const root = $("#timeline");
    if (!root) return;
    root.hidden = false;
    const monthRoot = $("#month-view");
    if (monthRoot) monthRoot.hidden = true;

    if (!list.length) {
      root.innerHTML = '<p class="empty">' + escapeHtml(t("noResults")) + "</p>";
      return;
    }
    const months = S.months || [];
    const groups = [];
    for (const e of list) {
      const { y, m } = parseYMD(e.date);
      const key = y + "-" + pad(m);
      if (!groups.length || groups[groups.length - 1].key !== key) {
        groups.push({ key, y, m, items: [] });
      }
      groups[groups.length - 1].items.push(e);
    }
    root.innerHTML = groups.map((g) => {
      const title = (months[g.m - 1] || g.m) + " " + g.y;
      return (
        '<section class="month-group" aria-labelledby="m-' + g.key + '">' +
        "<h2 class=\"month-heading\" id=\"m-" + g.key + "\">" + escapeHtml(title) +
        "<small>" + g.items.length + "</small></h2>" +
        '<div class="stack">' + g.items.map(cardHtml).join("") + "</div></section>"
      );
    }).join("");
  }

  function cardHtml(e) {
    const d = formatCardDate(e.date);
    const badge = "badge badge-" + e.status;
    const statusLabel = e.status === "released" ? t("statusReleased") : e.status === "upcoming" ? t("statusUpcoming") : t("statusRumor");
    const typeLabel = e.type === "event" ? t("typeEvent") : t("typeModel");
    return (
      '<article class="card" data-id="' + escapeAttr(e.id) + '">' +
      '<a class="card-link" href="' + entryHref(e.id) + '" data-id="' + escapeAttr(e.id) + '"><span class="visually-hidden">' + escapeHtml(e.name) + "</span></a>" +
      '<div class="card-body"><div class="when"><span class="num">' + escapeHtml(d.num) + '</span><span class="mon">' + escapeHtml(d.mon) + "</span></div>" +
      '<div class="card-main"><div class="meta"><span>' + escapeHtml(labName(e.lab)) + "</span><span>" + escapeHtml(typeLabel) + '</span><span class="' + badge + '">' + escapeHtml(statusLabel) + "</span></div>" +
      "<h3>" + escapeHtml(e.name) + "</h3><p>" + escapeHtml(summaryOf(e)) + "</p></div></div></article>"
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
    const first = list[0] || entries[0];
    if (first) {
      const p = parseYMD(first.date);
      return { y: p.y, m: p.m };
    }
    const n = new Date();
    return { y: n.getFullYear(), m: n.getMonth() + 1 };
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
    const first = new Date(y, m - 1, 1);
    const lastDay = new Date(y, m, 0).getDate();
    // Monday-start
    let start = first.getDay() - 1;
    if (start < 0) start = 6;
    const today = new Date();
    const tY = today.getFullYear(), tM = today.getMonth() + 1, tD = today.getDate();

    const byDay = new Map();
    for (const e of list) {
      const p = parseYMD(e.date);
      if (p.y === y && p.m === m) {
        const k = p.d;
        if (!byDay.has(k)) byDay.set(k, []);
        byDay.get(k).push(e);
      }
    }

    let html = '<div class="month-nav">';
    html += '<button type="button" class="tool-btn" id="month-prev" aria-label="' + escapeAttr(t("monthPrev")) + '">‹</button>';
    html += "<h2>" + escapeHtml((months[m - 1] || m) + " " + y) + "</h2>";
    html += '<button type="button" class="tool-btn" id="month-next" aria-label="' + escapeAttr(t("monthNext")) + '">›</button>';
    html += "</div><table class=\"cal\"><thead><tr>";
    for (const w of weekdays) html += "<th>" + escapeHtml(w) + "</th>";
    html += "</tr></thead><tbody>";

    let day = 1 - start;
    for (let r = 0; r < 6; r++) {
      html += "<tr>";
      for (let c = 0; c < 7; c++, day++) {
        const inMonth = day >= 1 && day <= lastDay;
        const isToday = inMonth && y === tY && m === tM && day === tD;
        html += '<td class="' + (inMonth ? "" : "is-out") + (isToday ? " is-today" : "") + '">';
        if (inMonth) {
          html += '<div class="day-num">' + day + "</div>";
          const items = byDay.get(day) || [];
          for (const e of items) {
            html += '<button type="button" class="day-item" data-id="' + escapeAttr(e.id) + '">' + escapeHtml(e.name) + "</button>";
          }
        }
        html += "</td>";
      }
      html += "</tr>";
      if (day > lastDay && r >= 3) break;
    }
    html += "</tbody></table>";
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
    const typeLabel = e.type === "event" ? t("typeEvent") : t("typeModel");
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
      '<div class="meta"><span>' + escapeHtml(labName(e.lab)) + "</span><span>" + escapeHtml(typeLabel) + '</span><span class="badge badge-' + e.status + '">' + escapeHtml(statusLabel) + "</span></div>" +
      '<p class="lead">' + escapeHtml(summaryOf(e)) + "</p>" + note +
      "<dl class=\"kv\">" +
      "<dt>" + escapeHtml(t("updatedOn") === S.updatedOn ? (lang.startsWith("zh") ? d.mon : d.mon) : t("updatedOn")) + "</dt>" +
      "<dt>" + escapeHtml(d.mon) + "</dt><dd>" + escapeHtml(e.date + end) + (loc ? " · " + escapeHtml(loc) : "") + "</dd>" +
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
    const list = filtered();
    const count = $("#count-line");
    if (count) count.textContent = t("entriesCount", { n: list.length });
    if (st.view === "month") renderMonth(list);
    else renderCards(list);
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
        writeState({ [key]: value }, { push: true });
        render();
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

  /* visually-hidden helper if CSS missed it */
  function addVisuallyHiddenCss() {
    if (document.getElementById("vh-style")) return;
    const s = document.createElement("style");
    s.id = "vh-style";
    s.textContent = ".visually-hidden{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0;}";
    document.head.appendChild(s);
  }

  function init() {
    addVisuallyHiddenCss();
    initTheme();
    renderHeroDate();
    tickUpdated();
    setInterval(tickUpdated, 30000);
    initEvents();
    const st = readState();
    if (st.e || st.lab !== "all" || st.type !== "all" || st.status !== "all" || st.view === "month") {
      render();
    } else {
      // Static cards already in the HTML; still bind count
      const count = $("#count-line");
      if (count) count.textContent = t("entriesCount", { n: filtered().length });
    }
    // If landing with ?e=, open
    if (st.e) openModal(st.e, { push: false });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
