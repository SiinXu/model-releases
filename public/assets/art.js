/* Observatory art: deterministic SVG star plates and the hero sky dial.
   Shared by the build (evaluated in Node) and the browser (window.MRArt).
   Self-made vector art, no external assets. Palette: champagne, moon silver,
   smoked rose on warm obsidian. No blue or purple. */
(function (root) {
  "use strict";
  var C = {
    night: "#0f0d0c",
    night2: "#1a1714",
    champagne: "#e8cf9c",
    champagneHi: "#fff3da",
    silver: "#d8d3ca",
    silverHi: "#f7f4ee",
    rose: "#cf9f96",
    roseHi: "#f4dcd5",
    ember: "#b9895a",
  };
  var uid = 0;
  function hashId(s) {
    var h = 2166136261;
    s = String(s);
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function f(n) { return Math.round(n * 10) / 10; }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function tone(status, type) {
    if (type === "event" || type === "keynote") return { a: C.silver, hi: C.silverHi, b: C.champagne };
    if (type === "deprecation") return { a: C.rose, hi: C.roseHi, b: C.silver };
    if (type === "paper" || type === "price") return { a: C.silver, hi: C.silverHi, b: C.rose };
    if (type === "weights" || type === "benchmark") return { a: C.champagne, hi: C.champagneHi, b: C.silver };
    if (status === "upcoming") return { a: C.silver, hi: C.silverHi, b: C.champagne };
    if (status === "rumor") return { a: C.rose, hi: C.roseHi, b: C.ember };
    return { a: C.champagne, hi: C.champagneHi, b: C.rose };
  }
  function spikes(x, y, r, color, op) {
    var l = r * 4.2, w = r * 0.32;
    return '<path d="M' + f(x) + " " + f(y - l) + "L" + f(x + w) + " " + f(y) + "L" + f(x) + " " + f(y + l) + "L" + f(x - w) + " " + f(y) + 'Z" fill="' + color + '" opacity="' + op + '"/>' +
      '<path d="M' + f(x - l) + " " + f(y) + "L" + f(x) + " " + f(y + w) + "L" + f(x + l) + " " + f(y) + "L" + f(x) + " " + f(y - w) + 'Z" fill="' + color + '" opacity="' + op + '"/>';
  }

  /* Star plate for a card: nebula, dust, constellation, lead star. */
  function emblem(id, status, type) {
    var h = hashId(id);
    var r = rng(h);
    var p = tone(status, type);
    var k = "p" + (h % 99991) + "x" + (uid++);
    var nx = 40 + r() * 120, ny = 30 + r() * 100;
    var mx = 200 - nx * 0.6, my = 160 - ny * 0.7;
    var s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">';
    s += "<defs>" +
      '<radialGradient id="' + k + 'n" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="' + p.a + '" stop-opacity=".55"/><stop offset=".45" stop-color="' + p.a + '" stop-opacity=".16"/><stop offset="1" stop-color="' + p.a + '" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="' + k + 'm" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="' + p.b + '" stop-opacity=".32"/><stop offset="1" stop-color="' + p.b + '" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="' + k + 'g" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="' + p.hi + '"/><stop offset=".18" stop-color="' + p.a + '" stop-opacity=".9"/><stop offset=".5" stop-color="' + p.a + '" stop-opacity=".18"/><stop offset="1" stop-color="' + p.a + '" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="' + k + 'v" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d1916"/><stop offset="1" stop-color="' + C.night + '"/></linearGradient>' +
      '<radialGradient id="' + k + 'p" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="' + p.hi + '"/><stop offset=".55" stop-color="' + p.a + '"/><stop offset="1" stop-color="#3a3029"/></radialGradient>' +
      "</defs>";
    s += '<rect width="200" height="160" fill="url(#' + k + 'v)"/>';
    s += '<ellipse cx="' + f(nx) + '" cy="' + f(ny) + '" rx="' + f(80 + r() * 40) + '" ry="' + f(55 + r() * 30) + '" fill="url(#' + k + 'n)" transform="rotate(' + f(r() * 60 - 30) + " " + f(nx) + " " + f(ny) + ')"/>';
    s += '<ellipse cx="' + f(mx) + '" cy="' + f(my) + '" rx="' + f(60 + r() * 30) + '" ry="' + f(40 + r() * 20) + '" fill="url(#' + k + 'm)"/>';
    var dust = "";
    for (var i = 0; i < 34; i++) {
      var dx = r() * 200, dy = r() * 160, dr = r() < 0.85 ? 0.35 + r() * 0.5 : 0.9 + r() * 0.6;
      dust += '<circle cx="' + f(dx) + '" cy="' + f(dy) + '" r="' + f(dr) + '" fill="' + (r() < 0.7 ? "#f3ede3" : p.hi) + '" opacity="' + f(0.25 + r() * 0.6) + '"/>';
    }
    s += dust;
    if (type === "event") {
      var px = 100 + (r() - 0.5) * 70, py = 80 + (r() - 0.5) * 30, pr = 20 + r() * 16, tilt = -34 + r() * 40;
      var lit = r() < 0.5 ? C.champagne : C.rose;
      s += '<circle cx="' + f(px - pr * 2.4 + r() * pr * 4.8) + '" cy="' + f(py - pr * 1.6) + '" r="' + f(40 + r() * 30) + '" fill="url(#' + k + 'm)"/>';
      s = s.replace('stop-color="' + p.b + '" stop-opacity=".32"', 'stop-color="' + lit + '" stop-opacity=".42"');
      s += '<circle cx="' + f(px) + '" cy="' + f(py) + '" r="' + f(pr * 2.2) + '" fill="url(#' + k + 'g)" opacity=".55"/>';
      s += '<g transform="rotate(' + f(tilt) + " " + f(px) + " " + f(py) + ')">' +
        '<path d="M' + f(px - pr * 2) + " " + f(py) + "A" + f(pr * 2) + " " + f(pr * 0.5) + " 0 0 1 " + f(px + pr * 2) + " " + f(py) + '" fill="none" stroke="' + p.b + '" stroke-width="3" opacity=".55"/>' +
        '<circle cx="' + f(px) + '" cy="' + f(py) + '" r="' + f(pr) + '" fill="url(#' + k + 'p)"/>' +
        '<path d="M' + f(px - pr * 2) + " " + f(py) + "A" + f(pr * 2) + " " + f(pr * 0.5) + " 0 0 0 " + f(px + pr * 2) + " " + f(py) + '" fill="none" stroke="' + p.hi + '" stroke-width="3.2"/>' +
        "</g>";
      var mo = r() * Math.PI * 2;
      s += '<circle cx="' + f(px + Math.cos(mo) * pr * 2.6) + '" cy="' + f(py + Math.sin(mo) * pr * 1.4) + '" r="4" fill="' + C.champagne + '"/>';
      return s + "</svg>";
    }
    var gx, gy, ii;
    if (type === "keynote") {
      // stage spotlight falling on a small lit disc
      gx = 70 + r() * 60;
      s += '<path d="M' + f(gx - 6) + ' -10L' + f(gx + 6) + ' -10L' + f(gx + 46) + ' 128L' + f(gx - 46) + ' 128Z" fill="url(#' + k + 'n)" opacity=".9"/>';
      s += '<ellipse cx="' + f(gx) + '" cy="128" rx="48" ry="9" fill="' + p.hi + '" opacity=".28"/>';
      s += '<ellipse cx="' + f(gx) + '" cy="128" rx="22" ry="4" fill="' + p.hi + '" opacity=".7"/>';
      s += '<circle cx="' + f(gx) + '" cy="96" r="12" fill="url(#' + k + 'p)"/>';
      return s + "</svg>";
    }
    if (type === "deprecation") {
      // eclipse: dark disc with a corona, a model going dark
      gx = 100 + (r() - 0.5) * 50; gy = 80 + (r() - 0.5) * 24;
      s += '<circle cx="' + f(gx) + '" cy="' + f(gy) + '" r="54" fill="url(#' + k + 'g)"/>';
      s += '<circle cx="' + f(gx) + '" cy="' + f(gy) + '" r="25" fill="none" stroke="' + p.hi + '" stroke-width="2.2" stroke-opacity=".85"/>';
      s += '<circle cx="' + f(gx + 3) + '" cy="' + f(gy - 2) + '" r="24" fill="#120f0d"/>';
      s += spikes(gx - 20, gy + 14, 2, p.hi, 0.7);
      return s + "</svg>";
    }
    if (type === "paper") {
      // comet: a bright head with a long tail
      gx = 120 + r() * 40; gy = 40 + r() * 40;
      var tl = 110 + r() * 40, ta = Math.PI * (0.82 + r() * 0.16);
      var tx = gx + Math.cos(ta) * tl, ty = gy - Math.sin(ta) * tl * -0.55;
      s += '<path d="M' + f(gx) + " " + f(gy - 6) + "L" + f(tx) + " " + f(ty - 16) + "L" + f(tx) + " " + f(ty + 16) + "L" + f(gx) + " " + f(gy + 6) + 'Z" fill="url(#' + k + 'n)"/>';
      s += '<path d="M' + f(gx) + " " + f(gy - 2) + "L" + f(tx) + " " + f(ty) + "L" + f(gx) + " " + f(gy + 2) + 'Z" fill="' + p.hi + '" opacity=".55"/>';
      s += '<circle cx="' + f(gx) + '" cy="' + f(gy) + '" r="22" fill="url(#' + k + 'g)"/><circle cx="' + f(gx) + '" cy="' + f(gy) + '" r="4" fill="#fffaf0"/>';
      return s + "</svg>";
    }
    if (type === "benchmark") {
      // light curve: stars climbing an arc, the brightest at the top
      var steps = 6, base = 128, path = "";
      for (ii = 0; ii < steps; ii++) {
        var bx = 30 + ii * 28, by = base - Math.pow(ii / (steps - 1), 1.6) * 88 - r() * 6;
        path += (ii ? "L" : "M") + f(bx) + " " + f(by);
        if (ii < steps - 1) s += '<circle cx="' + f(bx) + '" cy="' + f(by) + '" r="' + f(1.6 + ii * 0.35) + '" fill="' + p.hi + '"/>';
        else { s += '<circle cx="' + f(bx) + '" cy="' + f(by) + '" r="30" fill="url(#' + k + 'g)"/>' + spikes(bx, by, 4, p.hi, 0.9) + '<circle cx="' + f(bx) + '" cy="' + f(by) + '" r="4" fill="#fffaf0"/>'; }
      }
      s = s.replace("</defs>", "</defs>");
      s += '<path d="' + path + '" fill="none" stroke="' + p.hi + '" stroke-opacity=".4" stroke-width="1" stroke-dasharray="3 4"/>';
      return s + "</svg>";
    }
    if (type === "price") {
      // binary pair on a shared orbit
      gx = 100 + (r() - 0.5) * 40; gy = 80;
      s += '<ellipse cx="' + f(gx) + '" cy="' + f(gy) + '" rx="46" ry="16" fill="none" stroke="' + p.hi + '" stroke-opacity=".45" stroke-width="1.2" transform="rotate(-14 ' + f(gx) + " " + gy + ')"/>';
      s += '<circle cx="' + f(gx - 44) + '" cy="' + f(gy + 10) + '" r="20" fill="url(#' + k + 'g)"/><circle cx="' + f(gx - 44) + '" cy="' + f(gy + 10) + '" r="4.5" fill="#fffaf0"/>';
      s += '<circle cx="' + f(gx + 44) + '" cy="' + f(gy - 10) + '" r="14" fill="url(#' + k + 'g)" opacity=".8"/><circle cx="' + f(gx + 44) + '" cy="' + f(gy - 10) + '" r="3" fill="' + C.champagne + '"/>';
      return s + "</svg>";
    }
    if (type === "weights") {
      // open cluster: a loose swarm of young stars
      gx = 100 + (r() - 0.5) * 40; gy = 80 + (r() - 0.5) * 20;
      s += '<circle cx="' + f(gx) + '" cy="' + f(gy) + '" r="60" fill="url(#' + k + 'g)" opacity=".35"/>';
      for (ii = 0; ii < 22; ii++) {
        var ca = r() * Math.PI * 2, cr2 = Math.pow(r(), 0.7) * 46;
        var sx = gx + Math.cos(ca) * cr2 * 1.2, sy = gy + Math.sin(ca) * cr2 * 0.85, sr = 0.9 + r() * 2;
        s += '<circle cx="' + f(sx) + '" cy="' + f(sy) + '" r="' + f(sr) + '" fill="' + (r() < 0.6 ? p.hi : "#fffaf0") + '"/>';
        if (sr > 2.4) s += '<circle cx="' + f(sx) + '" cy="' + f(sy) + '" r="' + f(sr * 4) + '" fill="url(#' + k + 'g)" opacity=".6"/>';
      }
      return s + "</svg>";
    }
    var n = 5 + Math.floor(r() * 3);
    var pts = [];
    var cx = 100, cy = 80;
    for (var j = 0; j < n; j++) {
      var ang = (j / n) * Math.PI * 2 + r() * 0.9;
      var rad = 18 + r() * 26;
      pts.push([cx + Math.cos(ang) * rad * 1.3, cy + Math.sin(ang) * rad * 1.05]);
    }
    pts.sort(function (a, b) { return a[0] - b[0]; });
    var line = pts.map(function (q, i2) { return (i2 ? "L" : "M") + f(q[0]) + " " + f(q[1]); }).join("");
    s += '<path d="' + line + '" fill="none" stroke="' + p.hi + '" stroke-width=".9" stroke-opacity=".42"' + (status === "rumor" ? ' stroke-dasharray="2 4"' : "") + "/>";
    var lead = Math.floor(r() * n);
    for (var q = 0; q < n; q++) {
      if (q === lead) continue;
      s += '<circle cx="' + f(pts[q][0]) + '" cy="' + f(pts[q][1]) + '" r="' + f(1.4 + r() * 1.4) + '" fill="' + p.hi + '"/>';
    }
    var L = pts[lead];
    s += '<circle cx="' + f(L[0]) + '" cy="' + f(L[1]) + '" r="34" fill="url(#' + k + 'g)"/>';
    if (status === "upcoming") {
      s += '<circle cx="' + f(L[0]) + '" cy="' + f(L[1]) + '" r="13" fill="none" stroke="' + p.hi + '" stroke-width="1.4" stroke-opacity=".75" stroke-dasharray="1.5 3.5"/>';
      s += '<circle cx="' + f(L[0]) + '" cy="' + f(L[1]) + '" r="5" fill="' + C.night + '" stroke="' + p.hi + '" stroke-width="2"/>';
    } else if (status === "rumor") {
      s += '<circle cx="' + f(L[0]) + '" cy="' + f(L[1]) + '" r="18" fill="url(#' + k + 'g)" opacity=".8"/>';
      s += '<circle cx="' + f(L[0]) + '" cy="' + f(L[1]) + '" r="3.5" fill="' + p.hi + '" opacity=".85"/>';
    } else {
      s += spikes(L[0], L[1], 4.4, p.hi, 0.9);
      s += '<circle cx="' + f(L[0]) + '" cy="' + f(L[1]) + '" r="4.2" fill="#fffaf0"/>';
    }
    return s + "</svg>";
  }

  /* Hero sky dial: a rolling 12-month star wheel with today at the top.
     opts: { today: "YYYY-MM-DD", label: function(e) -> string|undefined } */
  function ymdToDays(s) {
    var a = String(s).split("-").map(Number);
    return Date.UTC(a[0], a[1] - 1, a[2]) / 86400000;
  }
  function sky(entries, opts) {
    opts = opts || {};
    var today = opts.today;
    var T = ymdToDays(today);
    var W = 640, c = 320, R = 292;
    var r = rng(hashId("observatory"));
    var k = "sky" + (uid++);
    var labs = [];
    function onSky(e) { return e && (e.type === "model" || e.type === "event" || e.type === "keynote" || e.type === "weights" || !e.type); }
    function isEventish(e) { return e.type === "event" || e.type === "keynote"; }
    entries = (entries || []).filter(onSky);
    entries.forEach(function (e) { if (!isEventish(e) && labs.indexOf(e.lab) < 0) labs.push(e.lab); });
    labs.sort();
    function pos(e) {
      var days = ymdToDays(e.date) - T;
      if (days < -182 || days > 182) return null;
      var a = (days / 365) * Math.PI * 2 - Math.PI / 2;
      var band;
      if (isEventish(e)) band = 104;
      else {
        var li = labs.indexOf(e.lab);
        band = 140 + (labs.length > 1 ? (li / (labs.length - 1)) : 0.5) * 118;
      }
      var j = ((hashId(e.id) % 1000) / 1000 - 0.5) * 10;
      return { x: c + Math.cos(a) * (band + j), y: c + Math.sin(a) * (band + j), a: a };
    }
    var s = '<svg class="sky-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + " " + W + '" aria-hidden="true" focusable="false">';
    s += "<defs>" +
      '<radialGradient id="' + k + 'core" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#2a231d"/><stop offset=".62" stop-color="#16130f"/><stop offset="1" stop-color="#0f0d0c" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="' + k + 'hz1" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="' + C.champagne + '" stop-opacity=".30"/><stop offset="1" stop-color="' + C.champagne + '" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="' + k + 'hz2" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="' + C.rose + '" stop-opacity=".22"/><stop offset="1" stop-color="' + C.rose + '" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="' + k + 'glow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#fff6e2"/><stop offset=".2" stop-color="' + C.champagne + '" stop-opacity=".8"/><stop offset="1" stop-color="' + C.champagne + '" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="' + k + 'sglow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="' + C.silverHi + '" stop-opacity=".9"/><stop offset="1" stop-color="' + C.silver + '" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="' + k + 'rglow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="' + C.roseHi + '" stop-opacity=".9"/><stop offset="1" stop-color="' + C.rose + '" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="' + k + 'beam" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="' + C.champagne + '" stop-opacity="0"/><stop offset="1" stop-color="' + C.champagne + '" stop-opacity=".34"/></linearGradient>' +
      '<linearGradient id="' + k + 'hand" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="' + C.champagne + '" stop-opacity=".1"/><stop offset="1" stop-color="#fff3da"/></linearGradient>' +
      "</defs>";
    s += '<circle cx="' + c + '" cy="' + c + '" r="' + (R + 24) + '" fill="url(#' + k + 'core)"/>';
    s += '<ellipse class="sky-haze sky-haze-a" cx="' + (c + 70) + '" cy="' + (c - 60) + '" rx="230" ry="150" fill="url(#' + k + 'hz1)"/>';
    s += '<ellipse class="sky-haze sky-haze-b" cx="' + (c - 90) + '" cy="' + (c + 90) + '" rx="210" ry="130" fill="url(#' + k + 'hz2)"/>';
    // dust field
    var dust = "";
    for (var i = 0; i < 190; i++) {
      var ang = r() * Math.PI * 2, rad = Math.sqrt(r()) * (R + 10);
      var x = c + Math.cos(ang) * rad, y = c + Math.sin(ang) * rad;
      var big = r() < 0.08;
      dust += '<circle' + (big ? ' class="tw tw' + (i % 3) + '"' : "") + ' cx="' + f(x) + '" cy="' + f(y) + '" r="' + f(big ? 1.3 + r() : 0.4 + r() * 0.6) + '" fill="#f6efe2" opacity="' + f(0.2 + r() * 0.55) + '"/>';
    }
    s += '<g class="sky-dust">' + dust + "</g>";
    // orbit rings (illustration strokes, low contrast)
    var rings = "";
    [104, 140, 199, 258].forEach(function (rr, i) {
      rings += '<circle cx="' + c + '" cy="' + c + '" r="' + rr + '" fill="none" stroke="#f3e6cc" stroke-opacity="' + (i === 0 ? 0.16 : 0.08) + '" stroke-width="1"' + (i === 0 ? ' stroke-dasharray="2 6"' : "") + "/>";
    });
    s += rings;
    // rotating outer bezel
    var bez = "";
    for (var b = 0; b < 180; b++) {
      var ba = (b / 180) * Math.PI * 2;
      var len = b % 15 === 0 ? 10 : b % 5 === 0 ? 6 : 3;
      bez += '<line x1="' + f(c + Math.cos(ba) * R) + '" y1="' + f(c + Math.sin(ba) * R) + '" x2="' + f(c + Math.cos(ba) * (R - len)) + '" y2="' + f(c + Math.sin(ba) * (R - len)) + '" stroke="#efdcb8" stroke-opacity="' + (b % 15 === 0 ? 0.55 : 0.22) + '" stroke-width="' + (b % 15 === 0 ? 1.4 : 1) + '"/>';
    }
    s += '<g class="sky-bezel">' + bez + "</g>";
    // month numerals on the rolling wheel
    var tp = String(today).split("-").map(Number);
    var months = "";
    for (var m = -6; m <= 6; m++) {
      var dt = new Date(Date.UTC(tp[0], tp[1] - 1 + m, 1));
      var mdays = dt.getTime() / 86400000 - T;
      if (mdays < -182 || mdays > 182) continue;
      var ma = (mdays / 365) * Math.PI * 2 - Math.PI / 2;
      var mx = c + Math.cos(ma) * (R - 24), my = c + Math.sin(ma) * (R - 24);
      months += '<circle cx="' + f(c + Math.cos(ma) * (R - 12)) + '" cy="' + f(c + Math.sin(ma) * (R - 12)) + '" r="2" fill="' + C.champagne + '" opacity=".8"/>';
      months += '<text x="' + f(mx) + '" y="' + f(my) + '" text-anchor="middle" dominant-baseline="central" class="sky-month">' + String(dt.getUTCMonth() + 1).padStart(2, "0") + "</text>";
    }
    s += months;
    // light beam toward the future, today hand
    s += '<g class="sky-beam"><path d="M' + c + " " + c + "L" + f(c + Math.cos(-Math.PI / 2 - 0.02) * R) + " " + f(c + Math.sin(-Math.PI / 2 - 0.02) * R) + "A" + R + " " + R + " 0 0 1 " + f(c + Math.cos(-Math.PI / 2 + 0.55) * R) + " " + f(c + Math.sin(-Math.PI / 2 + 0.55) * R) + 'Z" fill="url(#' + k + 'beam)" opacity=".55"/></g>';
    s += '<rect class="sky-hand" x="' + (c - 1) + '" y="' + (c - R + 4) + '" width="2" height="' + (R - 70) + '" rx="1" fill="url(#' + k + 'hand)"/>';
    s += '<circle cx="' + c + '" cy="' + (c - R + 4) + '" r="5" fill="#fff3da"/><circle class="sky-pulse" cx="' + c + '" cy="' + (c - R + 4) + '" r="16" fill="url(#' + k + 'glow)"/>';
    // constellations: same-lab released models in date order
    var byLab = {};
    (entries || []).forEach(function (e) {
      if (isEventish(e) || e.type === "weights" || e.undated || e.status !== "released") return;
      var p = pos(e);
      if (!p) return;
      (byLab[e.lab] = byLab[e.lab] || []).push({ e: e, p: p });
    });
    var lines = "";
    Object.keys(byLab).forEach(function (lab) {
      var list = byLab[lab].sort(function (a, b) { return a.e.date < b.e.date ? -1 : 1; });
      if (list.length < 2) return;
      lines += '<path d="' + list.map(function (q, i3) { return (i3 ? "L" : "M") + f(q.p.x) + " " + f(q.p.y); }).join("") + '" fill="none" stroke="' + C.champagne + '" stroke-opacity=".28" stroke-width="1"/>';
    });
    s += lines;
    // stars
    var stars = "", labels = "", pending = [];
    (entries || []).forEach(function (e) {
      if (e.undated) return;
      var p = pos(e);
      if (!p) return;
      var x = f(p.x), y = f(p.y);
      if (e.type === "weights") {
        stars += '<circle cx="' + x + '" cy="' + y + '" r="9" fill="url(#' + k + 'glow)" opacity=".45"/><circle cx="' + f(p.x - 2) + '" cy="' + f(p.y + 1) + '" r="1.2" fill="#fffaf0"/><circle cx="' + f(p.x + 2) + '" cy="' + f(p.y - 1.5) + '" r="1.2" fill="#fffaf0"/><circle cx="' + f(p.x + 1) + '" cy="' + f(p.y + 2.5) + '" r="1" fill="#fffaf0"/>';
      } else if (isEventish(e)) {
        stars += '<circle cx="' + x + '" cy="' + y + '" r="16" fill="url(#' + k + 'sglow)" opacity=".5"/>' +
          '<circle cx="' + x + '" cy="' + y + '" r="5.5" fill="' + C.silver + '"/>' +
          '<ellipse cx="' + x + '" cy="' + y + '" rx="11" ry="3.4" fill="none" stroke="' + C.champagne + '" stroke-width="1.3" transform="rotate(-20 ' + x + " " + y + ')"/>';
      } else if (e.status === "upcoming") {
        stars += '<circle class="tw tw1" cx="' + x + '" cy="' + y + '" r="14" fill="url(#' + k + 'sglow)" opacity=".7"/><circle cx="' + x + '" cy="' + y + '" r="4.5" fill="#15120f" stroke="' + C.silverHi + '" stroke-width="1.6"/>';
      } else if (e.status === "rumor") {
        stars += '<circle cx="' + x + '" cy="' + y + '" r="15" fill="url(#' + k + 'rglow)" opacity=".75"/><circle cx="' + x + '" cy="' + y + '" r="2.6" fill="' + C.roseHi + '"/>';
      } else {
        var recent = ymdToDays(e.date) >= T - 21;
        stars += '<circle cx="' + x + '" cy="' + y + '" r="' + (recent ? 20 : 13) + '" fill="url(#' + k + 'glow)" opacity="' + (recent ? 0.9 : 0.6) + '"/>';
        if (recent) stars += spikes(p.x, p.y, 2.6, "#fff3da", 0.75);
        stars += '<circle cx="' + x + '" cy="' + y + '" r="' + (recent ? 2.8 : 2) + '" fill="#fffaf0"/>';
      }
      var lab = opts.label ? opts.label(e) : "";
      if (lab) pending.push({ text: lab, x: p.x, y: p.y, right: Math.cos(p.a) >= -0.15 });
    });
    // place labels without collisions: same side, at least 26 units apart vertically
    pending.sort(function (a, b) { return a.y - b.y; });
    var placed = [];
    pending.forEach(function (L) {
      var y = L.y + 4;
      for (var tries = 0; tries < 12; tries++) {
        var clash = placed.some(function (q) { return q.right === L.right && Math.abs(q.y - y) < 26; });
        if (!clash) break;
        y += 26;
      }
      placed.push({ right: L.right, y: y });
      var lx = L.x + (L.right ? 14 : -14);
      if (Math.abs(y - (L.y + 4)) > 6) {
        labels += '<path d="M' + f(L.x) + " " + f(L.y) + "L" + f(lx) + " " + f(y - 4) + '" stroke="#f3e6cc" stroke-opacity=".35" stroke-width="1" fill="none"/>';
      }
      labels += '<text class="sky-label" x="' + f(lx) + '" y="' + f(y) + '" text-anchor="' + (L.right ? "start" : "end") + '">' + esc(L.text) + "</text>";
    });
    s += '<g class="sky-stars">' + stars + "</g>" + labels;
    s += '<circle cx="' + c + '" cy="' + c + '" r="74" fill="#120f0d" opacity=".82"/>';
    s += '<circle cx="' + c + '" cy="' + c + '" r="74" fill="url(#' + k + 'hz1)" opacity=".5"/>';
    return s + "</svg>";
  }

  /* Hero sky with the handful of entries worth naming: latest release,
     anything in progress, the next conference and the next dated model. */
  function heroSky(entries, today) {
    var list = (entries || []).filter(function (e) { return e && e.date && !e.undated; });
    var asc = function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; };
    var named = {};
    var latest = list.filter(function (e) { return e.type === "model" && e.status === "released" && e.date <= today; }).sort(asc).pop();
    if (latest) named[latest.id] = 1;
    list.forEach(function (e) { if (e.type === "event" && e.date <= today && (e.endDate || e.date) >= today) named[e.id] = 1; });
    var conf = list.filter(function (e) { return e.type === "event" && e.date > today; }).sort(asc)[0];
    if (conf) named[conf.id] = 1;
    var next = list.filter(function (e) { return e.type === "model" && e.status === "upcoming" && e.date >= today; }).sort(asc)[0];
    if (next) named[next.id] = 1;
    return sky(entries, { today: today, label: function (e) { return named[e.id] ? e.name : ""; } });
  }

  var api = { emblem: emblem, sky: sky, heroSky: heroSky, hashId: hashId, colors: C };
  root.MRArt = api;
})(typeof window !== "undefined" ? window : globalThis);
