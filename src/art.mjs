/** Deterministic abstract marks + hero collage SVGs. No logos. */

export function hashId(s) {
  let h = 2166136261;
  for (let i = 0; i < String(s).length; i++) {
    h ^= String(s).charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const PAL = {
  released: { bg: "#1a1917", a: "#4a4742", b: "#efe8df", c: "#2c2a27", d: "#f6f5f3" },
  upcoming: { bg: "#e7e1d7", a: "#171614", b: "#f6f5f3", c: "#8a857c", d: "#2a2724" },
  rumor: { bg: "#2a2724", a: "#efe8df", b: "#171614", c: "#6d6962", d: "#f3f1ee" },
};

function grainFilter(id) {
  return `<filter id="${id}" x="-20%" y="-20%" width="140%" height="140%">
    <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="3" seed="4" result="n"/>
    <feColorMatrix in="n" type="saturate" values="0" result="g"/>
    <feComponentTransfer in="g" result="gg"><feFuncA type="table" tableValues="0 0.55"/></feComponentTransfer>
    <feBlend in="SourceGraphic" in2="gg" mode="multiply"/>
  </filter>`;
}

export function markSvg(id, status = "released") {
  const h = hashId(id);
  const p = PAL[status] || PAL.released;
  const v = h % 6;
  const fid = "g" + (h % 9973);
  const rot = (h % 24) - 12;
  let inner = "";
  if (v === 0) {
    inner = `<circle cx="70" cy="80" r="70" fill="${p.a}"/>
      <circle cx="130" cy="50" r="42" fill="${p.b}"/>
      <circle cx="40" cy="30" r="18" fill="${p.c}"/>
      <path d="M-10 130h180" stroke="${p.d}" stroke-width="18"/>`;
  } else if (v === 1) {
    const widths = [18, 32, 12, 44, 22, 14, 28];
    let x = 0;
    inner = widths
      .map((w, i) => {
        const bar = `<rect x="${x}" y="${(h >> i) % 40}" width="${w}" height="${120 - ((h >> i) % 40)}" fill="${i % 3 === 0 ? p.a : i % 3 === 1 ? p.b : p.c}"/>`;
        x += w + 8;
        return bar;
      })
      .join("");
  } else if (v === 2) {
    inner = `<rect x="-20" y="20" width="140" height="140" rx="70" fill="${p.a}" transform="rotate(${rot} 50 90)"/>
      <circle cx="130" cy="30" r="36" fill="${p.b}"/>
      <rect x="90" y="90" width="80" height="50" rx="8" fill="${p.c}"/>`;
  } else if (v === 3) {
    inner = `<path d="M0 0h200L80 160H0z" fill="${p.a}"/>
      <path d="M200 0v160H70z" fill="${p.c}"/>
      <circle cx="100" cy="70" r="28" fill="${p.b}"/>`;
  } else if (v === 4) {
    inner = `<circle cx="80" cy="80" r="68" fill="none" stroke="${p.a}" stroke-width="16"/>
      <circle cx="80" cy="80" r="42" fill="none" stroke="${p.b}" stroke-width="10"/>
      <circle cx="80" cy="80" r="14" fill="${p.a}"/>
      <path d="M80 80L80 18" stroke="${p.d}" stroke-width="8" stroke-linecap="round"/>`;
  } else {
    inner = `<rect x="8" y="18" width="70" height="90" rx="16" fill="${p.a}"/>
      <rect x="50" y="48" width="90" height="80" rx="16" fill="${p.b}"/>
      <rect x="100" y="8" width="50" height="50" rx="12" fill="${p.c}"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>${grainFilter(fid)}</defs>
    <rect width="200" height="160" fill="${p.bg}"/>
    <g filter="url(#${fid})">${inner}</g>
  </svg>`;
}

export function heroDiscSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 560" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      ${grainFilter("hd")}
      <radialGradient id="sun" cx="46%" cy="42%" r="54%">
        <stop offset="0%" stop-color="#f6f5f3"/>
        <stop offset="55%" stop-color="#d8d0c6"/>
        <stop offset="100%" stop-color="#b7b0a6"/>
      </radialGradient>
    </defs>
    <rect width="360" height="560" fill="#efe8df"/>
    <g filter="url(#hd)">
      <circle class="glow" cx="180" cy="280" r="168" fill="url(#sun)"/>
      <circle cx="180" cy="280" r="168" fill="none" stroke="#171614" stroke-width="8" opacity="0.12"/>
      <circle cx="70" cy="120" r="44" fill="#171614" opacity="0.28"/>
      <circle cx="280" cy="430" r="70" fill="#f6f5f3" opacity="0.95"/>
      <circle cx="300" cy="150" r="16" fill="#171614"/>
    </g>
  </svg>`;
}

export function heroOrbitsSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>${grainFilter("ho")}</defs>
    <rect width="320" height="180" fill="#242220"/>
    <g class="orbit" filter="url(#ho)">
      <circle cx="160" cy="90" r="28" fill="#efe8df"/>
      <circle cx="160" cy="90" r="52" fill="none" stroke="#efe8df" stroke-width="10" stroke-dasharray="80 40"/>
      <circle cx="160" cy="90" r="76" fill="none" stroke="#8a857c" stroke-width="12" stroke-dasharray="120 70" stroke-linecap="round"/>
      <circle cx="160" cy="90" r="100" fill="none" stroke="#f6f5f3" stroke-width="6" stroke-dasharray="20 28" opacity="0.7"/>
    </g>
  </svg>`;
}

export function heroBarsSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 520 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>${grainFilter("hb")}</defs>
    <rect width="520" height="160" fill="#efe8df"/>
    <g filter="url(#hb)">
      <rect x="0" y="28" width="520" height="18" fill="#171614"/>
      <rect x="0" y="62" width="340" height="22" fill="#8a857c"/>
      <rect x="0" y="100" width="200" height="14" fill="#171614" opacity="0.55"/>
      <rect x="360" y="58" width="80" height="30" rx="6" fill="#171614"/>
      <circle cx="480" cy="74" r="16" fill="#171614"/>
    </g>
  </svg>`;
}

export function heroSealSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>${grainFilter("hs")}</defs>
    <rect width="200" height="160" fill="#171614"/>
    <g filter="url(#hs)">
      <circle cx="100" cy="80" r="52" fill="#efe8df"/>
      <circle cx="100" cy="80" r="38" fill="none" stroke="#171614" stroke-width="6"/>
      <circle cx="100" cy="80" r="22" fill="#2a2724"/>
    </g>
  </svg>`;
}

export function heroVisualHtml(day, my, extras = {}) {
  const d = String(day).padStart(2, "0");
  const latest = extras.latestHtml || heroOrbitsSvg();
  const conference = extras.conferenceHtml || heroBarsSvg();
  return `<div class="hero-visual">
    <div class="hv-bento">
      <div class="hv-cell hv-disc" aria-hidden="true">${heroDiscSvg()}</div>
      <div class="hv-cell hv-latest" id="hero-latest">${latest}</div>
      <div class="hv-cell hv-date" id="hero-date"><span class="hv-meta">${my}</span><span class="hv-day">${d}</span></div>
      <div class="hv-cell hv-conf" id="hero-conference">${conference}</div>
      <div class="hv-cell hv-seal" aria-hidden="true">${heroSealSvg()}</div>
    </div>
  </div>`;
}
