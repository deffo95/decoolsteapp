// Pushmeldingen op de dag van een agendapunt, op een zelfgekozen tijdstip.
// De meldingen worden verstuurd door de push-worker (zie push-worker/README.md);
// aanmelden gaat via push-client.js.

const NOTIFY_TIME_KEY = "notify-time";
const DEFAULT_NOTIFY_TIME = "09:00";

(function setupNotifications() {
  const card = document.getElementById("notify-card");
  if (!card || !PushClient.serverUrl) return;
  card.hidden = false;

  const toggle = document.getElementById("notify-toggle");
  const timeRow = document.getElementById("notify-time-row");
  const timeInput = document.getElementById("notify-time");
  const testBtn = document.getElementById("notify-test");
  const status = document.getElementById("notify-status");
  const hint = document.getElementById("notify-hint");

  timeInput.value = storedTime();

  if (!PushClient.supported()) {
    toggle.disabled = true;
    showHint(PushClient.unsupportedReason());
    return;
  }

  init();

  async function init() {
    try {
      const { agenda } = await PushClient.status();
      if (agenda) {
        timeInput.value = agenda;
        try { localStorage.setItem(NOTIFY_TIME_KEY, agenda); } catch {}
      }
      render(!!agenda);
    } catch {
      render(false);
    }
  }

  toggle.addEventListener("change", async () => {
    showHint("");
    if (toggle.checked) {
      busy(true);
      try {
        const sub = await PushClient.subscribe(); // vraagt toestemming direct in de tik (vereist door iOS)
        await saveOnServer(sub);
        render(true);
      } catch (err) {
        render(false);
        showHint(err.code === "denied"
          ? "Meldingen zijn geblokkeerd. Sta ze toe in de instellingen van je telefoon."
          : "Aanzetten mislukt. Probeer het later nog eens.");
      } finally {
        busy(false);
      }
    } else {
      busy(true);
      try {
        const sub = await PushClient.current();
        if (sub) {
          await PushClient.post("/unsubscribe", { endpoint: sub.endpoint }).catch(() => {});
          await PushClient.releaseIfUnused(); // Battle Madness-meldingen blijven werken als die aan staan
        }
      } finally {
        render(false);
        busy(false);
      }
    }
  });

  timeInput.addEventListener("change", async () => {
    if (!timeInput.value) timeInput.value = storedTime();
    try { localStorage.setItem(NOTIFY_TIME_KEY, timeInput.value); } catch {}
    if (!toggle.checked) return;
    const sub = await PushClient.current();
    if (!sub) return;
    try {
      await saveOnServer(sub);
      render(true);
      flash(`Opgeslagen: je krijgt meldingen om ${timeInput.value}.`);
    } catch {
      showHint("Tijd opslaan mislukt. Probeer het later nog eens.");
    }
  });

  testBtn.addEventListener("click", async () => {
    const sub = await PushClient.current();
    if (!sub) return;
    testBtn.disabled = true;
    try {
      const res = await PushClient.post("/test", { endpoint: sub.endpoint });
      flash(res.ok ? "Testmelding verstuurd 📨" : "Testmelding mislukt.");
    } finally {
      testBtn.disabled = false;
    }
  });

  async function saveOnServer(sub) {
    const res = await PushClient.post("/subscribe", {
      subscription: sub.toJSON(),
      time: timeInput.value || DEFAULT_NOTIFY_TIME,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
  }

  function render(on) {
    toggle.checked = on;
    timeRow.hidden = !on;
    status.textContent = on
      ? `Aan · melding om ${timeInput.value} op de dag zelf`
      : "Krijg een melding op de dag van een activiteit.";
  }

  function busy(isBusy) {
    toggle.disabled = isBusy;
    card.classList.toggle("is-busy", isBusy);
  }

  function showHint(text) {
    hint.textContent = text;
    hint.hidden = !text;
  }

  let flashTimer;
  function flash(text) {
    showHint(text);
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => showHint(""), 3000);
  }

  function storedTime() {
    try { return localStorage.getItem(NOTIFY_TIME_KEY) || DEFAULT_NOTIFY_TIME; }
    catch { return DEFAULT_NOTIFY_TIME; }
  }
})();
