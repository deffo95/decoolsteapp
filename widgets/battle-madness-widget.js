// Battle Madness-widget voor iPhone (app: Scriptable, gratis in de App Store).
// Laat zien hoeveel spelers hun beurt al hebben ingevuld, en wie nog niet.
//
// Installeren:
// 1. Installeer "Scriptable" uit de App Store.
// 2. Open Scriptable → tik op + → plak dit hele script → geef het de naam "Battle Madness".
// 3. Houd je beginscherm (of vergrendelscherm) ingedrukt → + → Scriptable → kies een formaat.
// 4. Houd de nieuwe widget ingedrukt → Wijzig widget → Script: "Battle Madness".
//
// Formaten: klein, middel en groot op het beginscherm; rechthoek, rond en de regel
// boven de klok op het vergrendelscherm. Tik op de widget om de Battle Madness-pagina te openen.

const DATA_URL = "https://coolsteapp-push.kthnmj5r86.workers.dev/battle-madness";
const APP_URL = "https://app.decoolstejongens.nl/battle-madness.html";
const CACHE_FILE = "battle-madness-widget.json";

const COLORS = {
  bgTop: new Color("#1a1530"),
  bgBottom: new Color("#0b0c12"),
  text: new Color("#f4f4f8"),
  muted: new Color("#9a9cb0"),
  done: new Color("#22c55e"),
  todo: new Color("#f59e0b"),
  track: new Color("#ffffff", 0.12),
  accent: new Color("#8b5cf6"),
  accent2: new Color("#ec4899")
};

const data = await loadData();
const family = config.widgetFamily || "medium"; // in de app zelf: voorbeeld van de middelste
const widget = buildWidget(data, family);

if (config.runsInWidget || config.runsInAccessoryWidget) {
  Script.setWidget(widget);
} else {
  await widget.presentMedium();
}
Script.complete();

// ---------- Gegevens ----------

async function loadData() {
  const fm = FileManager.local();
  const path = fm.joinPath(fm.cacheDirectory(), CACHE_FILE);
  try {
    const req = new Request(DATA_URL);
    req.timeoutInterval = 15;
    const json = await req.loadJSON();
    if (!json || !Array.isArray(json.players)) throw new Error("Onverwachte gegevens");
    fm.writeString(path, JSON.stringify(json));
    return { ...json, offline: false };
  } catch (e) {
    // Geen verbinding: laatst bekende stand tonen
    if (fm.fileExists(path)) return { ...JSON.parse(fm.readString(path)), offline: true };
    return null;
  }
}

function summary(data) {
  const players = data.players || [];
  const ready = players.filter(p => p.ready);
  const todo = players.filter(p => !p.ready);
  return {
    beurt: data.beurt,
    deadline: data.deadline,
    total: players.length,
    readyCount: ready.length,
    ready: ready.map(p => p.name),
    todo: todo.map(p => p.name),
    allDone: players.length > 0 && todo.length === 0
  };
}

// ---------- Widget opbouwen ----------

function buildWidget(data, family) {
  const w = new ListWidget();
  w.url = APP_URL;
  // iOS bepaalt zelf wanneer de widget ververst; dit vraagt om ongeveer elk kwartier
  w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);

  if (!data) {
    if (!family.startsWith("accessory")) background(w);
    const t = w.addText(family.startsWith("accessory") ? "BM: geen verbinding" : "⚔️ Battle Madness\nGeen verbinding");
    t.font = Font.semiboldSystemFont(13);
    if (!family.startsWith("accessory")) t.textColor = COLORS.text;
    return w;
  }

  const s = summary(data);
  if (family === "accessoryInline") return inline(w, s);
  if (family === "accessoryCircular") return circular(w, s);
  if (family === "accessoryRectangular") return rectangular(w, s);
  return homeScreen(w, s, family, data.offline);
}

function background(w) {
  const g = new LinearGradient();
  g.colors = [COLORS.bgTop, COLORS.bgBottom];
  g.locations = [0, 1];
  w.backgroundGradient = g;
}

function homeScreen(w, s, family, offline) {
  background(w);
  const small = family === "small";
  w.setPadding(14, 14, 14, 14);

  // Kop: titel + beurt
  const head = w.addStack();
  head.centerAlignContent();
  const title = head.addText(small ? "⚔️ BM" : "⚔️ Battle Madness");
  title.font = Font.boldSystemFont(small ? 13 : 14);
  title.textColor = COLORS.text;
  head.addSpacer();
  const beurt = head.addText(`Beurt ${s.beurt ?? "?"}`);
  beurt.font = Font.semiboldSystemFont(12);
  beurt.textColor = COLORS.muted;

  w.addSpacer(small ? 6 : 8);

  // Groot getal: 3/7
  const countRow = w.addStack();
  countRow.bottomAlignContent();
  const count = countRow.addText(`${s.readyCount}`);
  count.font = Font.heavyRoundedSystemFont(small ? 34 : 30);
  count.textColor = s.allDone ? COLORS.done : COLORS.text;
  const of = countRow.addText(` / ${s.total}`);
  of.font = Font.semiboldRoundedSystemFont(small ? 18 : 16);
  of.textColor = COLORS.muted;
  if (!small) {
    countRow.addSpacer();
    const label = countRow.addText(s.allDone ? "Iedereen klaar 🎉" : "ingevuld");
    label.font = Font.mediumSystemFont(12);
    label.textColor = s.allDone ? COLORS.done : COLORS.muted;
  }

  w.addSpacer(6);
  const barWidth = small ? 130 : 300;
  const bar = w.addImage(progressBar(s.readyCount, s.total, barWidth, 8));
  bar.imageSize = new Size(barWidth, 8);

  w.addSpacer(small ? 8 : 10);

  if (small) {
    const rest = s.allDone ? "Iedereen klaar 🎉" : `Nog: ${s.todo.join(", ")}`;
    const t = w.addText(rest);
    t.font = Font.mediumSystemFont(11);
    t.textColor = s.allDone ? COLORS.done : COLORS.muted;
    t.lineLimit = 3;
  } else {
    playerGrid(w, s, family === "large" ? 1 : 2);
  }

  w.addSpacer();
  const foot = w.addStack();
  const deadline = foot.addText(s.deadline ? `Deadline ${s.deadline}` : " ");
  deadline.font = Font.mediumSystemFont(10);
  deadline.textColor = COLORS.muted;
  foot.addSpacer();
  const updated = foot.addText(offline ? "offline" : timeNow());
  updated.font = Font.mediumSystemFont(10);
  updated.textColor = COLORS.muted;
  return w;
}

// Namen in kolommen: ✓ groen = ingevuld, ● oranje = nog niet
function playerGrid(w, s, columnsWanted) {
  const players = [...s.ready.map(n => [n, true]), ...s.todo.map(n => [n, false])];
  const columns = Math.max(1, columnsWanted === 1 ? 1 : Math.min(4, Math.ceil(players.length / 2)));
  const perCol = Math.ceil(players.length / columns);
  const grid = w.addStack();
  grid.spacing = 10;
  for (let c = 0; c < columns; c++) {
    const col = grid.addStack();
    col.layoutVertically();
    col.spacing = 3;
    for (const [name, ready] of players.slice(c * perCol, (c + 1) * perCol)) {
      const row = col.addStack();
      row.centerAlignContent();
      const mark = row.addText(ready ? "✓ " : "● ");
      mark.font = Font.boldSystemFont(11);
      mark.textColor = ready ? COLORS.done : COLORS.todo;
      const t = row.addText(name);
      t.font = Font.mediumSystemFont(12);
      t.textColor = ready ? COLORS.text : COLORS.muted;
      t.lineLimit = 1;
    }
  }
}

function inline(w, s) {
  w.addText(s.allDone ? `⚔️ Beurt ${s.beurt}: iedereen klaar` : `⚔️ Beurt ${s.beurt}: ${s.readyCount}/${s.total} ingevuld`);
  return w;
}

function circular(w, s) {
  w.addAccessoryWidgetBackground = true;
  const top = w.addStack();
  top.addSpacer();
  const sword = top.addText("⚔️");
  sword.font = Font.systemFont(11);
  top.addSpacer();
  const mid = w.addStack();
  mid.addSpacer();
  const t = mid.addText(`${s.readyCount}/${s.total}`);
  t.font = Font.heavyRoundedSystemFont(16);
  t.minimumScaleFactor = 0.6;
  mid.addSpacer();
  return w;
}

function rectangular(w, s) {
  const head = w.addText(`⚔️ Beurt ${s.beurt} · ${s.readyCount}/${s.total}`);
  head.font = Font.boldSystemFont(14);
  const rest = w.addText(s.allDone ? "Iedereen klaar 🎉" : `Nog: ${s.todo.join(", ")}`);
  rest.font = Font.systemFont(12);
  rest.lineLimit = 2;
  return w;
}

// ---------- Hulpjes ----------

function progressBar(done, total, width, height) {
  const ctx = new DrawContext();
  ctx.size = new Size(width, height);
  ctx.opaque = false;
  ctx.respectScreenScale = true;
  const r = height / 2;
  const track = new Path();
  track.addRoundedRect(new Rect(0, 0, width, height), r, r);
  ctx.addPath(track);
  ctx.setFillColor(COLORS.track);
  ctx.fillPath();
  const fraction = total ? done / total : 0;
  if (fraction > 0) {
    const fill = new Path();
    fill.addRoundedRect(new Rect(0, 0, Math.max(height, width * fraction), height), r, r);
    ctx.addPath(fill);
    ctx.setFillColor(fraction >= 1 ? COLORS.done : COLORS.accent);
    ctx.fillPath();
  }
  return ctx.getImage();
}

function timeNow() {
  const df = new DateFormatter();
  df.dateFormat = "HH:mm";
  return df.string(new Date());
}
