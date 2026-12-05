// Gedeelde hulpfuncties voor pushmeldingen (agenda en Battle Madness).
// Eén push-abonnement per telefoon; de push-worker houdt per abonnement bij welke meldingen aan staan.

const PUSH_SERVER_URL = "https://coolsteapp-push.kthnmj5r86.workers.dev";

const PushClient = {
  serverUrl: PUSH_SERVER_URL,

  supported() {
    return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  },

  // Uitleg als meldingen hier niet kunnen
  unsupportedReason() {
    const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const standalone = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone;
    return isIOS && !standalone
      ? "Zet de app eerst op je beginscherm (Deel → Zet op beginscherm) en open hem daarvandaan om meldingen te krijgen."
      : "Deze browser ondersteunt geen pushmeldingen.";
  },

  // Service worker (nodig voor meldingen) aanmelden als dat nog niet gebeurd is
  async registration() {
    if (!navigator.serviceWorker.controller) {
      await navigator.serviceWorker.register("./service-worker.js").catch(() => {});
    }
    return navigator.serviceWorker.ready;
  },

  async current() {
    const reg = await this.registration();
    return reg.pushManager.getSubscription();
  },

  // Vraagt toestemming (moet direct vanuit een tik gebeuren) en meldt de telefoon aan
  async subscribe() {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") throw Object.assign(new Error("Geen toestemming"), { code: "denied" });
    const reg = await this.registration();
    const existing = await reg.pushManager.getSubscription();
    if (existing) return existing;
    const { publicKey } = await (await fetch(`${PUSH_SERVER_URL}/vapid-public-key`)).json();
    return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlToBytes(publicKey) });
  },

  // Welke meldingen staan aan voor deze telefoon? → { agenda: "08:00" | null, battleMadness: bool }
  async status() {
    const sub = await this.current();
    if (!sub) return { agenda: null, battleMadness: false };
    const res = await this.post("/status", { endpoint: sub.endpoint });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  },

  // Push-abonnement opheffen als er geen enkele melding meer aan staat
  async releaseIfUnused() {
    const sub = await this.current();
    if (!sub) return;
    // Alleen opheffen als de server zeker weet dat er niets meer aan staat
    const res = await this.post("/status", { endpoint: sub.endpoint }).catch(() => null);
    if (!res || !res.ok) return;
    const s = await res.json();
    if (!s.agenda && !s.battleMadness) await sub.unsubscribe();
  },

  post(path, body) {
    return fetch(PUSH_SERVER_URL + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
  }
};

function base64UrlToBytes(str) {
  const b64 = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  return Uint8Array.from(atob(b64), c => c.charCodeAt(0));
}
