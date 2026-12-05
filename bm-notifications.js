// Schakelaar op de Battle Madness-pagina: melding als een speler zijn beurt heeft ingevuld.
// De push-worker kijkt elke 5 minuten in de spreadsheet en stuurt dan bijvoorbeeld:
// "Bart heeft beurt 10 ingevuld. 5/7 spelers hebben de beurt ingevuld."

(function setupBattleMadnessNotifications() {
  const card = document.getElementById("bm-notify-card");
  if (!card) return;

  const toggle = document.getElementById("bm-notify-toggle");
  const status = document.getElementById("bm-notify-status");
  const hint = document.getElementById("bm-notify-hint");

  const OFF_TEXT = "Krijg een melding zodra iemand zijn beurt heeft ingevuld.";
  const ON_TEXT = "Aan · je krijgt een melding als iemand zijn beurt invult";

  if (!PushClient.supported()) {
    toggle.disabled = true;
    showHint(PushClient.unsupportedReason());
    return;
  }

  PushClient.status()
    .then(s => render(!!s.battleMadness))
    .catch(() => render(false));

  toggle.addEventListener("change", async () => {
    showHint("");
    busy(true);
    try {
      if (toggle.checked) {
        const sub = await PushClient.subscribe(); // vraagt toestemming direct in de tik (vereist door iOS)
        const res = await PushClient.post("/bm/subscribe", { subscription: sub.toJSON() });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        render(true);
      } else {
        const sub = await PushClient.current();
        if (sub) {
          await PushClient.post("/bm/unsubscribe", { endpoint: sub.endpoint }).catch(() => {});
          await PushClient.releaseIfUnused(); // agenda-meldingen blijven werken als die aan staan
        }
        render(false);
      }
    } catch (err) {
      render(false);
      showHint(err.code === "denied"
        ? "Meldingen zijn geblokkeerd. Sta ze toe in de instellingen van je telefoon."
        : "Dat lukte niet. Probeer het later nog eens.");
    } finally {
      busy(false);
    }
  });

  function render(on) {
    toggle.checked = on;
    status.textContent = on ? ON_TEXT : OFF_TEXT;
  }

  function busy(isBusy) {
    toggle.disabled = isBusy;
    card.classList.toggle("is-busy", isBusy);
  }

  function showHint(text) {
    hint.textContent = text;
    hint.hidden = !text;
  }
})();
