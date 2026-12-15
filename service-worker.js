const CACHE_NAME = "coolsteapp-v15";
const ASSETS = [
  "./",
  "./index.html",
  "./agenda.html",
  "./games.html",
  "./exploding-aces.html",
  "./dice.html",
  "./dice.js",
  "./battle-madness.html",
  "./battle-madness.js",
  "./bm-notifications.js",
  "./push-client.js",
  "./playlists.html",
  "./playlists.js",
  "./widget.html",
  "./widgets/battle-madness-widget.js",
  "./hitster.html",
  "./hitster.js",
  "./hitster-songs.json",
  "./style.css",
  "./calendar.js",
  "./next-event.js",
  "./agenda-script.js",
  "./notifications.js",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png",
  "./maskotte.png"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      // per bestand cachen, zodat één ontbrekend bestand de installatie niet breekt
      .then(cache => Promise.allSettled(ASSETS.map(a => cache.add(new Request(a, { cache: "no-cache" })))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const req = event.request;
  // Alleen eigen bestanden afhandelen; de agenda-proxy gaat altijd direct naar het netwerk
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;

  // Netwerk eerst (altijd de nieuwste versie), cache als terugval bij offline.
  // cache: "no-cache" → altijd even bij de server navragen of er een nieuwere versie is
  // (anders kan de browser tot 10 minuten een oude style.css gebruiken bij een nieuwe pagina).
  event.respondWith(
    fetch(req, { cache: "no-cache" })
      .then(res => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }))
  );
});

// Pushmelding tonen (verstuurd door de push-worker)
self.addEventListener("push", event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { body: event.data && event.data.text() }; }

  event.waitUntil(
    self.registration.showNotification(data.title || "De Coolste App", {
      body: data.body || "",
      icon: "./icon-192.png",
      badge: "./icon-192.png",
      tag: data.tag || "agenda-vandaag",
      renotify: !!data.tag,
      data: { url: data.url || "./agenda.html" }
    })
  );
});

// Tik op de melding: open (of focus) de agenda
self.addEventListener("notificationclick", event => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "./agenda.html", self.registration.scope).href;

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(windows => {
      const open = windows.find(w => w.url.startsWith(self.registration.scope));
      if (open) return open.navigate(url).then(w => (w || open).focus());
      return self.clients.openWindow(url);
    })
  );
});
