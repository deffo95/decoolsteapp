// Battle Madness: huidige beurt, wie heeft ingevuld, programma, stand en laatste uitslagen.
// De gegevens komen uit de Google-spreadsheet "BM 3.0 Homepage", via de Cloudflare Worker
// (push-worker/src/battle-madness.js), die ze omzet naar JSON en een minuut bewaart.

const BM_API_URL = "https://coolsteapp-push.kthnmj5r86.workers.dev/battle-madness";
const BM_SHEET_URL = "https://docs.google.com/spreadsheets/d/1AMQdyrVZioWfRwxre1OYrf-TSL8ESNAiJnyDYz4MhwA/edit";
const BM_CACHE_KEY = "battle-madness-cache-v1";
const REFRESH_MS = 60_000;

const content = document.getElementById("bm-content");
const statusEl = document.getElementById("bm-status");
document.getElementById("bm-sheet-link").href = BM_SHEET_URL;

const SEASON_ICONS = { lente: "🌱", zomer: "☀️", herfst: "🍂", winter: "❄️" };

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

function formatStand(n) {
  if (n === null || n === undefined) return "–";
  return n > 0 ? `+${n}` : String(n);
}

// "7-12" → "zondag 7 december" (jaar: de datum die het dichtst bij vandaag ligt)
function formatDeadline(text) {
  const m = /^(\d{1,2})-(\d{1,2})$/.exec(text || "");
  if (!m) return text || "";
  const now = new Date();
  const candidates = [-1, 0, 1].map(dy => new Date(now.getFullYear() + dy, m[2] - 1, +m[1]));
  const date = candidates.sort((a, b) => Math.abs(a - now) - Math.abs(b - now))[0];
  return date.toLocaleDateString("nl-NL", { weekday: "long", day: "numeric", month: "long" });
}

function daysUntil(text) {
  const m = /^(\d{1,2})-(\d{1,2})$/.exec(text || "");
  if (!m) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const candidates = [-1, 0, 1].map(dy => new Date(today.getFullYear() + dy, m[2] - 1, +m[1]));
  const date = candidates.sort((a, b) => Math.abs(a - today) - Math.abs(b - today))[0];
  return Math.round((date - today) / 86400000);
}

function seasonLabel(seizoen) {
  if (!seizoen) return "";
  return `${SEASON_ICONS[seizoen.toLowerCase()] || ""} ${seizoen}`.trim();
}

function sparkline(values) {
  const svgNS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("class", "bm-spark");
  svg.setAttribute("viewBox", "0 0 64 24");
  svg.setAttribute("aria-hidden", "true");
  if (values.length < 2) return svg;

  const lo = Math.min(-3, ...values), hi = Math.max(3, ...values);
  const x = i => 2 + (i * 60) / (values.length - 1);
  const y = v => 2 + ((hi - v) * 20) / (hi - lo);

  const zero = document.createElementNS(svgNS, "line");
  zero.setAttribute("x1", 2); zero.setAttribute("x2", 62);
  zero.setAttribute("y1", y(0)); zero.setAttribute("y2", y(0));
  zero.setAttribute("class", "bm-spark-zero");
  svg.appendChild(zero);

  const path = document.createElementNS(svgNS, "polyline");
  path.setAttribute("points", values.map((v, i) => `${x(i)},${y(v)}`).join(" "));
  path.setAttribute("class", "bm-spark-line");
  svg.appendChild(path);

  const last = document.createElementNS(svgNS, "circle");
  last.setAttribute("cx", x(values.length - 1));
  last.setAttribute("cy", y(values[values.length - 1]));
  last.setAttribute("r", 2.6);
  last.setAttribute("class", "bm-spark-dot");
  svg.appendChild(last);
  return svg;
}

function render(data) {
  const frag = document.createDocumentFragment();

  // --- Huidige beurt + wie heeft ingevuld ---
  const players = data.players || [];
  const ready = players.filter(p => p.ready).length;
  const hero = el("section", "agenda-card hero-card bm-hero");
  hero.append(el("div", "agenda-card-title", "Huidige beurt"));
  hero.append(el("h2", null, `Beurt ${data.beurt ?? "?"}`));
  if (data.deadline) {
    const days = daysUntil(data.deadline);
    const when = days === 0 ? " (vandaag!)" : days === 1 ? " (morgen)" : days > 1 ? ` (nog ${days} dagen)` : "";
    const line = el("div", "agenda-line");
    line.append(el("span", "icon", "⏰"), `Deadline ${formatDeadline(data.deadline)}${when}`);
    hero.append(line);
  }
  const progress = el("div", "bm-progress");
  const bar = el("div", "bm-progress-bar");
  bar.style.width = players.length ? `${(ready / players.length) * 100}%` : "0%";
  progress.append(bar);
  hero.append(progress, el("div", "bm-progress-label", `${ready} van ${players.length} hebben de beurt ingevuld`));
  frag.append(hero);

  const readyGrid = el("div", "bm-ready-grid");
  for (const p of players) {
    const chip = el("div", `bm-ready ${p.ready ? "is-ready" : "is-waiting"}`);
    chip.append(el("span", "bm-ready-icon", p.ready ? "✅" : "⏳"), el("span", "bm-ready-name", p.name),
      el("span", "bm-ready-state", p.ready ? "Ingevuld" : "Nog niet"));
    readyGrid.append(chip);
  }
  frag.append(readyGrid);

  // --- Programma ---
  if (data.programma && data.programma.battles?.length) {
    frag.append(el("div", "section-label", "Programma"));
    const card = el("section", "agenda-card bm-card");
    card.append(el("div", "agenda-card-title", data.programma.titel || "Volgende ronde"));
    for (const b of data.programma.battles) {
      const row = el("div", "bm-battle");
      row.append(el("span", "bm-battle-a", b.a), el("span", "bm-vs", "vs"), el("span", "bm-battle-b", b.b));
      card.append(row);
    }
    const meta = [data.programma.locatie && `📍 ${data.programma.locatie}`, seasonLabel(data.programma.seizoen)].filter(Boolean);
    if (meta.length) card.append(el("div", "bm-meta", meta.join("  ·  ")));
    frag.append(card);
  }

  // --- Stand ---
  if (data.stand?.length) {
    frag.append(el("div", "section-label", "Stand"));
    const card = el("section", "agenda-card bm-card bm-standings");
    let prev = null, rank = 0;
    data.stand.forEach((s, i) => {
      if (s.stand !== prev) rank = i + 1;
      prev = s.stand;
      const row = el("div", "bm-row");
      const standCls = s.stand > 0 ? "is-plus" : s.stand < 0 ? "is-min" : "is-zero";
      const name = el("div", "bm-name");
      name.append(el("span", "bm-player", s.name), el("span", "bm-record", `${s.zeges ?? 0}W · ${s.verlies ?? 0}V`));
      const last = el("span", `bm-last ${s.laatste === "W" ? "is-win" : s.laatste === "V" ? "is-loss" : ""}`, s.laatste || "");
      last.title = s.laatste === "W" ? "Laatste battle gewonnen" : s.laatste === "V" ? "Laatste battle verloren" : "";
      row.append(el("span", `bm-rank${rank <= 3 ? " is-top" : ""}`, rank), name, sparkline(s.verloop || []), last,
        el("span", `bm-stand ${standCls}`, formatStand(s.stand)));
      card.append(row);
    });
    frag.append(card);
  }

  // --- Laatste uitslagen ---
  const u = data.uitslagen;
  if (u?.battles?.length) {
    frag.append(el("div", "section-label", `Uitslagen ronde ${u.ronde ?? "?"} (beurt ${u.beurt ?? "?"})`));
    const card = el("section", "agenda-card bm-card");
    for (const b of u.battles) {
      const row = el("div", "bm-battle");
      const a = el("span", `bm-battle-a${b.winnaar === b.a ? " is-winner" : ""}`, b.a);
      const c = el("span", `bm-battle-b${b.winnaar === b.b ? " is-winner" : ""}`, b.b);
      row.append(a, el("span", "bm-vs", "vs"), c);
      card.append(row);
    }
    const meta = [u.locatie && `📍 ${u.locatie}`, seasonLabel(u.seizoen)].filter(Boolean);
    if (meta.length) card.append(el("div", "bm-meta", meta.join("  ·  ")));
    frag.append(card);
  }

  content.replaceChildren(frag);

  if (data.updatedAt) {
    const t = new Date(data.updatedAt);
    statusEl.textContent = `Bijgewerkt om ${t.toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit" })}`;
  }
}

async function load() {
  try {
    const res = await fetch(BM_API_URL, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    try { localStorage.setItem(BM_CACHE_KEY, JSON.stringify(data)); } catch {}
    render(data);
  } catch {
    if (!content.querySelector(".bm-hero")) {
      content.textContent = "De stand kon niet geladen worden. Probeer het later opnieuw.";
    }
    statusEl.textContent = "Kon niet verversen — je ziet de laatst bekende stand.";
  }
}

// Laatst bekende stand direct tonen, daarna verversen
try {
  const cached = JSON.parse(localStorage.getItem(BM_CACHE_KEY));
  if (cached) render(cached);
} catch {}
load();

setInterval(() => { if (document.visibilityState === "visible") load(); }, REFRESH_MS);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") load(); });
