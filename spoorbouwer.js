// Spoorbouwer: leg één doorlopend spoor van ingang naar uitgang.
// De getallen langs de rand zeggen hoeveel vakjes in die rij/kolom spoor bevatten.
// Levels worden per nummer automatisch (en altijd hetzelfde) gegenereerd, met precies één oplossing.

// Richtingen als bits: N=1, O=2, Z=4, W=8
const DIRS = [
  { bit: 1, dr: -1, dc: 0 },
  { bit: 2, dr: 0, dc: 1 },
  { bit: 4, dr: 1, dc: 0 },
  { bit: 8, dr: 0, dc: -1 }
];
const OPP = { 1: 4, 2: 8, 4: 1, 8: 2 };

function popcount(m) { return (m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1) + ((m >> 3) & 1); }

function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(arr, rnd) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function sizeForLevel(level) {
  if (level <= 5) return 4;
  if (level <= 15) return 5;
  if (level <= 30) return 6;
  if (level <= 50) return 7;
  return 8;
}

// Een cel op de rand, met de richting naar buiten
function borderCell(n, side, pos) {
  if (side === 0) return { r: 0, c: pos, d: 1 };
  if (side === 1) return { r: pos, c: n - 1, d: 2 };
  if (side === 2) return { r: n - 1, c: pos, d: 4 };
  return { r: pos, c: 0, d: 8 };
}

// Willekeurig zelf-ontwijkend pad van start naar eind met een lengte binnen [minLen, maxLen]
function randomPath(n, start, end, minLen, maxLen, rnd) {
  const visited = new Uint8Array(n * n);
  const path = [];
  let budget = 20000;
  const endIdx = end.r * n + end.c;

  function dfs(r, c) {
    if (--budget < 0) return false;
    const idx = r * n + c;
    visited[idx] = 1;
    path.push(idx);
    if (idx === endIdx) {
      if (path.length >= minLen) return true;
    } else if (path.length < maxLen) {
      const order = shuffle([0, 1, 2, 3], rnd);
      for (const k of order) {
        const nr = r + DIRS[k].dr, nc = c + DIRS[k].dc;
        if (nr < 0 || nc < 0 || nr >= n || nc >= n || visited[nr * n + nc]) continue;
        if (dfs(nr, nc)) return true;
      }
    }
    visited[idx] = 0;
    path.pop();
    return false;
  }
  return dfs(start.r, start.c) ? path : null;
}

// Telt oplossingen (max. `limit`). Geeft { count, solutions, aborted }.
function solve(p, limit = 2, nodeLimit = 400000) {
  const n = p.n, N = n * n;
  const right = new Uint8Array(N), down = new Uint8Array(N);
  const outer = new Uint8Array(N);
  outer[p.start.r * n + p.start.c] |= p.start.d;
  outer[p.end.r * n + p.end.c] |= p.end.d;
  const rowCnt = new Int8Array(n), colCnt = new Int8Array(n);
  const solutions = [];
  let nodes = 0, aborted = false;

  function rec(i, partner) {
    if (solutions.length >= limit || aborted) return;
    if (++nodes > nodeLimit) { aborted = true; return; }
    if (i === N) {
      const masks = new Uint8Array(N);
      for (let k = 0; k < N; k++) masks[k] = cellMask(k);
      solutions.push(masks);
      return;
    }
    const r = (i / n) | 0, c = i % n;
    const m0 = outer[i] | (r > 0 && down[i - n] ? 1 : 0) | (c > 0 && right[i - 1] ? 8 : 0);
    const given = p.givens.has(i) ? p.givens.get(i) : -1;

    for (let e = 0; e <= (c < n - 1 ? 1 : 0); e++) {
      for (let s = 0; s <= (r < n - 1 ? 1 : 0); s++) {
        const m = m0 | (e ? 2 : 0) | (s ? 4 : 0);
        const pc = popcount(m);
        if (pc !== 0 && pc !== 2) continue;
        if (given >= 0 && m !== given) continue;
        // E/Z-bit mag niet al door de buitenrand bezet zijn
        if ((e && (outer[i] & 2)) || (s && (outer[i] & 4))) continue;
        const t = m ? 1 : 0;
        const rc = rowCnt[r] + t, cc = colCnt[c] + t;
        if (rc > p.rows[r] || cc > p.cols[c]) continue;
        if (rc + (n - 1 - c) < p.rows[r]) continue;
        if (cc + (n - 1 - r) < p.cols[c]) continue;

        let part = partner;
        if (e || s) {
          part = partner.slice();
          let bad = false;
          if (e) bad = !link(part, i, i + 1);
          if (!bad && s) bad = !link(part, i, i + n);
          if (bad) continue;
        }
        right[i] = e; down[i] = s;
        rowCnt[r] = rc; colCnt[c] = cc;
        rec(i + 1, part);
        rowCnt[r] -= t; colCnt[c] -= t;
        right[i] = 0; down[i] = 0;
        if (solutions.length >= limit || aborted) return;
      }
    }
  }

  function link(part, a, b) {
    const pa = part[a], pb = part[b];
    if (pa === b) return false; // zou een lus sluiten
    part[pa] = pb; part[pb] = pa;
    return true;
  }

  function cellMask(k) {
    const r = (k / n) | 0, c = k % n;
    return outer[k] | (r > 0 && down[k - n] ? 1 : 0) | (right[k] ? 2 : 0) |
      (down[k] ? 4 : 0) | (c > 0 && right[k - 1] ? 8 : 0);
  }

  const partner = new Int16Array(N);
  for (let k = 0; k < N; k++) partner[k] = k;
  rec(0, partner);
  return { count: solutions.length, solutions, aborted };
}

function generateLevel(level) {
  const rnd = mulberry32(level * 7919 + 1234567);
  const n = sizeForLevel(level);
  const N = n * n;

  for (let attempt = 0; attempt < 200; attempt++) {
    const s1 = Math.floor(rnd() * 4);
    let s2 = Math.floor(rnd() * 3); if (s2 >= s1) s2++;
    const start = borderCell(n, s1, Math.floor(rnd() * n));
    const end = borderCell(n, s2, Math.floor(rnd() * n));
    if (start.r === end.r && start.c === end.c) continue;

    const minLen = Math.round(N * 0.42), maxLen = Math.round(N * 0.72);
    const path = randomPath(n, start, end, minLen, maxLen, rnd);
    if (!path) continue;

    // Oplossing als bitmaskers per cel
    const sol = new Uint8Array(N);
    sol[path[0]] |= start.d;
    sol[path[path.length - 1]] |= end.d;
    for (let k = 0; k + 1 < path.length; k++) {
      const a = path[k], b = path[k + 1];
      const d = b - a === 1 ? 2 : b - a === -1 ? 8 : b - a === n ? 4 : 1;
      sol[a] |= d; sol[b] |= OPP[d];
    }
    const rows = new Array(n).fill(0), cols = new Array(n).fill(0);
    for (const idx of path) { rows[(idx / n) | 0]++; cols[idx % n]++; }

    const givens = new Map();
    givens.set(path[0], sol[path[0]]);
    givens.set(path[path.length - 1], sol[path[path.length - 1]]);
    const puzzle = { n, rows, cols, start, end, givens };

    let ok = false;
    for (let tries = 0; tries < N; tries++) {
      const res = solve(puzzle, 2, 120000);
      if (res.count === 1 && !res.aborted) { ok = true; break; }
      let cand = [];
      if (res.count === 2) {
        const other = res.solutions.find(s => s.some((m, k) => m !== sol[k]));
        cand = path.filter(k => !givens.has(k) && other[k] !== sol[k]);
        if (!cand.length) {
          // verschil zit in cellen buiten het spoor: geef een spoorstuk ernaast
          const diff = [];
          for (let k = 0; k < N; k++) if (other[k] !== sol[k]) diff.push(k);
          cand = path.filter(k => !givens.has(k) && diff.some(d => Math.abs(d - k) === 1 || Math.abs(d - k) === n));
        }
      }
      if (!cand.length) cand = path.filter(k => !givens.has(k));
      if (!cand.length) break;
      const pick = cand[Math.floor(rnd() * cand.length)];
      givens.set(pick, sol[pick]);
    }
    if (!ok) continue;
    // Niet te veel weggeven
    if (givens.size > Math.max(4, Math.round(path.length * 0.35))) continue;
    return { ...puzzle, solution: sol, level };
  }
  throw new Error("Kon geen level maken");
}

if (typeof module !== "undefined") module.exports = { generateLevel, solve, sizeForLevel };

// ================= Spel (browser) =================
if (typeof document !== "undefined") (function () {
  const CELL = 100, PAD_TL = 112, PAD_BR = 48;
  const RAIL_GAP = 13;
  const LEVEL_KEY = "spoorbouwer-level";
  const MAX_KEY = "spoorbouwer-max";
  const STATE_KEY = "spoorbouwer-state";
  const SVGNS = "http://www.w3.org/2000/svg";

  const svg = document.getElementById("tracks-board");
  const levelLabel = document.getElementById("tracks-level");
  const sizeLabel = document.getElementById("tracks-size");
  const timerLabel = document.getElementById("tracks-timer");
  const prevBtn = document.getElementById("tracks-prev");
  const nextBtn = document.getElementById("tracks-next");
  const hintBtn = document.getElementById("tracks-hint");
  const resetBtn = document.getElementById("tracks-reset");
  const winBox = document.getElementById("tracks-win");
  const winText = document.getElementById("tracks-win-text");
  const winNext = document.getElementById("tracks-win-next");

  const cache = new Map();
  let puzzle, n, edges, locked, marks, solved, startTime, elapsedBefore, timerId;
  let level = parseInt(localStorage.getItem(LEVEL_KEY), 10) || 1;
  let maxLevel = Math.max(level, parseInt(localStorage.getItem(MAX_KEY), 10) || 1);

  // ---------- Model ----------
  // Een verbinding is "a-b" met a < b (celindexen). Buitenrand-verbindingen zitten in het masker via outerMask.
  const key = (a, b) => a < b ? a + "-" + b : b + "-" + a;

  function outerMask(i) {
    let m = 0;
    if (i === puzzle.start.r * n + puzzle.start.c) m |= puzzle.start.d;
    if (i === puzzle.end.r * n + puzzle.end.c) m |= puzzle.end.d;
    return m;
  }

  function neighbors(i) {
    const r = (i / n) | 0, c = i % n, out = [];
    for (const d of DIRS) {
      const nr = r + d.dr, nc = c + d.dc;
      if (nr >= 0 && nc >= 0 && nr < n && nc < n) out.push({ j: nr * n + nc, bit: d.bit });
    }
    return out;
  }

  function maskOf(i) {
    let m = outerMask(i);
    for (const { j, bit } of neighbors(i)) if (edges.has(key(i, j))) m |= bit;
    return m;
  }

  const degree = i => popcount(maskOf(i));

  function loadLevel(lv, restore) {
    level = lv;
    puzzle = cache.get(lv) || generateLevel(lv);
    cache.set(lv, puzzle);
    n = puzzle.n;
    edges = new Set(); locked = new Set(); marks = new Set();
    solved = false;
    for (const [i, m] of puzzle.givens) {
      for (const { j, bit } of neighbors(i)) {
        if (m & bit) { edges.add(key(i, j)); locked.add(key(i, j)); }
      }
    }
    elapsedBefore = 0;
    if (restore && restore.level === lv) {
      for (const e of restore.edges || []) edges.add(e);
      for (const m of restore.marks || []) marks.add(m);
      elapsedBefore = restore.elapsed || 0;
    }
    startTime = Date.now();
    localStorage.setItem(LEVEL_KEY, String(lv));
    winBox.hidden = true;
    render();
    checkWin(true);
    updateNav();
    startTimer();
  }

  function saveState() {
    localStorage.setItem(STATE_KEY, JSON.stringify({
      level, edges: [...edges].filter(e => !locked.has(e)), marks: [...marks], elapsed: elapsed()
    }));
  }

  const elapsed = () => elapsedBefore + (solved ? 0 : Date.now() - startTime);

  function startTimer() {
    clearInterval(timerId);
    const tick = () => {
      const s = Math.floor(elapsed() / 1000);
      timerLabel.textContent = Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
    };
    tick();
    timerId = setInterval(() => { if (!solved) tick(); }, 1000);
  }

  function updateNav() {
    levelLabel.textContent = "Level " + level;
    sizeLabel.textContent = n + "×" + n;
    prevBtn.disabled = level <= 1;
    nextBtn.disabled = level >= maxLevel;
  }

  // ---------- Tekenen ----------
  function el(tag, attrs, parent) {
    const e = document.createElementNS(SVGNS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  const cellX = c => PAD_TL + c * CELL;
  const cellY = r => PAD_TL + r * CELL;

  function edgeMid(d) {
    return d === 1 ? [50, 0] : d === 2 ? [100, 50] : d === 4 ? [50, 100] : [0, 50];
  }

  // Paden (centrum + twee rails) voor een cel met masker m
  function trackPaths(m) {
    const bits = [1, 2, 4, 8].filter(b => m & b);
    if (bits.length === 0) return null;
    if (bits.length === 1) {
      const [x, y] = edgeMid(bits[0]);
      const horiz = bits[0] === 2 || bits[0] === 8;
      const off = (dx, dy) => `M${x + dx} ${y + dy} L${50 + dx} ${50 + dy}`;
      return {
        center: `M${x} ${y} L50 50`,
        rails: horiz ? [off(0, -RAIL_GAP), off(0, RAIL_GAP)] : [off(-RAIL_GAP, 0), off(RAIL_GAP, 0)]
      };
    }
    const [a, b] = bits;
    if (OPP[a] === b) {
      const horiz = a === 2 || a === 8;
      if (horiz) return {
        center: "M0 50 L100 50",
        rails: [`M0 ${50 - RAIL_GAP} L100 ${50 - RAIL_GAP}`, `M0 ${50 + RAIL_GAP} L100 ${50 + RAIL_GAP}`]
      };
      return {
        center: "M50 0 L50 100",
        rails: [`M${50 - RAIL_GAP} 0 L${50 - RAIL_GAP} 100`, `M${50 + RAIL_GAP} 0 L${50 + RAIL_GAP} 100`]
      };
    }
    // Bocht rond de gedeelde hoek
    const cx = (m & 2) ? 100 : 0, cy = (m & 4) ? 100 : 0;
    const arc = R => {
      const [x1, y1] = edgeMid(a), [x2, y2] = edgeMid(b);
      const p1 = [cx + (x1 - cx) / 50 * R, cy + (y1 - cy) / 50 * R];
      const p2 = [cx + (x2 - cx) / 50 * R, cy + (y2 - cy) / 50 * R];
      const cross = (p1[0] - cx) * (p2[1] - cy) - (p1[1] - cy) * (p2[0] - cx);
      return `M${p1[0]} ${p1[1]} A${R} ${R} 0 0 ${cross > 0 ? 1 : 0} ${p2[0]} ${p2[1]}`;
    };
    return { center: arc(50), rails: [arc(50 - RAIL_GAP), arc(50 + RAIL_GAP)] };
  }

  function drawTrack(g, m, x, y, cls) {
    const p = trackPaths(m);
    if (!p) return;
    const t = el("g", { transform: `translate(${x} ${y})`, class: cls }, g);
    el("path", { d: p.center, class: "sleepers" }, t);
    for (const r of p.rails) el("path", { d: r, class: "rail" }, t);
  }

  function render() {
    const size = PAD_TL + n * CELL + PAD_BR;
    svg.setAttribute("viewBox", `0 0 ${size} ${size}`);
    svg.innerHTML = "";
    svg.classList.toggle("is-solved", solved);

    const counts = trackCounts();

    // Rijen- en kolomgetallen
    for (let k = 0; k < n; k++) {
      el("text", { x: cellX(k) + 50, y: PAD_TL - 76, class: "clue " + clueState(counts.cols[k], puzzle.cols[k]) }, svg)
        .textContent = puzzle.cols[k];
      el("text", { x: PAD_TL - 78, y: cellY(k) + 52, class: "clue " + clueState(counts.rows[k], puzzle.rows[k]) }, svg)
        .textContent = puzzle.rows[k];
    }

    // Vakjes
    el("rect", { x: PAD_TL - 4, y: PAD_TL - 4, width: n * CELL + 8, height: n * CELL + 8, rx: 18, class: "grid-frame" }, svg);
    for (let i = 0; i < n * n; i++) {
      const r = (i / n) | 0, c = i % n;
      el("rect", {
        x: cellX(c) + 3, y: cellY(r) + 3, width: CELL - 6, height: CELL - 6, rx: 12,
        class: "cell" + (puzzle.givens.has(i) ? " is-given" : "")
      }, svg);
    }

    // In- en uitgang buiten het rooster
    for (const p of [puzzle.start, puzzle.end]) {
      const x = cellX(p.c), y = cellY(p.r);
      const d = DIRS.find(o => o.bit === p.d);
      drawTrack(svg, OPP[p.d], x + d.dc * CELL * 0.9, y + d.dr * CELL * 0.9, "track stub");
    }

    // Kruisjes en spoor
    const layer = el("g", {}, svg);
    for (let i = 0; i < n * n; i++) {
      const r = (i / n) | 0, c = i % n;
      const x = cellX(c), y = cellY(r);
      if (marks.has(i)) {
        el("path", { d: `M${x + 36} ${y + 36} L${x + 64} ${y + 64} M${x + 64} ${y + 36} L${x + 36} ${y + 64}`, class: "mark" }, layer);
      }
      const m = maskOf(i);
      if (m) drawTrack(layer, m, x, y, "track" + (puzzle.givens.has(i) ? " is-given" : ""));
    }
  }

  function clueState(have, want) {
    return have === want ? "is-done" : have > want ? "is-over" : "";
  }

  function trackCounts() {
    const rows = new Array(n).fill(0), cols = new Array(n).fill(0);
    for (let i = 0; i < n * n; i++) {
      if (maskOf(i)) { rows[(i / n) | 0]++; cols[i % n]++; }
    }
    return { rows, cols };
  }

  // ---------- Winnen ----------
  function checkWin(silent) {
    const counts = trackCounts();
    for (let k = 0; k < n; k++) {
      if (counts.rows[k] !== puzzle.rows[k] || counts.cols[k] !== puzzle.cols[k]) return;
    }
    let total = 0;
    for (let i = 0; i < n * n; i++) {
      const d = degree(i);
      if (d === 1 || d > 2) return;
      if (d) total++;
    }
    // Volg het spoor vanaf de ingang
    let cur = puzzle.start.r * n + puzzle.start.c, prev = -1, seen = 0;
    const endIdx = puzzle.end.r * n + puzzle.end.c;
    while (true) {
      seen++;
      if (cur === endIdx) break;
      const nxt = neighbors(cur).find(({ j }) => j !== prev && edges.has(key(cur, j)));
      if (!nxt || seen > n * n) return;
      prev = cur; cur = nxt.j;
    }
    if (seen !== total) return;

    elapsedBefore = elapsed();
    solved = true;
    localStorage.removeItem(STATE_KEY);
    maxLevel = Math.max(maxLevel, level + 1);
    localStorage.setItem(MAX_KEY, String(maxLevel));
    render();
    updateNav();
    const s = Math.floor(elapsedBefore / 1000);
    winText.textContent = `Level ${level} klaar in ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}.`;
    setTimeout(() => {
      winBox.hidden = false;
      winBox.scrollIntoView({ behavior: "smooth", block: "center" });
    }, silent ? 0 : 450);
    // volgende level alvast klaarzetten
    setTimeout(() => { if (!cache.has(level + 1)) cache.set(level + 1, generateLevel(level + 1)); }, 900);
  }

  function changed() {
    render();
    if (!solved) { saveState(); checkWin(); }
  }

  // ---------- Invoer ----------
  // Slepen legt spoor tussen aangrenzende vakjes; terugslepen haalt het weer weg.
  // Tikken op een leeg vakje zet een kruisje, tikken op spoor haalt het weg.
  let drag = null;

  function cellAt(evt) {
    const pt = svg.createSVGPoint();
    pt.x = evt.clientX; pt.y = evt.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    const c = Math.floor((p.x - PAD_TL) / CELL), r = Math.floor((p.y - PAD_TL) / CELL);
    if (r < 0 || c < 0 || r >= n || c >= n) return -1;
    return r * n + c;
  }

  function tryLink(a, b) {
    const k = key(a, b);
    if (edges.has(k)) {
      if (locked.has(k)) return true;
      edges.delete(k);
      return true;
    }
    if (puzzle.givens.has(a) || puzzle.givens.has(b)) return false;
    if (degree(a) >= 2 || degree(b) >= 2) return false;
    edges.add(k);
    marks.delete(a); marks.delete(b);
    return true;
  }

  svg.addEventListener("pointerdown", e => {
    if (solved) return;
    const i = cellAt(e);
    if (i < 0) return;
    e.preventDefault();
    svg.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, last: i, moved: false };
  });

  svg.addEventListener("pointermove", e => {
    if (!drag || e.pointerId !== drag.id) return;
    const i = cellAt(e);
    if (i < 0 || i === drag.last) return;
    const isNeighbor = neighbors(drag.last).some(({ j }) => j === i);
    if (!isNeighbor) return;
    drag.moved = true;
    if (tryLink(drag.last, i)) {
      drag.last = i;
      changed();
    }
  });

  function endDrag(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const i = drag.last;
    if (!drag.moved && !puzzle.givens.has(i)) {
      const own = neighbors(i).filter(({ j }) => edges.has(key(i, j)) && !locked.has(key(i, j)));
      if (own.length) own.forEach(({ j }) => edges.delete(key(i, j)));
      else if (!outerMask(i)) marks.has(i) ? marks.delete(i) : marks.add(i);
      changed();
    }
    drag = null;
  }
  svg.addEventListener("pointerup", endDrag);
  svg.addEventListener("pointercancel", e => { drag = null; });

  // ---------- Knoppen ----------
  hintBtn.addEventListener("click", () => {
    if (solved) return;
    const sol = puzzle.solution;
    // Eerst een spoorvakje dat nog niet klopt, anders een fout gelegd vakje
    let target = -1;
    for (let i = 0; i < n * n && target < 0; i++) if (sol[i] && maskOf(i) !== sol[i]) target = i;
    for (let i = 0; i < n * n && target < 0; i++) if (!sol[i] && maskOf(i)) target = i;
    if (target < 0) return;
    for (const { j, bit } of neighbors(target)) {
      const k = key(target, j);
      if (sol[target] & bit) {
        if (!edges.has(k)) {
          // maak plek bij de buur
          for (const nb of neighbors(j)) {
            const k2 = key(j, nb.j);
            if (edges.has(k2) && !locked.has(k2) && !(sol[j] & nb.bit)) edges.delete(k2);
          }
          edges.add(k);
        }
      } else if (edges.has(k) && !locked.has(k)) edges.delete(k);
    }
    marks.delete(target);
    if (!sol[target]) marks.add(target);
    svg.classList.remove("hint-flash"); void svg.getBBox(); svg.classList.add("hint-flash");
    changed();
  });

  resetBtn.addEventListener("click", () => {
    if (solved) return;
    for (const e of [...edges]) if (!locked.has(e)) edges.delete(e);
    marks.clear();
    changed();
  });

  prevBtn.addEventListener("click", () => { if (level > 1) loadLevel(level - 1); });
  nextBtn.addEventListener("click", () => { if (level < maxLevel) loadLevel(level + 1); });
  winNext.addEventListener("click", () => loadLevel(level + 1));

  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(STATE_KEY)); } catch { }
  loadLevel(level, saved);
})();
