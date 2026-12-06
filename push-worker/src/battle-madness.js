// Leest de Battle Madness-spreadsheet (BM 3.0 Homepage) en geeft een nette samenvatting als JSON.
// De spreadsheet moet gedeeld zijn als "iedereen met de link"; de app zelf kan hem niet
// rechtstreeks lezen (Google staat dat niet toe vanuit een andere website), daarom loopt het via hier.

const CACHE_SECONDS = 60;

// Welke stukken van de spreadsheet we nodig hebben.
// headers=1: eerste regel is een kopregel. Nodig bij kolommen met getallen, anders laat Google
// de tekst in de kopregel ("Stand", "Zeges", ...) weg omdat de kolom als getal-kolom gezien wordt.
const RANGES = {
  hoofdpagina: "headers=0&sheet=Hoofdpagina",
  statuspaneel: "headers=0&sheet=Statuspaneel",
  klassement: "headers=1&sheet=Klassement&range=BI1:BX20",
  verloop: "headers=1&sheet=Klassement&range=Q1:AB20",
  schema: "headers=0&sheet=Schema&range=B1:P11"
};

export async function handleBattleMadness(request, env, ctx, cors) {
  const cache = caches.default;
  const cacheKey = new Request(new URL("/battle-madness", request.url).href);
  const cached = await cache.match(cacheKey);
  if (cached) return withHeaders(cached, cors);

  const sheets = Object.fromEntries(await Promise.all(
    Object.entries(RANGES).map(async ([name, query]) => [name, await fetchCSV(env.BM_SHEET_ID, query)])
  ));
  const data = { ...parseBattleMadness(sheets), updatedAt: new Date().toISOString() };

  const response = new Response(JSON.stringify(data), {
    headers: { "Content-Type": "application/json", "Cache-Control": `public, max-age=${CACHE_SECONDS}` }
  });
  ctx.waitUntil(cache.put(cacheKey, response.clone()));
  return withHeaders(response, cors);
}

function withHeaders(response, extra) {
  const res = new Response(response.body, response);
  for (const [k, v] of Object.entries(extra)) res.headers.set(k, v);
  return res;
}

async function fetchCSV(sheetId, query) {
  const url = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&${query}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Spreadsheet ophalen mislukt (${query}): HTTP ${res.status}`);
  return parseCSV(await res.text());
}

// Eenvoudige CSV-parser (Google zet elke waarde tussen aanhalingstekens)
export function parseCSV(text) {
  const rows = [];
  let row = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n") { row.push(field); rows.push(row); row = []; field = ""; }
    else if (c !== "\r") field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows.map(r => r.map(v => v.trim()));
}

const num = v => (v === "" || v == null || isNaN(Number(v)) ? null : Number(v));

// Zet de ruwe tabbladen om naar wat de app laat zien. Zoekt op labels ("Beurt", "Programma", ...)
// in plaats van vaste regelnummers, zodat kleine verschuivingen in de spreadsheet niets breken.
export function parseBattleMadness({ hoofdpagina, statuspaneel, klassement, verloop, schema }) {
  // --- Huidige beurt en wie heeft ingevuld (Hoofdpagina) ---
  const col = (row, i) => (row && row[i]) || "";
  const beurtRow = hoofdpagina.find(r => col(r, 1) === "Beurt");
  const beurt = num(col(beurtRow, 2));

  const startIdx = hoofdpagina.findIndex(r => /^vul een/i.test(col(r, 1)));
  const programmaIdx = hoofdpagina.findIndex(r => col(r, 1) === "Programma");
  const players = [];
  for (let i = startIdx + 1; i > 0 && i < (programmaIdx > -1 ? programmaIdx : hoofdpagina.length); i++) {
    const name = col(hoofdpagina[i], 1);
    if (!name) continue;
    players.push({ name, ready: col(hoofdpagina[i], 2).toLowerCase() === "x" });
  }

  // --- Programma van de komende ronde ---
  let programma = null;
  if (programmaIdx > -1) {
    programma = { titel: col(hoofdpagina[programmaIdx + 1], 1), battles: [], locatie: "", seizoen: "" };
    for (let i = programmaIdx + 2; i < hoofdpagina.length; i++) {
      const r = hoofdpagina[i];
      if (col(r, 2).toLowerCase() === "vs") programma.battles.push({ a: col(r, 1), b: col(r, 3) });
      else if (col(r, 1) === "Locatie") programma.locatie = col(r, 3);
      else if (col(r, 1) === "Seizoen") programma.seizoen = col(r, 3);
    }
  }

  // --- Laatste uitslagen (Statuspaneel) ---
  const statusBeurt = statuspaneel.find(r => col(r, 1) === "Beurt");
  const uitslagen = {
    beurt: num(col(statusBeurt, 2)),
    ronde: num(col(statusBeurt, 5)),
    battles: statuspaneel
      .filter(r => col(r, 2).toLowerCase() === "vs" && /winnaar/i.test(col(r, 4)))
      .map(r => ({ a: col(r, 1), b: col(r, 3), winnaar: col(r, 5) })),
    locatie: col(statuspaneel.find(r => col(r, 1) === "Locatie"), 4),
    seizoen: col(statuspaneel.find(r => col(r, 1) === "Seizoen"), 4)
  };

  // --- Klassement ---
  const [header = [], ...rows] = klassement;
  const idx = name => header.indexOf(name);
  const verloopHeader = verloop[0] || [];
  const verloopSpeler = verloopHeader.indexOf("Speler");
  const verloopByName = Object.fromEntries(verloop.slice(1).map(r => [
    col(r, verloopSpeler),
    r.slice(verloopSpeler + 1).map(num).filter(v => v !== null)
  ]));

  const stand = rows
    .filter(r => col(r, idx("Speler")))
    .map(r => ({
      name: col(r, idx("Speler")),
      stand: num(col(r, idx("Stand"))),
      zeges: num(col(r, idx("Zeges"))),
      verlies: num(col(r, idx("Verlies"))),
      besteStand: num(col(r, idx("Beste stand"))),
      laatste: col(r, idx("Laatste")),
      reeks: num(col(r, idx("Reeks"))),
      verloop: verloopByName[col(r, idx("Speler"))] || []
    }))
    .sort((a, b) => (b.stand ?? -99) - (a.stand ?? -99) || (b.zeges ?? 0) - (a.zeges ?? 0) || a.name.localeCompare(b.name));

  // --- Deadline van de huidige beurt (Schema) ---
  const deadlines = (schema.find(r => col(r, 0) === "Deadline") || []).slice(1);
  const deadline = beurt ? deadlines[beurt - 1] || "" : "";

  return { beurt, deadline, players, programma, uitslagen, stand };
}

// ---------- Melding als iemand zijn beurt heeft ingevuld ----------
// Draait elke 5 minuten (cron). Onthoudt per beurt wie er al gemeld is ("bm:state" in KV),
// zodat iedere speler per beurt maar één keer gemeld wordt, ook als een "x" even weg is geweest.

const STATE_KEY = "bm:state";

export async function checkBattleMadness(env, sendToSubscribers) {
  const hoofdpagina = await fetchCSV(env.BM_SHEET_ID, RANGES.hoofdpagina);
  const { beurt, players } = parseBattleMadness({
    hoofdpagina, statuspaneel: [], klassement: [], verloop: [], schema: []
  });
  if (!beurt || !players.length) return { skipped: "geen gegevens" }; // spreadsheet even onleesbaar

  const ready = players.filter(p => p.ready).map(p => p.name);
  const previous = await env.SUBSCRIPTIONS.get(STATE_KEY, "json");

  if (!previous) {
    // Eerste keer: huidige stand onthouden zonder meldingen te sturen
    await env.SUBSCRIPTIONS.put(STATE_KEY, JSON.stringify({ beurt, announced: ready }));
    return { initialized: true };
  }

  const announced = previous.beurt === beurt ? previous.announced : [];
  const newlyReady = ready.filter(name => !announced.includes(name));
  if (previous.beurt === beurt && !newlyReady.length) return { newlyReady };

  const state = { beurt, announced: [...announced, ...newlyReady], log: previous.log || [] };
  await env.SUBSCRIPTIONS.put(STATE_KEY, JSON.stringify(state)); // eerst opslaan: nooit dubbel melden
  if (!newlyReady.length) return { newlyReady };

  const payload = buildReadyNotification(newlyReady, beurt, ready.length, players.length);
  const sent = await sendToSubscribers(env, record => record.battleMadness, payload);

  // Laatste meldingen bijhouden, handig om na te gaan wat er verstuurd is
  state.log = [{ at: new Date().toISOString(), body: payload.body, sent }, ...state.log].slice(0, 20);
  await env.SUBSCRIPTIONS.put(STATE_KEY, JSON.stringify(state));
  return { newlyReady, sent };
}

export function buildReadyNotification(names, beurt, readyCount, total) {
  const who = names.length === 1
    ? `${names[0]} heeft`
    : `${names.slice(0, -1).join(", ")} en ${names[names.length - 1]} hebben`;
  const everyone = readyCount === total ? " 🎉" : "";
  return {
    title: "⚔️ Battle Madness",
    body: `${who} beurt ${beurt} ingevuld. ${readyCount}/${total} spelers hebben de beurt ingevuld.${everyone}`,
    url: "./battle-madness.html",
    // Eigen label per melding: met hetzelfde label vervangt de telefoon de vorige melding
    // (op iPhone zonder geluid), waardoor je maar één melding per beurt zou zien.
    tag: `bm-${beurt}-${names.join("-")}`
  };
}
